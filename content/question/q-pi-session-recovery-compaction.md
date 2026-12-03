{"id":"q-pi-session-recovery-compaction","title":"Pi 怎样恢复长会话，切换分支后模型还能看到哪些历史？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"拆解 Pi 的 JSONL 会话树、分支摘要、Compaction 和模型上下文构造，并对照 Router 的任务恢复与跨轮交接。","tags":["Pi Agent","会话树","上下文压缩","ReFold","Handoff"],"related":["ctx-compaction","agent-framework-evaluation","archive-satellite-agent","q-ctx-handoff","q-interview-030-1"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q186、Q187；K257–K259、K263；用户提供的第二批面经审核稿","factStatus":"正文来自用户提供的替换稿，源码、项目资料与教学示例的依据见文内。","updatedAt":"2026-12-03T15:24:17.396Z"}

## 参考回答

Pi 的会话管理实际上解决了三个不同的问题：会话持久化、分支管理和有限上下文管理。

首先，Pi 默认将会话保存到本地 JSONL 文件。它不是只保存一段最终摘要，而是将用户消息、模型响应、工具执行结果、压缩摘要等记录为不同类型的 Entry。每个会话 Entry 通过 `id` 和 `parentId` 形成树状关系，当前的 `leafId` 表示会话正在使用的位置。

恢复会话时，Pi 重新加载历史记录，根据当前叶节点沿父节点回溯，得到当前分支，再重建用于模型推理的消息序列。因此，恢复会话并不是恢复之前模型的内部状态，而是由 Harness 重新组织历史上下文，让模型继续执行任务。

如果通过 `/tree` 切换分支，模型默认只能看到目标分支及其祖先路径上的有效历史，其他分支的原始消息不会自动进入上下文。如果用户选择生成分支摘要，Pi 会将离开分支中的相关信息概括后附加到目标分支，从而继承必要的工作经验。

对于长会话，Pi 会通过 Compaction 压缩旧历史，将较早的消息替换为摘要，同时保留近期原始消息。原始记录依然保存在会话文件中。下一次推理使用的是当前分支上的最新有效压缩摘要、保留消息以及压缩后新增的消息，而不是整个会话文件。

所以，这套设计最重要的思想是**将完整的持久化历史与模型实际使用的有限上下文分离**。它既支持长任务恢复和分支探索，又能控制模型的上下文长度。不过，摘要是有损的，会话恢复也不等于工具进程恢复或工作区文件回滚，这些问题需要额外的工程机制解决。

## 2. 深入理解

### 2.1 先区分 Session、Entry、Turn 和模型上下文

理解 Pi 的关键，是不要把“会话文件里有什么”和“模型这次能看到什么”混为一谈。

![从持久化历史到模型上下文](/media/pi-session-01-history-to-context.svg)

| 概念 | 含义 |
|---|---|
| Session | 一次持久化会话，通常对应一个 JSONL 文件 |
| Entry | 会话中的一条结构化记录，例如用户消息、工具结果或压缩摘要 |
| Turn | Agent Loop 中的一个执行轮次；一次用户输入可能触发多个模型与工具交互轮次 |
| Branch | 从某个根节点到当前会话位置的一条历史路径 |
| leafId | 当前活动位置的 Entry ID；不一定是拓扑意义上没有子节点的叶子 |
| Context | 本次发送给模型的有效消息及系统提示、工具定义等输入 |

例如，用户说“检查为什么工单提交失败”，Agent 读取代码、调用工具、分析结果，再继续读取文件，最后给出回答。这里是一次用户请求，却可能产生多个 assistant 和 toolResult 消息以及多个 Agent Loop 轮次。

因此，**一个 Entry 不等于一次 Turn，更不等于一次完整的用户请求。** 一条 assistant 消息也可能包含多个工具调用，而每个工具的返回结果又可以形成独立的消息记录。

如果从未主动切换分支，会话仍然采用树状数据结构，只是通常没有分叉，形成一条连续的链。不同 Session 并不是同一棵会话树上的不同叶子。

