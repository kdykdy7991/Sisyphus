{"id":"q-rag-agentic-runtime-design","title":"如果让你设计一个 Agentic RAG 系统，你会怎么设计它的运行时？","type":"question","category":"RAG 与知识检索","date":"2026-12-05","summary":"如果让你设计一个 Agentic RAG 系统，你会怎么设计它的运行时？","tags":["RAG"],"related":["rag-end-to-end","rag-agentic-and-graph","rag-evaluation-diagnostics"],"stage":"实现机制","status":"initial","source":"RAG专题最终接入包_20261205.zip · Q229","updatedAt":"2026-12-05T09:54:04.328Z"}

**技术标签**：Agentic RAG、Runtime、State、Tool Calling\
**题型标签**：系统设计

**关联知识**：K133、K123、K127、K121、K130

> 来源说明：第三批本地问答 Q03；原始资料未标注独立面试公司或时间。

## Q：如果让你设计一个 Agentic RAG 系统，你会怎么设计它的运行时？

## 一、考察知识点

-   Planner、Retriever、Grader、Synthesizer 的职责。
-   状态结构和条件路由。
-   多轮检索和停止条件。
-   工具权限、预算和可观测性。

## 参考回答

我会把它设计成一个有状态、可追踪、带预算的检索循环，而不是让模型自由调用工具。

1.  首先把原始问题和会话上下文整理成规范化 Query。
2.  Planner 决定直接回答、调用哪种检索工具，或者拆分子问题。
3.  Retriever 执行 BM25、向量检索、SQL 或文件搜索。
4.  Grader 检查结果相关性、证据覆盖和冲突情况。
5.  如果证据不够，在预算内改写或补查；如果足够就生成答案。
6.  整个过程中由程序维护状态、权限、超时、最大轮次和 Token 预算。

## 三、深入理解与实现

建议状态至少包含：

-   原始 Query 和规范化 Query。
-   子问题及其完成状态。
-   已召回证据和来源 ID。
-   工具调用历史。
-   当前检索轮次和剩余预算。
-   停止原因。

程序负责确定性约束，模型负责检索策略和证据综合。对于重复 Query、无进展和预算耗尽，要有明确的退出路径。

## 四、延伸追问

**追问 1：为什么要保留原始 Query？**

防止连续改写后偏离用户原始意图，也便于追踪每次检索动作的来源。

**追问 2：Grader 是否一定需要 LLM？**

不一定。可以结合规则、检索分数、元数据和 LLM Judge。是否使用 LLM 应由准确率、成本和延迟决定。

**追问 3：如果工具超时怎么办？**

要区分无副作用的搜索请求和有副作用的工具；搜索可以在预算内重试，但需要幂等或去重机制。无论如何不能无上限重试。

**状态**：已整理；问题与回答按原始资料整理，不代表本人项目已实现其中所有候选组件。

## 关联专题资料

- [第三章｜传统 RAG 工程实现](#/doc/rag-end-to-end)
- [第五章｜Agentic RAG 与 GraphRAG：让检索具备动态决策能力](#/doc/rag-agentic-and-graph)
- [第六章｜RAGAS 与 RAG 质量评测：从单项指标到实验闭环](#/doc/rag-evaluation-diagnostics)
