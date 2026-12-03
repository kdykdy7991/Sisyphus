{"id":"q-pi-session-recovery-compaction","title":"Pi 怎样恢复长会话，切换分支后模型还能看到哪些历史？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"以卫星终端回传异常为例，拆解 Pi 的 JSONL 会话树、上下文压缩和分支恢复，并对照 Harness 的 ReFold 与 Handoff。","tags":["Pi Agent","会话树","上下文压缩","ReFold","Handoff"],"related":["ctx-compaction","agent-framework-evaluation","archive-satellite-agent","q-ctx-handoff","q-interview-030-1"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q186、Q187；K257–K259、K263；用户提供的第二批面经审核稿","factStatus":"Pi 机制按项目内置 0.83.0 源码核对；项目事实来自 Harness 档案与对应实现；轨迹与工程建议为教学示例","updatedAt":"2026-12-03T14:40:56.603Z","followups":["q-pi-session-recovery-compaction-evidence","q-pi-session-recovery-compaction-rewind","q-pi-session-recovery-compaction-failure","q-pi-session-recovery-compaction-evaluation"]}

## 场景

一个诊断 Agent 在调查卫星终端回传异常。它先走链路排查路线，又回到最早的告警，改查供电。调查记录还在增长，模型输入已经接近窗口上限。请说明 Pi 如何记录两条路线、怎样重建当前分支的上下文，以及压缩和服务端任务恢复各自解决什么问题。

## 参考回答

我会把它分成三个问题：恢复哪段对话、实际发哪些内容给模型，以及业务任务还能从哪里继续。

在 Pi 里，会话文件是追加式 JSONL。条目用 `id` 和 `parentId` 连成树，当前选中的节点决定走哪条路径。比如我回到同一条告警改查供电，链路调查仍在文件中，但新分支只沿自己的父链取消息。确实要继承旧路线发现时，可以在切换分支时带一份显式摘要。

上下文压缩解决的是窗口容量问题。Pi 在当前路径上选一个可以保留的起点，把更早的内容总结后写成一条压缩记录。重建时，模型看到的是摘要、保留的近期原文和后续新消息。如果旧消息里有工具调用，切点必须保证保留内容的调用和结果还能配对。原始条目继续留在会话里。

项目里还有一层业务恢复。Router 按 Operation 建 Pi Session，同一个 Task 的后续追问从 PostgreSQL 的已提交历史重建所需上下文。轮内用 ReFold 缩短稳定、可回读的工具轨迹，轮间用 Handoff 传递结论、证据和未完成项。Worker 崩溃时，我还会单独核对任务提交和外部动作是否生效。恢复对话只能告诉我 Agent 看到了什么，业务是否可以继续要由持久状态决定。

### 会话树保存历史，父链决定可见范围

JSONL 第一行是会话头，记录会话身份等信息。随后的记录可以是消息、模型切换、压缩摘要或分支摘要等。顺序读文件可以重建 ID 索引，按父指针读才能确定分支。例如先写入 `m1 → m2 → m3`，再把当前位置移回 `m1`，追加 `m4` 时它的 `parentId` 是 `m1`。物理上 `m4` 排在 `m3` 之后，逻辑上它们分属两条路径。

![从同一告警分出链路和供电两条路径，当前只读取供电分支](/media/batch02-pi-session.svg)

`SessionManager` 按当前节点反向遍历 `parentId`，然后倒序排列，得到从根到当前节点的路径。建立 ID 索引通常要扫描全部条目，建好索引后单次寻路只走当前路径。选择路径和生成消息是两个步骤：模型切换记录更新运行设置，普通自定义状态条目可以只供扩展读取，只有可投影的条目进入模型上下文。最终请求还会按模型接口转换消息并带上系统提示和工具定义。

项目内置的 Pi 0.83.0 源码在重新打开文件时，以最后加载的有效会话条目作为默认位置。仅在内存里移动分支指针、随后没有追加记录，重启后默认位置可能与退出前不同。做服务化回放若要求恢复到**指定业务位置**，应由上层明确保存目标标识，再验证该节点属于对应会话和任务。

切换分支可选生成 `branch_summary`。它从旧当前位置向共同祖先回溯，取将要离开的那段工作，再把摘要追加到目标位置上。如果带过去的错误假设会影响独立复核，就直接换分支。两条路径的共同祖先已存在于目标路径中，无需靠跨分支摘要重新传递。

### Compaction 怎样找到切点并重建消息