### 2.2 Pi 如何持久化一段会话？

JSONL（JSON Lines）是一种每行保存一个 JSON 对象的文件格式，适合追加记录。Pi 默认在 `~/.pi/agent/sessions/` 下按工作目录组织会话；使用 `--no-session` 则不保存可供退出后恢复的会话。[1]

下面是一个简化的会话文件示例。省略了时间戳、模型标识、调用统计等实际字段，不是可以直接导入 Pi 的完整文件。

```jsonl
{"type":"session","version":3,"id":"session-01","cwd":"/workspace/app"}
{"type":"message","id":"u1","parentId":null,"message":{"role":"user","content":"检查工单提交失败原因"}}
{"type":"message","id":"a1","parentId":"u1","message":{"role":"assistant","content":[{"type":"toolCall","id":"call-1","name":"read","arguments":{"path":"router.ts"}}]}}
{"type":"message","id":"t1","parentId":"a1","message":{"role":"toolResult","toolCallId":"call-1","toolName":"read","content":[{"type":"text","text":"router.ts 的内容"}],"isError":false}}
{"type":"message","id":"a2","parentId":"t1","message":{"role":"assistant","content":[{"type":"text","text":"发现请求参数校验存在问题"}]}}
```

注意两种不同的 ID：`parentId` 用于连接会话历史；`toolCallId` 用于匹配某次工具调用与它的返回结果。它们不是同一个概念。

会话头部的 `type: session` 记录会话元数据，并不是普通的树节点。其余 Entry 除了 `message`，还包括 `compaction`、`branch_summary`、`model_change`、`thinking_level_change`、`custom`、`custom_message` 等。[2]

这些记录并不都应成为模型消息。例如，模型切换记录用于恢复设置，扩展的 `custom` 记录可以用于保存内部状态，`custom_message` 才是向模型上下文注入内容的一类记录。

追加式设计的价值在于：修改活动分支或压缩上下文时不必删除原始记录，历史可以保留用于审计、重新构造上下文以及探索其他方案。不过，文件追加本身并不等于具有数据库级事务与崩溃一致性保证。

### 2.3 会话恢复的核心：沿当前 leafId 回溯

假设一个 Session 中存在以下历史：

![同一会话中的两条调查分支](/media/pi-session-02-session-tree.svg)

其中 A、B 是共同历史，C、D 是方案一，E、F 是方案二。假如活动位置是 D，当前路径为 A → B → C → D；切换到 F 后则是 A → B → E → F。

注意 JSONL 的文件写入顺序可能是 A、B、C、D、E、F，但模型不应该直接按文件行顺序接收全部记录，否则两个方案的历史就混在一起了。

在实现上，Pi 根据 ID 构建索引，再从目标节点反复读取 `parentId`，最后将逆序路径翻转。以下是等价的教学伪代码，并非 Pi 原始源码：

```python
def get_path(entries, leaf_id):
    by_id = {entry['id']: entry for entry in entries}
    path = []
    while leaf_id is not None:
        entry = by_id[leaf_id]
        path.append(entry)
        leaf_id = entry['parentId']
    return list(reversed(path))
```

建立索引需要 O(N) 的时间和空间，N 是会话 Entry 数量。已有索引时，单次路径回溯的复杂度主要取决于分支深度 O(d)，不需要遍历所有兄弟分支。

Pi 的 `buildSessionContext()` 并不是简单调用上述函数后就把记录直接提交给模型：它还需要处理当前路径上的压缩记录、摘要、模型设置及消息投影。公开主线源码中可以看到 `buildSessionPath()`、`buildContextEntries()` 和 `buildSessionProjection()` 等职责分层。[3]

对于使用者，`pi --continue` 可以继续当前目录最近的会话，`pi --resume` 或交互模式的 `/resume` 用于选择历史会话，`/tree` 则是在当前会话中导航。[1]

**恢复的是可重新构造的逻辑上下文，而不是原先模型的显存、隐藏状态、正在执行的子进程或 KV Cache。** 即使服务器上的 Prefix Cache 恰好仍然可命中，那也是推理优化，不是会话正确恢复的前提。

