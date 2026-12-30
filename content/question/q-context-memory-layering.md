{"id":"q-context-memory-layering","title":"上下文怎么管理？长期记忆和短期记忆怎么存？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-23","updatedAt":"2026-12-23T07:41:03.000Z","summary":"按底层存储、短期记忆、长期记忆三层说明上下文管理：原始记录完整持久化，Refold 与 Handoff 分别管理任务内与跨 Session 记忆，RAG/Skill 提供领域知识，并参考 ACE 实现跨任务经验学习 MVP。","tags":["Agent Harness","上下文管理","短期记忆","长期记忆","Refold","Handoff","ACE"],"related":["record-company-a-1","q-refold-vs-handoff","q-context","q-ctx-handoff","q-agent-project-rsi","q-agent-multi-turn-state-management","q-ctx-assembly","q-pi-session-recovery-compaction"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答","factStatus":"分层设计、Refold/Handoff 机制与 ACE MVP 状态来自用户口述；ACE 收益尚待评测，规划口径另见 q-agent-project-rsi"}

## 考察意图

这是一道综合性架构设计题，需要先区分持久化、短期记忆、长期记忆三个概念，再按「底层存储 → 短期记忆 → 长期记忆」的顺序组织回答，说清各自存什么、作用范围与解决什么问题。

## 参考回答

我们将原始历史记录、短期记忆和长期记忆分开管理。

**在底层存储方面，**原始消息、工具调用及返回结果始终完整持久化保存。上下文压缩只改变模型当前能够看到的内容，不影响原始数据。

**在短期记忆方面，**我们主要设计了两套机制：

- **Refold：** 负责 Session 内的渐进式上下文压缩。分阶段将历史片段替换为摘要和位置索引，控制上下文规模。当 Agent 需要查看详细信息时，可以通过原文回读工具获取对应片段。
- **Handoff：** 负责跨 Session 的上下文衔接。同一个 Task 下创建新的 Session 时，只传递上一轮的关键结论、任务状态和待处理事项，避免重复携带大量历史查询日志。

**在长期记忆方面，**除了通过 RAG 和 Skill 提供已有的领域知识，我们最近也参考 ACE（Agentic Context Engineering）实现了一个 MVP。

它主要负责从历史任务的执行轨迹和反馈中提炼可复用的经验，例如有效的故障排查路径、工具使用经验以及容易出现的错误。经验独立于 Task 进行管理，通过增量更新、版本管理和人工审核，在后续任务中按配置注入 Agent 上下文。

目前 ACE 还处于 MVP 阶段，实际收益仍需要进一步评测。

| 机制 | 作用范围 | 解决的问题 |
| --- | --- | --- |
| 持久化 | 全部历史记录 | 原始信息保留 |
| Refold | Session 内 | 上下文规模控制 |
| Handoff | 同一 Task 的多个 Session | 任务状态延续 |
| ACE | 跨 Task | 历史经验学习与复用 |
| RAG / Skill | 跨 Task | 已有领域知识供给 |
