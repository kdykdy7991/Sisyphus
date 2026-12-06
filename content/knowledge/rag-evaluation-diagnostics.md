{"id":"rag-evaluation-diagnostics","title":"第六章｜RAGAS 与 RAG 质量评测：从单项指标到实验闭环","type":"knowledge","category":"RAG 与知识检索","date":"2026-12-02","summary":"RAGAS 与 RAG 质量评测：从单项指标到实验闭环","tags":["RAG","证据评测","召回指标"],"related":["rag-end-to-end","rag-chunking","rag-hybrid-rrf","rag-reranking","q-interview-082","agent-eval-dataset-judge","rag-agentic-and-graph","rag-self-reflective-retrieval","q-rag-evidence-integrity","q-rag-enterprise-pipeline","q-rag-lost-in-the-middle","q-rag-agentic-runtime-design"],"source":"RAG专题最终接入包_20261205.zip · 06_RAGAS与RAG质量评测.md","updatedAt":"2026-12-05T09:54:04.328Z"}

> 本章重点不是记住几个英文指标，而是建立一套判断 RAG
> 系统质量的思路：先把检索和生成拆开评估，再用可重复的数据集和实验定位问题。

## 1. 为什么 RAG 不能只看最终答案

![RAGAS 分阶段评测框架](/media/rag-study/diagram-15.svg)

一个 RAG 系统至少包含两个核心阶段：

1.  **Retrieval**：系统有没有找到正确、充分、相关的证据？
2.  **Generation**：模型有没有正确使用证据，回答了用户真正的问题？

最终答案错误，可能是检索阶段没有找到正确材料，也可能是生成阶段忽略了证据、错误归纳或补充了没有依据的内容。

只看最终答案会把不同根因混在一起，难以知道应该修改
Chunking、Embedding、Top-K、Reranker、Prompt 还是模型。

RAG 评测应同时观察：

-   检索质量：证据是否召回、排序是否合理、是否存在大量噪声。
-   生成质量：答案是否受证据支持、是否回答了问题、是否遗漏关键内容。
-   系统质量：延迟、成本、失败率、索引版本、权限正确性和可复现性。

## 2. RAGAS 是什么

RAGAS 是一个面向 LLM 应用的评测框架，提供 RAG、Agent / Tool
Use、自然语言比较、SQL 和通用 Rubric 等多类评测指标。

它不是一个固定的"RAG
总分算法"，也不是所有指标都必须同时运行。不同指标关注不同问题，有些指标需要
LLM Judge，有些需要
Embedding，有些依赖参考答案或参考上下文，也可以定义自定义指标。

![AWS 对 RAGAS 检索与生成指标的划分](/media/rag-study/source-14.png)