### 2.4 切换分支后，旧分支究竟还能不能被模型看到？

要区分两种情况：只切换位置，以及切换时选择生成分支摘要。

**情况一：不生成分支摘要。** 假设从 D 切到 F，新的会话路径是 A、B、E、F。C 和 D 仍保存在 JSONL 中，但它们不是 F 的祖先，所以它们的原文不会自动进入本轮模型上下文。

**情况二：生成分支摘要。** Pi 找到两个位置的最近公共祖先 B，将旧分支独有的 C、D 作为摘要候选，根据预算选择内容并生成摘要 S，再将 S 作为 `branch_summary` 记录附加到 F 后面。

![分支切换与选择性摘要继承](/media/pi-session-03-branch-summary.svg)

此时新路径是 A、B、E、F、S；模型能够通过 S 获得方案一中的重要信息，但这不是完整的 C、D 原文，也不代表两个分支被自动合并。

相应的结构可以简化为：

```json
{
  "type": "branch_summary",
  "id": "S",
  "parentId": "F",
  "fromId": "D",
  "summary": "方案一已验证网络正常，仍需排查接口授权。"
}
```

其中 `parentId` 决定 S 被放在哪条活动路径上，`fromId` 标记摘要来自哪个旧位置。分支摘要的生成逻辑可在 `collectEntriesForBranchSummary()`、`prepareBranchEntries()` 和 `generateBranchSummary()` 等函数中找到。[4]

这里的“切换到 F”指逻辑上的目标继续位置。交互式 `/tree` 如果选择历史用户消息，Pi 会将其文本放回编辑器供修改后提交；选择 assistant 等其他位置则可以继续其后内容。因此不能简单认为任何被选中的用户节点都会原样作为新请求的最后一条消息。[1]

**分支导航不等于 Git Checkout。** 如果旧分支已经修改 `router.ts`，切换分支并不会自动撤销该修改。新分支上的 Agent 仍可能通过读文件看到旧分支造成的工作区变化。想隔离两种实现路线，可以配合 Git worktree、独立工作目录或明确的版本检查点。会话树管理的是对话记录，不是文件系统快照。

### 2.5 长会话如何进行 Compaction？

即使从未分支，一条会话也可能积累大量历史消息。直接将所有原始消息反复送入模型会消耗上下文窗口，因此 Pi 将旧消息概括为摘要，保留最近的细节。

自动压缩的基本触发条件为：

```text
contextTokens > contextWindow - reserveTokens
```

公开主线文档列出的默认 `reserveTokens` 为 16,384，`keepRecentTokens` 为 20,000；两者都可配置，且不同版本可能改变默认值。[5]

`reserveTokens` 用于决定何时触发压缩，不等于固定的最大输出 Token 数；`keepRecentTokens` 用于确定要保留的近期原始历史的大致规模，也不是最终输入的硬上限。

假设模型上下文窗口为 64,000 Token，采用上述预留值，触发阈值为 47,616 Token。当前上下文估计为 50,000 Token 时会满足触发条件。压缩后的实际输入长度还取决于摘要长度、保留历史、系统提示和工具定义等，不能直接认为等于 20,000。

![长会话压缩前后及原文保留边界](/media/pi-session-04-compaction.svg)

压缩过程可以理解为五步：

1. 从当前有效历史的末尾向前估算 Token 数量，寻找保留边界。
2. 提取边界之前需要概括的历史；如果此前已有压缩，还要结合旧摘要和下一批待概括的消息。
3. 调用模型生成结构化摘要，记录任务目标、约束、进度、关键决策和后续步骤等有助于继续执行的信息。
4. 向原会话追加 `compaction` 记录，其中包含摘要与 `firstKeptEntryId`，用来定位保留区间。
5. 重建下一次模型输入，将旧历史的原文贡献替换为摘要，继续携带保留区间和压缩之后新增的消息。

下面以图中的历史为例：