1. **触发。** 可以主动执行 `/compact`，也可以按预算自动触发。在这个版本的常规阈值判断里，估计上下文量超过 `contextWindow - reserveTokens` 时会触发。阈值是留量策略，实际仍要应对提供方报溢出。工程上要把系统提示、工具 schema、附件和输出预留纳入预算。
2. **找可以切的位置。** 从路径尾部向前累计近期消息的估计 Token。用户消息通常是自然边界。遇到单个特别长的 Turn，也可在其内部合法的 assistant 消息处切开，给本轮前半段另做摘要再合并。不能从 `toolResult` 开始保留。例如 `assistant 调用 A、B → 结果 A → 结果 B` 要作为完整组切分。
3. **追加压缩记录。** 模型结合前次摘要和本次要淘汰的前缀生成新摘要。成功后追加 `compaction` 条目，`parentId` 指向写入前的末端，`firstKeptEntryId` 指向同一条路径上要保留的第一条旧记录。两个字段对应两个完全不同的位置。扩展可提供自定义摘要，接口以安装版本为准。
4. **投影。** 加载当前路径上最近的一条压缩记录，先把它转成摘要消息，再放入从 `firstKeptEntryId` 开始的保留段，最后拼上压缩记录之后的新消息。切回压缩点之前、且父链不经过该记录的分支时，旧压缩不会被套用。下一次压缩要同时消费前次摘要和此次新淘汰的原文。

![压缩记录追加到日志末端，重建模型上下文时摘要移到保留段之前](/media/pi-compaction-projection.svg)

用图中的编号，可以把裁剪后的构造过程写成下面的教学代码。输入是已经选好且有序的分支。真实 Pi 再按条目类型生成内部消息。这里在边界损坏时显式报错，便于展示服务侧的安全回退条件。

```javascript
function selectContextEntries(path) {
  const compactAt = path.findLastIndex(entry => entry.type === "compaction");
  if (compactAt === -1) return path;

  const summary = path[compactAt];
  const keepAt = path.findIndex(entry => entry.id === summary.firstKeptEntryId);
  if (keepAt < 0 || keepAt >= compactAt) {
    throw new Error("Invalid compaction boundary");
  }
  return [summary, ...path.slice(keepAt, compactAt), ...path.slice(compactAt + 1)];
}
```

举个只算历史的例子，原来 80k Token，保留最近 15k，把前 65k 总结为 3k，历史预算就约为 18k。模型可用的余量还取决于其他输入与预留输出。压缩文本应保留已确认事实、证据引用、接下来需要验证的假设。例如「当前窗口未见链路中断」和「排除链路故障」是两种不同结论，第二句还需要更强证据。

### Harness 里怎样把一次调查接到下一次

在项目的卫星终端回传排查中，一次 Operation 可以包含多轮模型与工具交互，后续用户追问会成为同一 Task 下的下一次 Operation。已有档案和本地 Router 源码支持这条主线。

| 机制 | 操作范围 | 下一次请求拿到什么 |
| --- | --- | --- |
| Pi Compaction | 一条会话分支的历史前缀 | 摘要和近期原始消息 |
| ReFold | 一次 Operation 内较旧、完整且可恢复的 Step | 已确认可折叠的工具组用带引用的进展卡片表示，近期轨迹保留原文 |
| Handoff | 同一 Task 下已完成的 Operation | 校验过的结论、约束、未完成项和证据引用。无效交接可从已提交历史回退重建 |

具体说，ReFold 的模型输出只提供折叠候选，运行时检查 Step 完整性、稳定边界和可恢复性后才成组替换调用与结果。当前档案记载的策略保留最近 3 个完整 Step，边界每 3 步推进一次。这样可以减少频繁改写请求前缀。平台仍须在真实请求上测量缓存收益。这项局部替换也与内容去重是两种机制。

成功 Operation 的 Handoff 随终稿一起提交。下一轮先校验归属、终稿一致性和引用范围，再决定带入完整交接、索引或原始历史。模型如需复核某条证据，通过 `restore_history` 读已存档的结果。直接重跑业务工具可能读到另一个时间点的数据，甚至产生新副作用。恢复时究竟能拿到哪些原文，也受租户、Task、提交范围和预算限制。

完整架构和实验条件见 [Harness 平台项目档案](#/doc/archive-satellite-agent)。跨轮校验见 [Handoff 的实现](#/doc/q-ctx-handoff)，前缀缓存和局部折叠的设计见 [长工具输出与证据保留](#/doc/q-interview-030-1)。

### 依据

- Pi 的格式、上下文构建和切点以本地 Agent 项目提交 `0ba4d5c` 所带的 Pi 0.83.0 包为核对基准。公开文档便于查阅，后续版本的默认值和接口可能演进。[会话格式](https://github.com/earendil-works/pi-mono/blob/main/packages/coding-agent/docs/session-format.md) · [压缩与分支摘要](https://github.com/earendil-works/pi-mono/blob/main/packages/coding-agent/docs/compaction.md) · [SessionManager](https://github.com/earendil-works/pi-mono/blob/main/packages/coding-agent/src/core/session-manager.ts)
- 项目核对入口包括 `router-task-context.ts`、`context-handoff.ts` 及 `context-folding/` 下的折叠和回读实现。图中告警、条目号和 Token 算例为教学数据。
