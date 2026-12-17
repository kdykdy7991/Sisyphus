{"id":"q-rag-agentic-vs-traditional","title":"什么是 Agentic RAG？它和传统 RAG 有什么区别？","type":"question","category":"RAG 与知识检索","date":"2026-12-05","summary":"什么是 Agentic RAG？它和传统 RAG 有什么区别？","tags":["RAG"],"related":["rag-foundations","rag-agentic-and-graph","q-rag-project-reranker"],"stage":"技术对比","status":"initial","source":"RAG专题最终接入包_20261205.zip · Q227","updatedAt":"2026-12-17T07:49:09.239Z"}

**技术标签**：RAG、Agentic RAG、Agent、检索编排\
**题型标签**：概念原理、架构设计

**关联知识**：K133、K119、K123

> 来源说明：第三批本地问答 Q01；原始资料未标注独立面试公司或时间。

## Q：什么是 Agentic RAG？它和传统 RAG 有什么区别？

## 一、考察知识点

-   固定检索流水线与动态检索决策。
-   模型是否参与检索规划。
-   检索工具、证据评估和多轮检索。
-   自主性与成本、延迟、可靠性的权衡。

## 参考回答

我理解 Agentic RAG 的核心变化，不是简单地多检索几次，而是让模型参与检索过程中的决策。

传统 RAG 通常是用户提问后，按照预设流程执行检索、组装上下文和生成答案；Agentic RAG 则可以根据问题和中间结果，动态决定是否检索、选择什么工具、是否改写或拆分问题、是否继续补查，以及什么时候停止。

底层仍然可以使用 BM25、向量检索、SQL 或文件搜索。它的优势是能处理复杂查询和多跳问题，但也会增加模型调用、延迟、成本和运行时复杂度，所以我不会默认所有问题都使用 Agentic RAG。

## 三、深入理解与实现

一个基本实现可以包含：

1.  Planner / Router：判断问题类型、是否需要检索和检索工具。
2.  Retriever Tools：封装 BM25、Vector、SQL、文件搜索等。
3.  Evidence Grader：评估召回证据是否相关、是否覆盖问题。
4.  State Manager：记录原始问题、已检索证据、轮次和预算。
5.  Synthesizer：基于证据生成答案并保留来源。

如果证据不足，可以改写 Query 或补充检索；如果证据充分就生成；达到最大轮次或预算后，应明确说明证据缺口或拒答，不能无限重试。

## 四、延伸追问

**追问 1：多轮检索是不是 Agentic RAG？**

不一定。如果每轮检索步骤和条件完全由程序预先固定，它更像多阶段检索工作流。Agentic RAG 的关键是模型根据中间结果参与下一步决策。

**追问 2：Agentic RAG 一定比传统 RAG 好吗？**

不一定。简单事实查询用传统 RAG 更直接，Agentic RAG 可能增加无效调用。应该根据查询复杂度和真实评测结果决定是否引入。

**追问 3：怎么防止 Agent 一直检索？**

设置最大轮次、时间和 Token 预算；检测重复 Query 和无进展；设置证据充分性与拒答策略，并记录停止原因。

**状态**：已整理；问题与回答按原始资料整理，不代表本人项目已实现其中所有候选组件。

## 关联专题资料

- [第一章｜RAG 基础与概念边界](#/doc/rag-foundations)
- [第五章｜Agentic RAG 与 GraphRAG：让检索具备动态决策能力](#/doc/rag-agentic-and-graph)