```json
{
  "type": "compaction",
  "id": "c1",
  "parentId": "e6",
  "summary": "用户要求修复取消语义，已确认迟到结果覆盖终态的问题。",
  "firstKeptEntryId": "e4",
  "tokensBefore": 50000
}
```

如果之后又追加 e7 和 e8，原始记录仍是 e1、e2、e3、e4、e5、e6、c1、e7、e8；但有效的对话历史变为 c1 的摘要、e4、e5、e6、e7、e8。摘要在模型上下文中的位置被提前了，而不是机械地出现在它写入文件时的位置。

切分点还必须尊重消息结构。例如，不能在某个工具返回结果之前直接切开，把 toolResult 留在上下文中，却删除对应的 assistant tool call。Pi 通常倾向于在用户消息边界切分，遇到特别长的单个用户请求时也可在合适的 assistant 消息处切分，并为该请求已执行的前缀生成摘要。[5]

对于多次 Compaction，重建时使用活动路径上的最新压缩边界，而不是把所有历史压缩摘要无条件叠加到输入中。摘要不断迭代也可能累积信息损失，因此关键工程约束不应只依赖摘要保存。

### 2.6 最终发送给 LLM 的消息是如何生成的？

这里可以将 SessionManager 看作一个历史投影器：原始记录负责保存事实，而活动位置、压缩边界及上下文规则负责决定哪些事实进入本次推理。

```text
原始 Entry 集合
  → 按 leafId 找到活动路径
  → 应用活动路径上的最新 Compaction
  → 转换有效消息和摘要，排除纯元数据
  → 叠加系统提示、工具定义及项目上下文
  → 适配模型 Provider 的请求格式
```

公开主线还支持 `context_edit` 等追加式记录，对历史消息的上下文贡献进行省略或替换，原始记录仍保持不变；相应的投影操作由 `buildSessionProjection()` 处理。较早版本的 API 和 Entry 类型可能不同，不应将主线新增机制直接当成项目已集成能力。[2][3]

这里的内部 `AgentMessage` 类型，也不等同于任意模型 API 接受的 `messages` JSON。压缩摘要、分支摘要等内部消息需要转换为 Provider 可接受的格式；使用本地推理服务时还涉及模型的 Chat Template。

这就是为什么不能直接任意拼接两个分支的 Entry。即使某个 Provider 允许连续的 user 消息，也不代表所有模型的模板都允许，且工具调用与工具结果还必须保持正确的对应关系。合法路径选择、消息投影和 Provider 格式适配解决的是三个不同层面的正确性问题。

### 2.7 Compaction、Branch Summary 和会话恢复的关系

| 机制 | 要解决的问题 | 是否改变活动位置 | 是否默认删除历史原文 |
|---|---|---|---|
| Session Resume | 退出后继续已有会话 | 打开相应会话并确定活动位置 | 否 |
| Tree Navigation | 同一会话中探索另一条路径 | 是 | 否 |
| Branch Summary | 向目标分支继承旧分支的必要信息 | 在目标位置追加摘要 | 否 |
| Compaction | 减少当前分支的模型输入长度 | 追加压缩记录 | 否 |

两种摘要机制的区别尤其值得记住：Compaction 压缩的是活动路径中的旧历史，Branch Summary 转移的是离开路径中的部分信息。前者主要应对上下文预算，后者主要应对分支间信息继承。

## 3. 项目实践：Pi 原生会话与我的 Router 平台有什么关系？

我的 Agent 平台基于 Pi 构建执行能力，但对外提供的是异步 AaaS 接口。外部系统提交告警研判任务，不需要直接操作 Pi 的本地会话文件。

在 Router V1 中，Task 表示持久业务任务，Operation 表示一次输入触发的执行。每个 Operation 使用独立的 Pi Session 执行，跨 Operation 的业务历史由 PostgreSQL 重新构造；已成功提交的有效历史才进入后续执行。平台另外设计了 Run 内渐进式局部折叠以及 Operation 结束后的 Handoff，用于解决不同层面的上下文管理问题。

