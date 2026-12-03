{"id":"q-pi-session-recovery-compaction","title":"Pi 如何通过会话树和上下文压缩管理长会话？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"第二批面经整理：Pi 如何通过会话树和上下文压缩管理长会话？","tags":[],"related":["ctx-compaction","agent-framework-evaluation"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q186、Q187；K257–K259、K263；用户提供的第二批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T06:26:05.000Z"}

## 参考回答
Pi 将会话记录为树状条目，每个条目有 ID 和父节点 ID，当前叶节点确定本次上下文所在的路径。回到某个历史节点继续生成时，可以形成新分支而不删除旧分支，适合尝试不同排查方案。上下文压缩则解决有限上下文窗口的问题：把较早的消息总结成摘要，保留近期原始消息，并通过压缩条目记录保留历史的起点。历史记录与模型当前实际接收的消息因此可以分离。

但这两种能力都不是业务事务回滚。切换分支不会撤销已执行的工具操作，恢复会话也不等于恢复进程内存、外部工具状态或任务所有权。我们的 Router 在每次 Operation 创建独立 Pi Session，由 PostgreSQL 历史重建上下文；长任务内部的渐进式局部折叠以及跨 Operation 的 Handoff 是平台层优化，不能等同于 Pi 原生整段摘要或原生分支能力。

## 深入理解：数据结构和上下文构造
假设排查某接收机的数据断流：从同一条告警出发，先查网络，后来返回告警节点改查电源。树形历史保留两条路线。示意条目（不是完整 Pi 序列化格式）：

```json
{"id":"m1","parentId":null,"type":"message","message":"排查数据断流"}
{"id":"m2","parentId":"m1","type":"message","message":"查询网络"}
{"id":"m3","parentId":"m2","type":"message","message":"网络正常"}
{"id":"m4","parentId":"m1","type":"message","message":"查询电源"}
```

实际 message 条目包含结构化消息；这里省略角色和工具调用关联字段。当前叶节点是 m4 时，沿 parentId 回溯到根并反转，只选择 m1→m4 所在分支。m2、m3 仍存储，但不会自动进入新分支的模型输入。需要继承其发现时，可显式附带分支摘要。

![会话树与模型可见上下文](/media/batch02-pi-session.svg)

压缩通常在接近上下文阈值时触发，也可手动触发。系统选择旧消息、生成摘要、记录 `firstKeptEntryId` 等边界，再构造模型输入。构造时需要保持工具调用和对应结果的协议完整性，不能只留下半段调用。Pi 支持在扩展事件中自定义压缩摘要。具体触发条件和扩展接口以项目安装版本为准。

例如原始历史 80k tokens，保留末尾 15k、把较早 65k 总结为 3k，则历史部分变为约 18k（示意，未计系统提示与工具定义）。摘要应保留任务目标、已尝试动作、证据编号、关键发现和未解决问题。不能把“可能是电源故障”压成“电源故障已确认”。

## 项目实践与实现边界
平台采用 Operation 独立 Session、PostgreSQL 重建历史；Run 内采用渐进式局部折叠，Operation 结束后通过 Handoff 传递有效任务状态。两类历史要区分：业务权威历史用于审计、恢复；压缩后的模型上下文用于推理。关联深入题 [q-interview-030-1](#/doc/q-interview-030-1) 讨论如何保留证据和降低 Prefix Cache 失效。

Pi 会话恢复只负责对话层。若 Worker 崩溃，平台还需判断 Turn 是否已提交、是否允许重试以及外部动作是否已经生效。不要把 session resume 宣称为业务级 exactly-once。

## 可能追问
**Q：为什么不直接删旧消息？** 删除会损害审计及证据回读能力，且遗漏任务状态；摘要是有损视图而非权威事实。

**Q：切换到旧分支，文件会一起回滚吗？** 不会。文件系统、数据库、第三方 API 都有独立状态；Coding Agent 要借助 Git 或其他显式恢复手段。

**Q：压缩失败怎么办？** 保持原历史不变，判断是否尚有上下文空间；若无法继续则返回明确错误或进入可恢复状态，而不是提交空摘要。

## 参考来源
- [Pi Sessions](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sessions.md)
- [Pi Compaction](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/compaction.md)
- [Pi SDK](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sdk.md)
- [SessionManager 源码](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/src/core/session-manager.ts)

## 补充追问

Pi 原生历史分支与压缩服务会话历史投影；平台在任务权威历史、证据控制、渐进折叠与跨 Operation Handoff 上有自身业务需求。Rewind/切换分支不撤销外部操作，压缩不等于去重。避免将 ReFold Dedup 写为项目能力。进一步阅读 [q-context](#/doc/q-context) 和 [q-ctx-handoff](#/doc/q-ctx-handoff)。
