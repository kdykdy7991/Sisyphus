{"id":"rag-agentic-and-graph","title":"第五章｜Agentic RAG 与 GraphRAG：让检索具备动态决策能力","type":"knowledge","category":"RAG 与知识检索","date":"2026-12-05","summary":"Agentic RAG 与 GraphRAG：让检索具备动态决策能力","tags":["RAG"],"related":["rag-long-context-selection","rag-evaluation-diagnostics","q-rag-retrieval-selection","q-coding-agent-context-selection","q-rag-agentic-vs-traditional","q-interview-113-2","q-rag-agentic-runtime-design","q-interview-086","agent-architecture-selection"],"source":"RAG专题最终接入包_20261205.zip · 05_AgenticRAG与GraphRAG.md","updatedAt":"2026-12-05T09:54:04.328Z"}

> 本章聚焦两个容易被混为一谈的概念：Agentic RAG
> 是让模型参与检索决策；GraphRAG
> 是用知识图谱和社区结构组织知识。二者可以组合，但不是同一种技术。

## 1. Agentic RAG 是什么

传统 RAG 通常按预设流程执行：

`Query → Retrieval → Context Assembly → LLM → Answer`

检索器通常在每次请求中执行固定的召回策略，模型主要负责利用已返回的上下文生成答案。

**Agentic RAG（Agentic Retrieval-Augmented Generation）** 则让模型或
Agent 参与检索过程中的决策，例如：

-   当前问题是否需要外部检索？
-   应该调用 BM25、向量检索、SQL、文件搜索还是其他工具？
-   原始 Query 是否需要改写、扩展或拆分？
-   第一轮结果是否足够相关、是否覆盖所有子问题？
-   是否需要补充检索、换一个工具，或者继续追查证据？
-   何时可以停止检索并生成答案？

它不是一种固定算法，而是一类检索控制架构。底层仍然可以复用
BM25、向量数据库、SQL、Graph Search、文件系统搜索等工具。

![传统 RAG 与 Agentic RAG 的控制权对比](/media/rag-study/diagram-09.svg)

### 1.1 关键变化不是"多调用几次检索"

Agentic RAG
的关键不在于检索次数，而在于检索过程是否根据中间结果动态调整。

-   如果问题简单、上下文足够，Agent 可以直接回答，不必检索。
-   如果第一轮召回结果相关性不足，Agent 可以改写 Query 后重试。
-   如果问题涉及多个事实，Agent 可以拆成多个子问题分别检索。
-   如果第一轮证据揭示了新的实体或关系，Agent 可以据此构造下一轮检索。
-   如果证据已经充分，或者预算已经耗尽，Agent 应停止。

因此，"固定流程多执行几轮"不一定就是 Agentic
RAG；如果每一步都由程序预先规定，模型不参与检索决策，更准确地说是多阶段检索工作流。

### 1.2 Agentic RAG 不是一个单一实现

常见实现可以按自主程度理解：

| 形态 | 模型参与的决策 | 典型机制 |
| --- | --- | --- |
| 条件路由 | 是否检索、选择哪个知识源 | Query Router、Tool Calling |
| 纠错检索 | 召回结果是否相关、是否改写 | Document Grading、Query Rewrite |
| 多步检索 | 如何拆分问题、如何补查 | Query Decomposition、Multi-hop Retrieval |
| 工具驱动搜索 | 根据证据选择不同搜索工具 | BM25、Vector、SQL、文件搜索 |
| 研究型 Agent | 规划、搜索、阅读、交叉验证、停止 | Planner + Search/Read Tools + Synthesis |

这些形态可以组合，但不应把所有高级机制都默认放进一个系统。检索自主程度越高，通常意味着更高的延迟、成本和运行时复杂度。

## 2. Agentic RAG 的运行时架构

可以将一个 Agentic RAG 拆成五个核心部分：

1.  **Planner /
    Router**：理解用户问题，判断是否检索、选择检索工具或生成子问题。
2.  **Retriever Tools**：提供
    BM25、向量检索、SQL、文件搜索、图查询等确定性能力。