![Pi 会话管理与 Router 持久任务的职责边界](/media/pi-session-05-router-boundary.svg)

这个设计有两个不同的恢复层次：

**Operation 内的上下文连续性**：模型需要保留当前调查目标、近期工具调用与证据，并通过上下文管理机制控制长工具轨迹的长度。这属于执行层的历史组织问题。

**跨 Operation 的业务连续性**：新的 Operation 不应依赖一个旧 Pi Session 在内存里一直存在，而应从平台持久化的有效历史、任务状态和相关执行记录重新构造输入。这属于业务状态管理问题。

例如用户在告警研判完成后补充“再查一下近 24 小时的网络异常”。这次输入创建新的 Operation，平台从 Task 的有效历史及必要上下文构造此次调查输入；它不是要求用户在同一个 Pi CLI Session 中执行 `/tree` 或 `/resume`。

同理，Worker 崩溃恢复、取消后迟到结果不得覆盖终态等问题，需要平台自己的状态机、事务及结果提交规则解决。Pi 能重建会话历史，不代表它能够替代 Router 的持久业务状态管理。

面试中应该明确：我对 Pi 的原生树状会话和压缩机制有理解，但没有必要声称 Router V1 直接使用了交互式 `/tree` 分支操作或原生压缩的所有能力。ReFold 和 Handoff 也应与 Pi 原生 Compaction 分开描述，不能将它们视为同一个实现。

## 4. 可能追问

### Q1：我从来没有使用过 `/tree`，是不是我的 Session 就只有一个节点？

不是。每次保存用户消息、assistant 响应或工具结果都可能追加新的 Entry。如果从来没有主动分支，常见情况是多个 Entry 形成一条链，只有一个活动位置，而不是只有一个 Entry。Session 是整次会话的容器，Entry 是会话中的结构化记录。

### Q2：如果回到压缩之前的某个历史节点，还能看到原始消息吗？

可以重新从该节点构造其祖先路径。假设压缩记录 c1 位于 e6 后面，那么导航回 e3 时，c1 不在新的活动路径上，就不会对这条路径产生压缩效果。e1 至 e3 的原始消息能够重新参与上下文构造，前提是这些消息本身没有被其他仍然有效的压缩边界或上下文规则排除。

这不是从摘要中无损解压原文，而是重新读取从未删除的历史记录。如果继续执行后上下文再次过长，仍可能触发新的 Compaction。

### Q3：为什么不把全部分支同时发送给模型，让模型自己决定哪些历史有用？

这样会扩大 Token 成本，并可能把互相冲突的假设、工具结果和任务目标混入同一个上下文。模型也不能仅靠消息顺序可靠判断哪些结论属于当前方案。更合理的方式是先由 Harness 选择有效路径，在必要时通过分支摘要或受控的历史检索补充其他信息。原始数据保存完整与推理输入尽量精简并不矛盾。

### Q4：如果摘要漏掉了关键需求或准确的日志内容怎么办？

压缩本质上是有损语义总结，无法保证每个细节都保留。对于任务目标、API 契约、验收条件等不可丢失的信息，应保存在版本化规格或其他权威结构化状态中；对于精确错误日志、工具原文和证据，应保留可定位的原始记录，并在需要时通过受控工具重新查询。

Pi 的原始 Session 可用于审计或扩展实现历史查询，但不能假定默认 Agent 会自动检索所有被压缩掉的原文。摘要是否保留关键字段，需要通过长任务回放和专项测试来验证。

### Q5：会话恢复能保证之前的工具调用继续执行吗？

不能。会话历史能记录已发出的调用和已收到的结果，但不能据此断言外部操作是否已经成功提交。例如，某次写操作可能已在外部系统生效，却因进程崩溃而未写入本地结果。直接重放就可能造成重复操作。

生产系统需要为副作用工具设计幂等键、执行状态持久化、结果查询、重试边界或人工确认。对于只读调查工具，可以根据数据时效和预算选择重新执行。恢复上下文与恢复外部副作用是两类工程问题。