[打开原图](https://d2908q01vomqb2.cloudfront.net/f1f836cb4ea6efb2a0b1b99f41ad8b103eff4b59/2025/02/27/Image1-1.png)

来源：[AWS --- Evaluate RAG responses with Amazon Bedrock, LlamaIndex
and
RAGAS](https://aws.amazon.com/blogs/machine-learning/evaluate-rag-responses-with-amazon-bedrock-llamaindex-and-ragas/)。图示把
Faithfulness、Answer Relevancy 放在生成侧，把 Context Precision、Context
Recall 放在检索侧。

### 2.1 RAGAS 的定位

-   它提供指标实现和实验工具，不会自动替你定义业务上的"正确答案"。
-   它可以用 LLM Judge 评估某些主观或语义性指标，但 Judge 也可能误判。
-   它可以辅助合成测试集，但合成数据仍需人工检查和真实问题补充。
-   它可以用于 RAG 评测，也扩展到了 Agent / Tool Use 评测。
-   指标名称、实现 API
    和输入要求会随版本变化，不能把旧版代码直接当作当前版本写法。

RAGAS 当前文档列出的 RAG 相关指标包括 Context Precision、Context
Recall、Context Entities Recall、Noise Sensitivity、Response
Relevancy、Faithfulness，以及多模态相关指标；Agent / Tool Use 还包括
Topic Adherence、Tool Call Accuracy、Tool Call F1、Agent Goal Accuracy
等。[Ragas Available
Metrics](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/)。

## 3. 评测数据结构：每条样本应该包含什么

常见的一条评测样本可以包含：

``` json
{
  "user_input": "设备 A 的链路中断后应该检查哪些项目？",
  "retrieved_contexts": [
    "检查设备 A 的通信状态与链路质量。",
    "检查上游网络和电源状态。"
  ],
  "response": "建议先检查通信状态、链路质量、上游网络和电源。",
  "reference": "应检查通信状态、链路质量、上游网络和电源状态。",
  "reference_contexts": [
    "检查设备 A 的通信状态与链路质量。",
    "检查上游网络和电源状态。"
  ],
  "metadata": {
    "query_type": "single_hop",
    "domain": "operations",
    "dataset_version": "v1"
  }
}
```

这是概念示例，不是某个用户项目的真实样本。

字段含义：

| 字段 | 作用 | 是否所有指标都需要 |
| --- | --- | --- |
| `user_input` | 原始用户问题 | 多数场景需要 |
| `retrieved_contexts` | 实际召回的文本片段 | 评测检索和忠实度时通常需要 |
| `response` | 被评估系统生成的答案 | 生成侧指标需要 |
| `reference` | 人工或专家定义的参考答案 | Context Recall、答案正确性等指标常需要 |
| `reference_contexts` | 标注的正确证据片段 | 可用于直接评估召回和排序 |
| `metadata` | 查询类型、领域、难度、版本等 | 用于分层分析，不是每个指标的必填项 |

**重要区别**：没有人工参考答案，并不代表所有 RAGAS
指标都能无条件计算。要逐个看指标输入要求。

## 4. RAGAS 核心指标

![RAGAS 指标地图](/media/rag-study/diagram-16.svg)

### 4.1 Context Precision：检索结果排得好不好

**定义**：衡量检索结果中，相关 Chunk 是否排在不相关 Chunk 前面。

它更关注排序质量，而不是只问"有没有召回"。

示意公式：

\[ ContextPrecision@K =
`\frac{\sum_{k=1}^{K} Precision@k \cdot v_k}`{=tex}
{`\text{Top-K 中相关项总数}`{=tex}} \]

其中 (v_k) 表示第 k 个结果是否相关。

-   相关证据在第一位，通常比埋在最后更有价值。
-   不相关 Chunk 排在前面，会拉低 Precision。
-   如果有参考答案，可以用它辅助判断每个 Chunk 是否相关。
-   当前 RAGAS 文档也提供不使用参考答案的版本：用 LLM 比较检索 Chunk
    与已生成的 Response；这并不意味着完全不需要任何其他输入。

**直观理解**：召回了十段，其中两段真正能回答问题，但它们排在第九和第十位，说明检索排序质量不好。

### 4.2 Context Recall：回答所需证据有没有找全

**定义**：衡量参考答案中需要的事实，有多少能够从检索上下文中找到支持。

常见计算思路是把参考答案拆成多个 Claim，再判断每个 Claim
是否能从召回上下文推导：

\[ ContextRecall =
`\frac{\text{参考答案中受召回上下文支持的 Claim 数}}`{=tex}
{`\text{参考答案总 Claim 数}`{=tex}} \]

它更关注是否遗漏关键证据。

**关键点**：LLM-based Context Recall 需要 `reference`
作为比较基准，或者提供
`reference_contexts`。没有参考基准，无法判断"本来应该召回但实际没有召回"的内容。

### 4.3 Faithfulness：答案是否有证据支持

**定义**：衡量生成答案中的事实性陈述，是否能由检索上下文支持。

\[ Faithfulness =
`\frac{\text{答案中受检索上下文支持的 Claim 数}}`{=tex}
{`\text{答案中的 Claim 总数}`{=tex}} \]

例如：

-   检索上下文："设备 A 的检查步骤包括通信状态和电源状态。"
-   答案："应检查通信状态、电源状态，并更换通信模块。"

"更换通信模块"如果没有上下文支持，就可能降低 Faithfulness。

**特别容易混淆的一点**：Faithfulness
高，不代表答案一定符合真实世界。它只说明答案与提供的上下文一致。如果知识库本身写错了，模型忠实复述错误资料，Faithfulness
仍可能很高。

### 4.4 Answer / Response Relevancy：答案有没有回答问题

RAGAS 的 Answer Relevancy 会根据 Response
生成若干反向问题，再计算这些问题与原始用户问题的 Embedding
相似度并聚合。

它主要评估答案是否切题、是否遗漏重点或包含过多无关内容。

**它不评估事实是否正确。**

例如，用户问"RAGAS 的 Context Recall 需要什么输入"，模型回答一段很流畅的
RAGAS
介绍，但没有说明参考答案或参考上下文的要求。答案可能主题相关，但并没有充分回答问题。

### 4.5 Context Entities Recall：重要实体是否被召回

它衡量参考答案中的关键实体，有多少出现在检索上下文中。

\[ ContextEntityRecall =
`\frac{|Entities(reference)\cap Entities(context)|}`{=tex}
{\|Entities(reference)\|} \]

适合实体、设备型号、地点、人物、产品名称、时间和编号等事实密集的任务。

如果问题涉及多个实体关系，仅看整体文本相似度可能不够；实体覆盖率可以提供另一种诊断视角。

### 4.6 Noise Sensitivity：系统是否被无关内容误导

Noise Sensitivity
衡量系统在利用相关或无关检索文档时，产生错误回答的情况。该指标通常需要问题、参考答案、生成答案和检索上下文。

-   数值越低，通常表示对噪声越不敏感。
-   如果检索结果里混入无关内容，而模型把它错误地写进答案，就会暴露噪声问题。
-   它与 Context Precision 不同：Precision 看检索排序；Noise Sensitivity
    更关注噪声对最终答案的影响。

### 4.7 Answer Correctness / Factual Correctness：答案与参考事实是否一致

这类指标用于将生成答案与参考答案比较，关注事实性和语义匹配。

它与 Answer Relevancy 不同：

-   Relevancy：有没有回答这个问题？
-   Correctness：回答得对不对？

在当前 RAGAS 文档中，Factual Correctness 属于 Natural Language
Comparison 类指标；历史版本和迁移文档中也出现过 AnswerCorrectness
等名称。具体类名和 API 应按所用版本确认。

## 5. 核心指标如何组合使用

不要一开始就把所有指标都跑一遍。可以按评测目标选择一组最小指标。

| 评测目标 | 可优先选择 | 主要回答的问题 |
| --- | --- | --- |
| 检索排序质量 | Context Precision | 相关内容有没有排在前面？ |
| 检索覆盖率 | Context Recall | 参考答案需要的事实是否被召回？ |
| 答案是否受证据支持 | Faithfulness | 答案中的 Claim 是否有依据？ |
| 是否切题 | Answer Relevancy | 是否回答用户真正的问题？ |
| 实体事实检索 | Context Entities Recall | 关键实体有没有被召回？ |
| 噪声鲁棒性 | Noise Sensitivity | 无关证据是否误导了答案？ |
| 最终事实正确性 | Factual Correctness / 人工 Rubric | 答案是否符合参考事实？ |

### 5.1 一个常见的诊断组合

| 结果组合 | 可能原因 | 下一步检查 |
| --- | --- | --- |
| Context Recall 低 | 证据没有被召回 | Chunking、Query、Embedding、Top-K、过滤条件 |
| Context Precision 低 | 候选噪声多或排序差 | BM25/Vector 权重、RRF、Reranker、Metadata Filter |
| Faithfulness 低 | 模型编造或错误使用上下文 | Prompt、证据组装、模型、引用约束 |
| Answer Relevancy 低 | 答案偏题、不完整或冗余 | Query 理解、回答结构、生成 Prompt |
| Noise Sensitivity 高 | 模型容易被无关上下文影响 | 过滤、去重、重排、上下文组装 |
| 指标都不错但事实错误 | 参考资料本身可能有误，或 Judge 漏判 | 人工核验、来源可信度、参考答案质量 |

![RAG 评测指标诊断路径](/media/rag-study/diagram-17.svg)

这些对应关系是排查线索，不是严格的一一映射。最终应回到失败样本和实际检索轨迹判断。

## 6. 如何构建高质量评测集

评测集的质量直接影响结论。不能只从文档里自动生成大量问题，然后把生成结果当成标准答案。

### 6.1 查询类型覆盖

RAGAS 的测试集生成文档区分了：

-   Single-Hop Query：通常只需要从一个文档或来源中检索信息。
-   Multi-Hop Query：需要从两个或多个来源检索，并连接不同事实。
-   Specific Query：明确、事实性较强的问题。
-   Abstract Query：需要更宽泛的解释、归纳或综合。

![RAGAS 测试集构建与实验闭环](/media/rag-study/diagram-18.svg)

建议至少覆盖：

1.  明确事实查询。
2.  口语化和同义表达。
3.  单文档和跨文档查询。
4.  多跳与多条件问题。
5.  无答案或证据不足问题。
6.  冲突版本、时效性和权限过滤。
7.  长尾术语、缩写和实体密集问题。

### 6.2 合成数据与真实数据如何组合

-   **真实问题**：反映真实用户分布，优先保留并脱敏。
-   **专家问题**：补充高价值、边界条件和复杂问题。
-   **合成问题**：用于补齐多跳、抽象查询和长尾覆盖。
-   **人工审核**：核查问题是否可回答、参考答案是否正确、证据是否真实存在。

RAGAS 的 Testset Generation 可以通过文档切分、知识图谱构建和 Query
Synthesizer
生成不同类型的查询。它是数据构造工具，不意味着合成样本天然正确。[Ragas
Testset Generation for
RAG](https://docs.ragas.io/en/latest/concepts/test_data_generation/rag/)。

### 6.3 评测集应当与调参过程隔离

建议区分：

-   开发集：用于反复调试 Prompt、Chunking 和检索参数。
-   验证集：用于选择方案、对比实验。
-   留出测试集：用于最终报告，不应被反复用于调参。
-   回归集：用于每次代码或索引变更后的稳定性检查。

如果同一批问题既用于调参又用于最终报告，结果会偏乐观。

## 7. 评测实验应该怎样设计

RAGAS
当前文档将实验拆成测试数据集、被测应用和评测指标，并建议系统地记录实验结果。

一个可重复的实验流程：

1.  固定测试集和数据版本。
2.  固定被测 RAG 应用的模型、Embedding、索引和 Prompt。
3.  对每条 Query 运行系统，采集实际召回上下文和生成答案。
4.  计算选定的指标。
5.  按 Query 类型、领域、难度和失败类型分组。
6.  检查典型失败样本和 LLM Judge 的理由。
7.  提出一个明确假设，例如"调整 Top-K 能改善 Recall，但可能增加噪声"。
8.  一次修改一个主要变量，再运行同一测试集。
9.  对比质量、延迟、Token、成本和失败样本变化。

![AWS RAGAS 评测参考架构](/media/rag-study/source-15.png)

[打开原图](https://d2908q01vomqb2.cloudfront.net/f1f836cb4ea6efb2a0b1b99f41ad8b103eff4b59/2025/02/27/Image2-1.png)

来源：[AWS --- Evaluate RAG responses with Amazon Bedrock, LlamaIndex
and
RAGAS](https://aws.amazon.com/blogs/machine-learning/evaluate-rag-responses-with-amazon-bedrock-llamaindex-and-ragas/)。这是
AWS 示例架构，图中的 Bedrock、LlamaIndex 和具体模型不是 RAGAS
必须依赖的组件。

AWS 同一篇文章还展示了逐条评测结果的 Score 与 Feedback
表格。它能帮助理解：评测输出不应只有一个总分，还应保留每条样本的评分理由，便于回查失败案例。

![AWS 官方 RAGAS 评测结果表](/media/rag-study/source-16.png)

[打开原图](https://d2908q01vomqb2.cloudfront.net/f1f836cb4ea6efb2a0b1b99f41ad8b103eff4b59/2025/02/27/Image6-1.png)

来源：[AWS --- Evaluate RAG responses with Amazon Bedrock, LlamaIndex
and
RAGAS](https://aws.amazon.com/blogs/machine-learning/evaluate-rag-responses-with-amazon-bedrock-llamaindex-and-ragas/)。

### 7.1 每次实验要记录什么

| 类别 | 记录项 |
| --- | --- |
| 数据 | 数据集版本、样本数量、查询类型分布、参考答案版本 |
| 模型 | Generator 模型、版本、温度等推理配置 |
| 检索 | Embedding 模型、索引版本、Top-K、过滤条件、RRF/Reranker 配置 |
| Prompt | 系统提示词、检索提示词、回答格式 |
| 评测 | RAGAS 版本、指标、Judge 模型、Judge Prompt |
| 结果 | 各指标均值、分位数、失败样本、人工抽检结果 |
| 成本 | 检索延迟、生成延迟、Judge 调用数、Token 和费用 |

### 7.2 版本差异：不要把 RAGAS 旧代码直接复制到新项目

RAGAS v0.4 的迁移文档强调了从 Metric-Centric 到 Experiment-Centric
的变化：

-   旧式流程更偏向 `evaluate()` 一次性返回指标结果。
-   v0.4 文档推荐使用 `@experiment()`
    组织实验，记录结构化结果并支持多轮对照。
-   新版提供 Collections-Based Metrics API。
-   旧版指标 API 进入弃用迁移路径。

因此，写代码前先确定实际安装版本，再按照对应版本文档选择
API。不要在同一份示例中混用 v0.3 与 v0.4 的类名和调用方式。

参考：[Ragas v0.3 → v0.4
Migration](https://docs.ragas.io/en/stable/howtos/migrations/migrate_from_v03_to_v04/)。

## 8. LLM Judge 的可靠性与局限

RAGAS 中有些指标依赖 LLM
作为评估器。它能降低人工逐条评分的成本，但不是绝对真值。

常见问题：

-   **Judge 偏差**：评估模型可能偏好某种表达风格或答案长度。
-   **Prompt 敏感**：评估提示词变化可能改变评分结果。
-   **领域知识不足**：通用 Judge 不一定理解专业术语和隐含约束。
-   **证据误判**：模型可能把"语义接近"误认为"证据支持"。
-   **自我偏好**：生成模型与 Judge 模型相同或相近时，可能存在风格偏好。
-   **评分不稳定**：相同样本多次评测可能出现波动。

### 8.1 提升评测可信度

1.  用人工标注样本抽查 Judge 的 Precision、Recall 或一致性。
2.  对关键业务使用明确 Rubric，给出可操作的评分标准。
3.  对高风险结论保留人工复核。
4.  记录 Judge 模型和 Prompt 版本。
5.  对边界样本、多语言和专业术语单独评测。
6.  不要只报告一个平均分，同时展示分布和典型失败案例。

## 9. RAGAS 与 Agentic RAG 评测如何衔接

普通 RAG 主要关心召回和生成；Agentic RAG 还需要评估决策过程：

-   是否在不需要检索时避免了不必要检索？
-   是否选择了合适的工具？
-   Query Decomposition 是否覆盖原始问题？
-   是否根据中间证据正确决定继续检索？
-   是否发生重复工具调用或无效循环？
-   是否在证据充分时停止？
-   最终是否完成用户目标？

RAGAS 当前指标目录也包括 Agent / Tool Use 指标，例如 Tool Call
Accuracy、Tool Call F1 和 Agent Goal
Accuracy。但这些指标不能自动替代业务专用的轨迹评测，还需要结合任务完成判定、工具执行结果、预算和异常处理。

## 10. 本章小结

-   RAGAS 是评测工具与指标集合，不是单一分数。
-   Context Precision 关注相关证据排序；Context Recall
    关注参考答案所需证据是否被召回。
-   Faithfulness 衡量答案是否受检索上下文支持，不代表来源本身真实。
-   Answer Relevancy 衡量是否切题，不等于事实正确性。
-   测试集要结合真实问题、专家标注和经过审核的合成数据。
-   评测要固定配置、记录版本、分阶段诊断，并通过单变量实验形成优化闭环。
-   LLM Judge 能降低成本，但必须校准和人工抽检。

------------------------------------------------------------------------

## 参考资料

1.  Ragas，List of available
    metrics：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/>
2.  Ragas，Context
    Precision：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/context_precision/>
3.  Ragas，Context
    Recall：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/context_recall/>
4.  Ragas，Faithfulness：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/faithfulness/>
5.  Ragas，Response
    Relevancy：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/answer_relevance/>
6.  Ragas，Context Entities
    Recall：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/context_entities_recall/>
7.  Ragas，Noise
    Sensitivity：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/noise_sensitivity/>
8.  Ragas，Testset Generation for
    RAG：<https://docs.ragas.io/en/latest/concepts/test_data_generation/rag/>
9.  Ragas，Experiments：<https://docs.ragas.io/en/latest/concepts/experimentation/>
10. Ragas，v0.3 to v0.4
    Migration：<https://docs.ragas.io/en/stable/howtos/migrations/migrate_from_v03_to_v04/>
11. AWS，Evaluate RAG responses with Amazon Bedrock, LlamaIndex and
    RAGAS：<https://aws.amazon.com/blogs/machine-learning/evaluate-rag-responses-with-amazon-bedrock-llamaindex-and-ragas/>

------------------------------------------------------------------------

**关联知识节点**：K121\
**关联面试问答**：Q072、Q169


## 补充阅读 · 原有工程笔记

### 先定义“找到证据”到底是什么意思

一个问题可能需要一条定义，也可能需要同时找到表头、一行配置和另一个章节的例外规则。只标「相关文章」会把后者误判为已解决。独立记录问题、提问时可用的文档版本、适用对象、必需证据组、可替代证据、预期结论和不可回答条件。先声明评价是在文档级、片段级还是证据组级，同一组实验固定粒度。

例如教学场景中，用户问某型号在新固件版本能否启用快速恢复。文档 A 的操作说明、文档 B 的版本限制两条都需要。文档 C 复述了 A 的步骤，可以作为 A 的替代证据；它不能替代 B。另加一个旧型号问题，用来检测模型是否照搬同名功能。原文引用标到页和标题，处理策略改变后仍能回到同一证据。

### 召回、排序和组装是三次不同的验收

| 度量 | 分母或口径 | 能回答的问题 |
| --- | --- | --- |
| Precision@K | 排名前 K 的相关结果数除以 K，截断不足时须说明口径 | 有多少候选在占用上下文但不提供证据 |
| Recall@K | 命中的标注相关项除以全部标注相关项 | 标注证据漏了多少 |
| Hit@K | 至少命中一项的查询比例 | 关键词或定位问题能否找到起点 |
| MRR | 每个查询首个相关项排名的倒数，未命中记 0，再取均值 | 第一条有效候选是否够靠前 |
| nDCG@K | 位置折损后的分级相关性除以理想排序的相同度量 | 高等级证据是否排在前面 |
| 必需证据组覆盖 | 同时覆盖所有必需证据组的查询比例 | 最终上下文是否足以回答 |

例子：四条标注证据 A、B、C、D，前五名是 X、A、Y、B、Z，则 Precision@5 为 2/5、Recall@5 为 2/4、单查询倒数排名为 1/2，Hit@5 为 1。若问题还必须找到 C，证据组的完整覆盖仍为 0。知识库里重复段落多时，先按规范化来源去重，并记录如何处理平局和同一父文档下的重叠片段。

召回 Top-K、精排 Top-K 和入上下文片段数应分别记录。前两层做得更好，最终上下文也可能因重叠、预算裁剪或过滤策略丢掉必需段。按同一查询依次记录三个阶段的证据标识，才能知道应该调哪一层。

### 对生成答案逐项验收

先将答案拆成可验证断言，逐项判断引用是否存在、版本是否适用、证据是否支持。拒答要区分合理告知证据不足与有充分材料却未能回答。生成忠于过期材料仍会出错，因此还要用当前有效的业务来源核对正确性。文本相似度只适合辅助筛选，不能识别所有否定条件、单位错配和版本错误。

| 结果 | 如何归因 |
| --- | --- |
| 召回不到有效片段 | 检查索引版本、分块、权限过滤、查询转写和 Embedding |
| 候选有证据，入上下文没有 | 检查重排、去重、跨片段补足和 Token 预算 |
| 正确证据已经可见，仍答错 | 固定上下文重跑，检查模型是否漏约束、错引、算错单位 |
| 检索结果正确，但来源过时 | 复核更新和删除传播、缓存键以及版本筛选 |
| 任务无证据时编出结论 | 评估拒答及不确定性表达，并对照无检索与人工证据版本 |

### 一次可复算的对照怎么设计

保持文档快照、查询、相关标注、模型、提示词、权限和入模预算一致，比较关键词、稠密召回、融合、融合加精排。解析改动另开对照，不与检索改动一起归因。至少保留文件名、细粒度术语、业务编号、同义表达、跨片段和无证据这些切片。样本选择和标注分歧也要报告，避免只选优化过的题。

验证例：融合版增加了召回覆盖，但上下文重复加重且答案支持率下降。先看必需组是否被裁掉，再对照有无去重或父段补充；不必继续盲目放大 K。上线门禁把权限与错误版本单列，并保留延迟、读入 Token 和无答案率。已入库后更新文档时，用版本不一致和已删除文档用例做回归。

### 来源与边界

本地技术知识库 K121、K127–K135、K250、K302–K304；原问答 Q069、Q072、Q169、Q180–Q185。示例为教学构造，指标按本文口径计算；具体评测框架的同名指标可能使用其他算法，接入时应核对所在版本。

## 关联阅读与面试问答

- [第三章｜传统 RAG 工程实现](#/doc/rag-end-to-end)
- [如何设计 RAG 评测体系，并定位检索与生成阶段的问题？](#/doc/q-interview-082)
- [第五章｜Agentic RAG 与 GraphRAG：让检索具备动态决策能力](#/doc/rag-agentic-and-graph)
- [第七章｜Self-RAG 与自反思检索](#/doc/rag-self-reflective-retrieval)
- [如何保证 RAG 答案有证据支撑，并防止检索内容误导模型？](#/doc/q-rag-evidence-integrity)
- [设计一个企业级 RAG 系统，你会怎么拆分整体流程？](#/doc/q-rag-enterprise-pipeline)
- [什么是 Lost in the Middle？对 RAG 和长上下文设计有什么启发？](#/doc/q-rag-lost-in-the-middle)
- [如果让你设计一个 Agentic RAG 系统，你会怎么设计它的运行时？](#/doc/q-rag-agentic-runtime-design)