3.  **Evidence
    Grader**：评估召回内容与问题的相关性、证据覆盖和冲突情况。
4.  **State
    Manager**：记录原始问题、子问题、已检索证据、轮次、预算和停止原因。
5.  **Answer
    Synthesizer**：基于证据生成回答、引用来源；证据不足时明确说明。

![Agentic RAG 有界控制循环](/media/rag-study/diagram-10.svg)

### 2.1 官方参考架构：Milvus + LangGraph

下面是 Milvus 文档提供的 Agentic RAG 架构图，展示 Query Router、Vector
Search、Grade、Query Rewrite 和 Generator
之间的关系。它是某一参考实现，不是 Agentic RAG 的唯一架构。

![Milvus 官方 Agentic RAG 架构图](/media/rag-study/source-10.png)

[打开原图](https://milvus-docs.s3.us-west-2.amazonaws.com/assets/agentic_rag_with_langgraph_architecture.png)

来源：[Milvus Docs --- Agentic RAG with Milvus and
LangGraph](https://milvus.io/docs/agentic_rag_with_milvus_and_langgraph.md)。

LangGraph
官方教程也给出了可视化的状态图，重点是模型可以选择直接回答或调用
Retriever；检索后通过条件边进入文档评估，若相关性不足则改写 Query
再次检索。

![LangGraph 官方 Agentic RAG 状态图](/media/rag-study/source-11.png)

[打开原图](https://mintcdn.com/langchain-5e9cc07a/-_xGPoyjhyiDWTPJ/oss/images/agentic-rag-output.png?fit=max&auto=format&n=-_xGPoyjhyiDWTPJ&q=85&s=ddedbd57514888e614ece260092201df)

来源：[LangChain Docs --- Build a custom RAG agent with
LangGraph](https://docs.langchain.com/oss/python/langgraph/agentic-rag)。

### 2.2 状态设计

不要只把 Agentic RAG 看成一串
Prompt。多轮检索需要明确状态，否则很难知道已经查过什么、哪些证据支持哪个结论、下一步为什么继续。

一个示意状态：

``` python
state = {
    "original_query": "...",
    "normalized_query": "...",
    "sub_queries": [],
    "retrieved_evidence": [],
    "evidence_by_subquery": {},
    "tool_history": [],
    "search_round": 0,
    "max_search_rounds": 4,
    "token_budget_remaining": 12000,
    "deadline_ms": 30000,
    "stop_reason": None,
}
```

这是概念示例，不是某个框架的固定 State Schema。

### 2.3 节点职责与状态流转

| 节点 | 输入 | 主要职责 | 输出 |
| --- | --- | --- | --- |
| Understand | 原始 Query、对话上下文 | 补全指代、识别任务类型 | 规范化 Query |
| Plan | Query、预算、历史证据 | 决定检索策略、拆分子问题 | Tool / Subqueries |
| Retrieve | Query、Tool 参数 | 执行检索，不让模型伪造执行结果 | 候选证据 |
| Grade | Query、候选证据 | 判断相关性、覆盖、冲突 | 证据评价 |
| Continue / Stop | 证据评价、预算 | 决定改写、补查、换工具或结束 | 下一动作 |
| Synthesize | 证据、来源、问题 | 生成带依据的答案 | Final Answer |

工程上建议由程序执行权限校验、参数校验、超时、最大轮次、Token
预算、工具白名单和取消控制；模型负责决定调查方向和证据综合。不能把工具权限和停止边界全部交给模型。

### 2.4 停止条件必须明确

Agentic RAG 容易陷入"再搜一次也许更好"的循环。至少要有：

-   最大检索轮次或最大工具调用数。
-   总 Token / 费用预算。
-   总执行时间或 deadline。
-   已覆盖的子问题集合。
-   证据质量阈值或明确的拒答条件。
-   重复 Query、重复 Chunk 和无进展检测。
-   达到上限后的确定性收敛行为。

达到预算上限不等于可以把不完整证据包装成确定答案。系统应返回已有证据、说明缺口，或拒绝给出没有依据的结论。

## 3. Query Processing：让检索动作更有针对性

Query Processing
不只是"让模型把问题润色得更通顺"。不同策略解决的是不同问题。

![Query 策略选择图](/media/rag-study/diagram-11.svg)

| 策略 | 解决的问题 | 做法 | 需要注意 |
| --- | --- | --- | --- |
| Query Rewrite | 指代不明、口语化、表达不适合检索 | 改写为明确的检索问题 | 保留原始意图，避免模型擅自增加条件 |
| Query Expansion | 用户词汇与文档用词不同 | 加入同义词、缩写、别名、专业术语 | 扩展过多会引入噪声 |
| Query Decomposition | 一个问题包含多个子目标 | 拆成可独立检索的子问题 | 子问题之间可能存在依赖关系 |
| HyDE | Query 与语料表达差异较大 | 先生成假设性答案/文档，再用其向量辅助检索 | 假设文本只是检索线索，不是事实证据 |
| Query Routing | 不同数据源或工具有不同优势 | 选择知识库、SQL、BM25、Vector、文件搜索等 | 路由错误会导致后续链路无效 |
| Iterative Retrieval | 第一轮证据揭示新问题或缺失信息 | 根据已获得证据构造下一轮 Query | 必须防止重复搜索和无限循环 |

### 3.1 Query Rewrite

例子：

-   原问题："它为什么会掉线？"
-   已知对话上下文："我们正在讨论设备 A 的 PPP-RTK 改正数链路。"
-   改写："设备 A 的 PPP-RTK
    改正数链路出现中断，常见原因和排查步骤是什么？"

这里改写的作用是补齐上下文和检索对象，不是创造新的业务事实。

### 3.2 Query Expansion

假设用户查询"设备掉线"，知识库可能使用"链路中断""连接保持失败""通信会话异常"等词汇。Expansion
可以增加这些候选词，提高词法检索的覆盖。

但不能无条件扩展。扩展词越多，越可能把相邻但不相关的主题带入候选集。可以先基于领域词典、历史查询或模型建议生成少量候选，再通过检索评测确认收益。

### 3.3 Query Decomposition

复杂问题可能包含多个独立目标。例如：

"比较 A、B 两个版本的鉴权机制，说明 Token
过期处理差异，以及对长任务恢复的影响。"

可以拆成：

1.  A 版本的鉴权和 Token 刷新机制是什么？
2.  B 版本的鉴权和 Token 刷新机制是什么？
3.  两个版本的过期处理有什么差异？
4.  差异如何影响长任务恢复？

子问题可以并行检索，也可以按依赖关系迭代检索。不能把"拆成几个问题"本身当成已经完成了推理，最后仍需要整合证据、消除冲突和回答原问题。

### 3.4 HyDE 的边界

HyDE（Hypothetical Document Embeddings）会先根据 Query
生成一个假设性文档，再将假设文档编码为向量，辅助找到语义接近的真实文档。

它的目标是改善 Query
与语料之间的表示差异，不是让模型先编一段答案再把它当作事实。最终答案仍然必须回到真实检索证据。

## 4. 多轮检索：并行分解与迭代搜索

复杂问题可以采用两种不同组织方式。

![并行分解与迭代检索对比](/media/rag-study/diagram-12.svg)

### 4.1 并行分解

适合多个子问题相互独立的场景：

-   先将原问题拆成子问题。
-   并行调用检索工具。
-   对每个子问题分别收集证据。
-   去重、对齐来源和版本。
-   汇总为完整答案。

优点是子问题可并行执行，整体等待时间较短。缺点是不同子问题可能检索到重复证据，答案也可能各自正确但缺少整体逻辑。

### 4.2 迭代检索

适合下一步检索依赖上一轮发现的场景：

-   先检索第一轮证据。
-   从证据中发现新实体、关系或未知条件。
-   根据新信息构造下一轮 Query。
-   继续检索，直到证据充分或达到预算。
-   汇总全部证据。

优点是可以沿着证据链追踪未知信息；缺点是调用串行、延迟更高，并且早期错误可能影响后续搜索方向。

### 4.3 如何选择

| 判断条件 | 优先考虑 |
| --- | --- |
| 多个子问题互不依赖 | 并行分解 |
| 后续问题依赖上一轮结果 | 迭代检索 |
| 问题简单且单次召回充分 | 传统单轮 RAG |
| 问题复杂但证据范围明确 | 先分解，再并行召回 |
| 涉及实体关系链或跨文档推理 | 迭代检索，必要时结合 GraphRAG |

不要为了体现 Agent
能力，把所有查询都拆解和循环。复杂度应由任务需求触发，而不是由框架默认触发。

## 5. 检索工具选择：Agent 不应该只有一个向量搜索入口

Agentic RAG 可以把不同检索能力封装成工具：

| 工具 | 擅长的查询 | 局限 |
| --- | --- | --- |
| grep / ripgrep / 文件导航 | 已知函数名、变量、错误码、文件路径 | 不擅长自然语言同义表达 |
| BM25 / 倒排索引 | 高频词法查询、专有名词、术语 | 受分词和词汇不匹配影响 |
| Embedding / Vector | 自然语言语义相似、跨措辞查询 | 需要建库同步；近似检索有召回损失 |
| SQL / 结构化索引 | 字段过滤、排序、JOIN、聚合 | 不天然解决全文语义匹配 |
| Graph Search | 实体关系、多跳关联、依赖链 | 需要维护图结构和关系质量 |
| Web Search / 外部知识工具 | 当前公开信息、外部资料 | 受网络、来源质量和时效影响 |

这些工具不是按能力单调递增的等级，也不是互斥关系。一个检索 Agent
可以根据 Query 的类型和数据形态组合使用。

**设计原则**：让模型决定"查什么、下一步需要什么证据"，由程序保证"工具能否调用、参数是否合法、权限是否允许、执行是否在预算内"。

## 6. GraphRAG：用关系结构补足向量检索的局部视角

![GraphRAG 的索引与查询流程](/media/rag-study/diagram-13.svg)

### 6.1 知识图谱是什么

知识图谱使用节点、边和属性表达实体及其关系，常用三元组表示：

`(主体, 关系, 客体)`

例如：

-   `(设备 A, 部署于, 站点 B)`
-   `(站点 B, 使用, 电源 C)`
-   `(电源 C, 由, 厂商 D 提供)`

这里是概念示例，不是个人项目数据。

### 6.2 GraphRAG 的典型索引流程

Microsoft GraphRAG 的官方文档描述了一条较完整的实现路线：

1.  将原始语料切分成 Text Units。
2.  从文本中抽取实体、关系和关键声明。
3.  对图进行层次化社区聚类。
4.  自底向上生成社区摘要。
5.  查询时利用图结构和社区摘要构造上下文。

![Microsoft GraphRAG 的知识图谱可视化](/media/rag-study/source-12.jpg)

[打开原图](https://microsoft.github.io/graphrag/img/GraphRag-Figure1.jpg)

来源：[Microsoft GraphRAG
官方文档](https://microsoft.github.io/graphrag/)。图中展示的是实体网络与社区结构的可视化，不是通用
GraphRAG 必须使用的唯一图布局。

### 6.3 查询模式

Microsoft GraphRAG 文档列出了几种查询方式：

-   **Global Search**：利用社区摘要回答对整个语料的宏观问题。
-   **Local Search**：围绕特定实体扩展其邻居和关联概念。
-   **DRIFT Search**：在实体邻域检索的基础上，加入社区信息。
-   **Basic Search**：对于普通局部问题，仍然可以使用基础向量检索。

这说明 GraphRAG 并不是要完全替代普通向量
RAG。即使一个系统具备图索引，也可以根据问题选择基础检索。

### 6.4 GraphRAG 与 Agentic RAG 的区别

| 对比维度 | Agentic RAG | GraphRAG |
| --- | --- | --- |
| 核心定位 | 检索控制与决策方式 | 知识组织与检索结构 |
| 主要解决 | 是否检索、如何检索、是否继续检索 | 如何表达实体关系、社区和跨文档关联 |
| 关键组件 | Planner、Retriever Tools、Grader、State、Stop Policy | Entity/Relation Extraction、Graph、Community、Summaries |
| 典型问题 | 复杂任务、多跳搜索、需要动态补查 | 跨文档关系、实体关联、全局主题总结 |
| 主要成本 | 多轮调用、延迟、模型决策和状态管理 | 图构建、消歧、关系质量、更新和存储 |

二者可以组合：Agent 根据问题选择 Graph Search、Vector Search 或
SQL，再根据图查询结果继续探索。但 GraphRAG 本身不要求一定使用 Agent。

### 6.5 GraphRAG 的代价

-   实体抽取和关系抽取需要模型或规则，存在误抽取和漏抽取。
-   同名实体、别名、缩写需要消歧。
-   文档更新后，需要维护图结构和社区摘要的一致性。
-   错误关系可能把检索带向错误证据。
-   图查询和摘要生成带来额外存储、计算和运维成本。

因此，只有在实体关系、多跳关联或全局主题分析确实构成瓶颈时，才值得引入
GraphRAG。

## 7. Coding Agent 为什么不一定需要预建向量索引

![Coding Agent 的按需检索与验证循环](/media/rag-study/diagram-14.svg)

### 7.1 先区分"没有内置向量索引"和"没有检索"

Coding Agent 必须持续获取代码上下文。它可以使用：

-   文件路径和目录导航。
-   `glob` 一类文件模式匹配。
-   `grep` / `ripgrep` 一类文本搜索。
-   文件读取和局部上下文扩展。
-   AST / LSP 等代码结构工具。
-   必要时外接 BM25、Embedding 或企业知识库。

因此，Coding Agent
可以没有内置的向量索引，但这不等于它不检索，也不等于它不能接入 RAG。

### 7.2 官方 Claude Code 文档能确认什么

Claude Code 官方文档将 Agentic Loop 描述为三个相互交织的阶段：

1.  Gather Context：收集项目上下文。
2.  Take Action：编辑文件、执行命令或调用工具。
3.  Verify Results：运行测试、检查结果并根据反馈继续调整。

官方文档列出的工具能力包括文件操作、搜索、执行、Web
和代码智能；搜索能力包括按模式找文件、正则搜索内容和探索代码库。

![Claude Code 官方 Agentic Loop](/media/rag-study/source-13.svg)

[打开原图](https://mintcdn.com/claude-code/ikqp3_70mqIahteV/images/agentic-loop.svg?fit=max&auto=format&n=ikqp3_70mqIahteV&q=85&s=4a30fb7ce2815012a9f27c955e2c6bb0)

来源：[Claude Code Docs --- How Claude Code
works](https://code.claude.com/docs/en/how-claude-code-works)。

这份官方文档能够支持"Claude Code
使用工具驱动的上下文收集与验证循环"，但不能单独证明它在所有版本和任务中都完全不使用向量索引。

### 7.3 原始面试资料中的访谈观点要怎样使用

原始资料转述了 Claude Code 核心作者 Boris Cherny
的访谈观点：团队早期尝试过 Embedding 索引，后来更偏向 Agentic Search（如
glob、grep、文件读取），考虑因素包括搜索效果、代码频繁变化造成的索引同步负担，以及第三方索引存储的安全责任；代价可能是额外
Token 和延迟。

这部分是原始资料中的访谈转述，本批未取得并独立核验访谈原文、实验数据及当前产品实现。因此面试中应当说"资料转述的一个产品实践案例"，不能把它扩展为所有
Coding Agent 都应该放弃向量检索的行业结论。

### 7.4 什么时候考虑语义索引

| 场景 | 可优先尝试 |
| --- | --- |
| 已知函数名、错误码、变量名 | grep / 文件导航 |
| 大型仓库中高频词法查询 | BM25 / 代码搜索索引 |
| 自然语言描述但不知道代码术语 | Embedding / 语义检索 |
| 需要符号引用和调用关系 | AST / LSP |
| 跨文件理解、整体重构 | 文件读取 + 长上下文 + Agentic Loop |
| 多仓库、企业 Wiki、设计文档 | 混合检索或 RAG |

最终还是要比较检索质量、上下文成本、索引维护、权限和延迟，而不是因为某个产品采用了
grep 就认定向量检索没有价值。

## 8. Agentic RAG 的工程风险与边界

| 风险 | 可能表现 | 工程控制 |
| --- | --- | --- |
| 无效循环 | 不断改写 Query，重复召回相同内容 | 最大轮次、重复检测、无进展检测 |
| 错误规划 | 子问题拆分不完整或方向错误 | 保留原始 Query、覆盖检查、人工评测 |
| 工具选择错误 | 用语义检索处理精确字段，或反过来 | 明确工具能力描述、Query 路由评测 |
| 证据冲突 | 不同版本或不同来源结论不一致 | 来源、版本、时间元数据；显式冲突处理 |
| 上下文膨胀 | 每轮结果不断累积 | 去重、摘要、证据预算、按需回读 |
| 延迟和成本 | 多轮 LLM 与工具调用放大耗时 | 缓存、并行检索、预算与停止策略 |
| 权限与安全 | Agent 搜索到无权访问的资料 | 服务端 ACL、工具级权限、执行层校验 |

Agentic RAG 的设计目标不是让 Agent
尽可能多地自主行动，而是在任务确实需要时，允许它做有限、可追踪、可评测的检索决策。

## 9. 本章小结

-   Agentic RAG 的核心是模型参与检索决策，而不只是多轮调用。
-   Query Rewrite、Expansion、Decomposition、HyDE 和 Routing
    解决不同问题，不能混为一谈。
-   多轮检索必须有状态、预算、停止条件和失败处理。
-   GraphRAG 通过知识图谱和社区摘要支持关系检索与全局分析；它与 Agentic
    RAG 是不同维度。
-   Coding Agent 使用
    grep、文件导航和工具循环，不代表向量检索没有价值；应该按代码库和查询特征选型。

------------------------------------------------------------------------

## 参考资料

1.  LangChain / LangGraph，Build a custom RAG agent with
    LangGraph：<https://docs.langchain.com/oss/python/langgraph/agentic-rag>
2.  Milvus Docs，Agentic RAG with Milvus and
    LangGraph：<https://milvus.io/docs/agentic_rag_with_milvus_and_langgraph.md>
3.  Microsoft GraphRAG 官方文档：<https://microsoft.github.io/graphrag/>
4.  Claude Code Docs，How Claude Code
    works：<https://code.claude.com/docs/en/how-claude-code-works>
5.  原始面试资料 17.7.1--17.7.2、17.9.2.4、17.9.5.3：Agentic
    RAG、GraphRAG 与 Coding Agent 搜索。

------------------------------------------------------------------------

**关联知识节点**：K133\
**关联面试问答**：Q072、Q074、Q075、Q227--Q229

## 关联阅读与面试问答

- [第四章｜Long Context 与 RAG 的架构选择](#/doc/rag-long-context-selection)
- [第六章｜RAGAS 与 RAG 质量评测：从单项指标到实验闭环](#/doc/rag-evaluation-diagnostics)
- [RAG 过时了吗？如何选择检索架构？](#/doc/q-rag-retrieval-selection)
- [Coding Agent 获取代码上下文时，如何在按需搜索、结构化索引和向量检索之间取舍？](#/doc/q-coding-agent-context-selection)
- [什么是 Agentic RAG？它和传统 RAG 有什么区别？](#/doc/q-rag-agentic-vs-traditional)
- [RAG 如何进行查询改写，处理多轮对话和复杂检索需求？](#/doc/q-interview-113-2)
- [如果让你设计一个 Agentic RAG 系统，你会怎么设计它的运行时？](#/doc/q-rag-agentic-runtime-design)