### Q6：Compaction 会影响 Prefix Cache 吗？

可能，而且常常会影响。Prefix Cache 的复用依赖模型输入前缀中的 Token 序列一致性。当旧消息被摘要替换后，从发生改变的位置开始，后续输入通常不能复用原本对应的完整前缀缓存。保持不变的公共前缀仍可能命中，具体取决于推理引擎的缓存实现、块边界及缓存驻留情况。

因此压缩不是越频繁越好。应该同时考虑长任务成功率、上下文预算、压缩调用成本、信息损失和缓存命中。在项目中，这正是研究渐进式局部折叠、减少历史前缀频繁改写的动机之一。不能用某次 Token 降低比例直接推断所有任务的延迟收益。

### Q7：如何验证上述机制的实现是否正确？

可以构造一个最小会话树，记录两条分支分别包含的唯一标识，然后检查以下行为：切换活动分支后，另一分支独有的消息不会出现在有效历史；生成分支摘要后，只出现摘要而不是另一分支的原文；追加压缩记录后，只保留摘要和指定边界之后的消息；回到压缩记录的祖先位置后，不应继承未来的压缩摘要。

在真实 Pi 环境中，除了观察 TUI，还应检查导出的 JSONL、SessionManager 生成的有效上下文以及必要时的 Provider 请求，不能把模型是否记得某个词当作唯一证据。下面的 Python 示例 演示并断言上述核心路径投影行为，它是简化教学模型，不是对 Pi 原生代码的集成测试。

```python
"""Teaching example: path selection and one compaction boundary, not Pi source."""

def entry(i, parent, kind='message', **extra):
    return dict(id=i, parentId=parent, type=kind, **extra)


def path(entries, leaf):
    index = {e['id']: e for e in entries}
    result = []
    while leaf is not None:
        e = index[leaf]
        result.append(e)
        leaf = e['parentId']
    return result[::-1]


def project(entries, leaf):
    history = path(entries, leaf)
    compact = [i for i, e in enumerate(history) if e['type'] == 'compaction']
    if compact:
        i = compact[-1]
        c = history[i]
        k = next(j for j, e in enumerate(history) if e['id'] == c['firstKeptEntryId'])
        history = [c] + history[k:i] + history[i+1:]
    return [e['id'] for e in history]


tree = [entry('A', None), entry('B', 'A'), entry('C', 'B'),
        entry('D', 'C'), entry('E', 'B'), entry('F', 'E'),
        entry('S', 'F', 'branch_summary', fromId='D', summary='Summary of C,D')]
assert project(tree, 'D') == ['A', 'B', 'C', 'D']
assert project(tree, 'F') == ['A', 'B', 'E', 'F']
assert project(tree, 'S') == ['A', 'B', 'E', 'F', 'S']
linear = [entry(f'e{i}', f'e{i-1}' if i > 1 else None) for i in range(1,7)]
linear += [entry('c1', 'e6', 'compaction', firstKeptEntryId='e4', summary='Summary of e1-e3'), entry('e7', 'c1'), entry('e8', 'e7')]
assert project(linear, 'e8') == ['c1', 'e4', 'e5', 'e6', 'e7', 'e8']
assert project(linear, 'e3') == ['e1', 'e2', 'e3']
print('5 assertions passed: branch A, branch B, branch summary, compaction, pre-compaction navigation.')
```

## 5. 参考来源

[1] [Pi — Sessions and Context](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sessions.md)：会话命令、分支导航和存储方式。

[2] [Pi — Session File Format](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/session-format.md)：Entry 类型、树结构和有效上下文构建。

[3] [Pi — session-manager.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts)：路径回溯、压缩感知的 Entry 选择与消息投影。

[4] [Pi — branch-summarization.ts](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/compaction/branch-summarization.ts)：公共祖先、旧分支内容收集与摘要生成。

[5] [Pi — Compaction Reference](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/compaction.md)：触发条件、切分边界、多次压缩与分支摘要。
