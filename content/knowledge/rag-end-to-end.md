{"id":"rag-end-to-end","title":"第三章｜传统 RAG 工程实现","type":"knowledge","category":"RAG 与知识检索","date":"2026-12-02","summary":"传统 RAG 工程实现","tags":["RAG","解析","检索评估"],"related":["rag-chunking","rag-hybrid-rrf","rag-reranking","q-interview-082","rag-retrieval-methods","rag-long-context-selection","q-rag-evidence-integrity","q-rag-retrieval-selection","q-rag-enterprise-pipeline","q-interview-113-2","q-rag-agentic-runtime-design","rag-document-ingest-lifecycle","q-rag-chunk-strategy","q-rag-rerank","q-rag-document-layout-ingest","q-rag-evidence-assembly"],"source":"RAG专题最终接入包_20261205.zip · 03_传统RAG工程实现.md","updatedAt":"2026-12-05T09:54:04.328Z"}

> 本章目标：把 RAG 从"向量检索 +
> Prompt"拆成可以设计、实现、观测和评测的工程流水线。重点是数据进入系统后发生什么，以及一次查询如何从用户问题走到有依据的答案。

## 1. 先建立整体架构：离线索引与在线查询

一个可维护的 RAG 系统至少包含两条链路：

-   **离线数据准备链路**：采集数据、解析、清洗、切分、元数据补充、Embedding、索引构建和版本发布。
-   **在线查询链路**：问题理解、权限过滤、关键词/向量召回、结果融合、重排、上下文组装、生成与引用。

两条链路的触发条件不同。离线链路通常由数据新增、更新、删除或索引版本变更触发；在线链路由每次用户请求触发。不要把它们都写成一次用户请求里实时执行的步骤。

![RAG 离线索引与在线检索双链路](/media/rag-study/diagram-03.svg)

### 1.1 离线链路

1.  **数据接入**：明确数据源、采集范围、访问凭据、更新频率和授权边界。
2.  **解析**：从
    PDF、Word、HTML、Markdown、代码仓库或数据库中提取内容。扫描件需要
    OCR；表格、标题层级、代码块、页码和超链接不能一律当成普通文本丢掉。
3.  **清洗与标准化**：去除导航栏、重复页眉页脚、无意义空白和模板噪声；保留对答案有价值的标题、表格结构、版本、时间和来源。
4.  **切分**：将文档变成适合召回的检索单元，并保留其父文档、章节路径、页码等关系。
5.  **元数据补充**：为每个 Chunk 建立稳定
    ID，并附上来源、文档版本、权限标签、更新时间等字段。
6.  **向量化与索引**：生成
    Embedding，写入向量索引；如需要精确术语召回，同时建立 BM25
    等词法索引。
7.  **发布与验证**：检查解析失败率、索引条数、向量维度、元数据完整性、权限过滤和抽样检索结果，再将新索引版本发布给线上服务。

微软的 RAG
数据流水线资料也将数据源选择、解析、清洗/增强、去重、过滤、切分、Embedding
和索引列为核心步骤。这里的重点是：检索质量首先受数据质量约束，模型无法召回解析阶段就丢失的内容。[Microsoft
Learn：Build an unstructured data pipeline for
RAG](https://learn.microsoft.com/en-us/azure/databricks/agents/tutorials/ai-cookbook/quality-data-pipeline-rag)。

### 1.2 在线链路

1.  **查询理解**：识别用户要找定义、事实、代码位置、时间范围，还是需要跨文档综合。
2.  **查询处理**：必要时做改写、拆分子问题、实体抽取；不要对每个简单问题都无条件调用
    LLM 改写。
3.  **权限与范围过滤**：先根据用户身份、租户、项目、文档状态、时间等元数据限制可搜索范围。权限过滤必须在检索阶段生效，不能只在生成后要求模型"不要泄露"。
4.  **多路召回**：按查询类型执行 BM25、Dense Retrieval 或 Hybrid
    Search。
5.  **融合与重排**：把不同召回通道的候选合并，必要时使用 Reranker 做
    query-aware 的精排。
6.  **上下文组装**：去重、合并相邻
    Chunk、补充父级上下文、按相关性和覆盖度排序，并控制 Token 预算。
7.  **生成与证据约束**：明确要求模型区分证据与推断；证据不足时说明不知道或请求补充，而不是编造。
8.  **输出与观测**：返回答案、来源引用、检索命中信息，并记录检索耗时、候选集、过滤原因、模型耗时和失败类型。

## 2. 文档解析：检索质量的第一道门

RAG
的索引对象不是"原始文件"，而是解析后形成的可检索内容。解析阶段的错误会沿链路传播：

-   PDF 双栏阅读顺序错乱，可能把两个段落拼成一句。
-   扫描 PDF 没有 OCR，图片里的文字根本没有进入索引。
-   表格只抽出单元格文本，却丢失列名和行关系，数字便失去含义。
-   代码文档丢失文件路径、函数名或代码块边界，后续很难精确定位。
-   页眉页脚、目录、版权声明重复出现，会在召回结果中形成噪声。

### 2.1 解析时要保留什么

建议把解析结果保存为有结构的 Document，而不是一个无来源的大字符串：

``` json
{
  "document_id": "doc-001",
  "source_uri": "knowledge/operations/manual.pdf",
  "title": "接收机运维手册",
  "version": "v3.2",
  "updated_at": "2026-11-30T10:00:00Z",
  "sections": [
    {
      "section_path": ["故障处理", "链路异常", "检查步骤"],
      "page": 18,
      "content": "先检查..."
    }
  ]
}
```

这是结构示意，不是用户项目现有数据表结构。真实字段应按数据源和权限模型设计。

### 2.2 表格、图片和代码的处理

-   **表格**：保留标题、列名、行标识和单元格关系；必要时将表格转为
    Markdown 或结构化 JSON。
-   **图片/流程图**：如果答案依赖图中信息，使用 OCR
    或视觉解析，并保留图号、页码和图注。
-   **代码**：按文件、类、函数或语法结构切分，附上仓库路径、语言、符号名和版本。
-   **扫描件**：记录 OCR 置信度，低置信度内容不要伪装成可靠证据。
-   **多版本文件**：保存版本和生效时间，避免新旧制度同时被召回后混用。

## 3. Chunking：如何确定检索单元

Chunking
不是简单地把文档平均切成若干段。它决定了系统检索的最小证据单元，也影响召回率、上下文完整性、索引规模和生成成本。

![Chunking 策略对比](/media/rag-study/diagram-04.svg)

### 3.1 固定长度切分

按 token 数或字符数切分，例如每 500 tokens 一个 Chunk。

**优点**：实现简单、长度可控、吞吐稳定。

**问题**：可能把定义和解释、问题和答案、表格标题和表格主体切开。即使设置
overlap，也只能缓解边界问题，不能保证语义完整。

### 3.2 递归 / 结构感知切分

优先沿文档已有结构切分，例如：

`文档 → 标题 → 段落 → 句子 → 固定长度兜底`

它更适合技术文档、知识库、手册和
Markdown。标题层级、章节路径应作为元数据保留。

**优点**：更容易保留语义单元和文档结构。

**问题**：章节长度不均；超长段落仍需要继续拆分；不同格式的结构解析质量会影响效果。

### 3.3 语义切分

先计算相邻句子或段落的语义关系，在主题明显变化的位置建立边界。

**优点**：有机会形成语义更完整的检索单元。

**问题**：需要额外模型或计算；边界判断有不确定性；构建成本、调参复杂度和索引更新成本更高。不能假设语义切分一定优于结构切分。

### 3.4 Parent-Child / Small-to-Big

一种常见设计是：

-   用较小的 Child Chunk 做精确召回。
-   Child 命中后，回溯到较大的 Parent Section 或相邻上下文。
-   将更完整的证据交给生成模型。

这样能兼顾"检索粒度"和"阅读上下文"。但要避免 Parent
过大，导致上下文重新膨胀；也要保留 Child 到 Parent 的稳定映射。

### 3.5 Chunk Size 与 Overlap 怎么选

没有通用的最佳 token 数。要结合：

-   数据类型：FAQ、技术手册、代码、合同、论文的结构不同。
-   问题类型：精确事实、跨段落推理、跨章节总结所需证据范围不同。
-   Embedding 模型：最大输入长度和训练分布不同。
-   检索评测：相关证据是否进入 Top-K。
-   生成评测：答案是否因上下文不完整而出错。
-   成本：Chunk 越小，索引条目可能越多；Chunk
    越大，单次命中携带的噪声可能越多。

Overlap
用于降低边界处证据被拆开的风险，但会增加重复文本、索引量和召回冗余。不要把
overlap 当作修复糟糕切分的万能办法。

**版本示例，而非行业标准**：OpenAI 当前 Retrieval 文档中的托管 Vector
Store 默认配置为
`max_chunk_size_tokens=800`、`chunk_overlap_tokens=400`，同时允许自定义切分策略。这个值说明某个产品提供的默认值，不代表所有业务都应该照搬。[OpenAI
Retrieval
Guide](https://developers.openai.com/api/docs/guides/retrieval#chunking)。

### 3.6 实际调参方式

建议先固定 Embedding 模型、语料版本和查询集，再做小规模对照：

| 方案 | 切分方式 | 观察重点 |
| --- | --- | --- |
| A | 结构切分，不重叠 | 基线 |
| B | 结构切分 + 小幅 overlap | 边界召回是否改善 |
| C | 小 Chunk 召回 + Parent 扩展 | 证据完整性是否改善 |
| D | 语义切分 | 额外成本是否带来稳定收益 |

不要只看"检索返回了多少段"。至少同时看 Recall@K、MRR 或
nDCG，以及最终答案的正确性/忠实度。

## 4. Metadata：让检索知道"这段内容属于哪里"

Metadata 不是装饰字段，它影响过滤、排序、引用和权限。

常见字段：

| 字段 | 作用 |
| --- | --- |
| document_id / chunk_id | 稳定标识与去重 |
| title / section_path | 标题和章节上下文 |
| source_uri / page | 来源追溯与引用 |
| document_version | 避免新旧版本混用 |
| updated_at / effective_at | 时效过滤 |
| tenant_id / project_id | 租户与项目隔离 |
| acl / visibility | 权限控制 |
| parent_id / sequence | Parent-Child 和相邻块扩展 |

**重要边界**：ACL 不能只依赖模型遵守
Prompt。应由可信服务端根据已认证身份生成过滤条件，并在召回前或召回过程中执行；检索结果和缓存也要考虑权限隔离。OpenAI
Retrieval 文档展示了对 vector store file attributes
进行过滤的机制，但具体权限模型仍需由应用系统设计。[OpenAI Retrieval
Guide](https://developers.openai.com/api/docs/guides/retrieval)。

## 5. Embedding 与索引

Embedding
模型把文本映射为向量。向量检索根据向量距离或相似度找到候选文本。

### 5.1 文档向量与 Query 向量

离线阶段：

`Chunk → Embedding Model → Vector → Index`

在线阶段：

`Query → 同一检索空间的 Query Embedding → Similarity Search`

需要关注：

-   文档与 Query 侧的模型、预处理和向量空间是否匹配。
-   向量维度、归一化方式和相似度度量是否一致。
-   更换 Embedding
    模型后，旧向量通常不能直接与新模型向量混用，应规划重建索引或版本切换。
-   多语言、领域术语、代码和短查询的效果可能不同，应使用自己的查询集评测。

### 5.2 向量索引不是 Embedding 本身

Embedding
负责把文本编码成向量；向量索引负责在大量向量中高效查找近邻。索引结构会在查询速度、召回精度、内存和构建成本之间取舍。

大规模向量检索常使用近似最近邻（ANN）索引。近似检索通常以少量召回损失换取速度和资源效率，因此需要同时检查检索质量和延迟，而不能只看
QPS。

## 6. Retrieval：从 Query 到候选证据

### 6.1 Query Processing

可能包含：

-   Query Rewrite：把口语化问题改写成更适合检索的表达。
-   Query Expansion：补充同义词、缩写或领域术语。
-   Query Decomposition：把复杂问题拆成多个可独立检索的子问题。
-   Metadata Filter：根据时间、产品、项目、权限等条件缩小范围。

不是每个查询都需要以上全部步骤。简单明确的查询直接检索通常更快；复杂问题才值得承担额外模型调用。

### 6.2 多路召回

-   **BM25**：擅长精确术语、编号、错误码、函数名和专有名词。
-   **Dense Retrieval**：擅长同义表达、语义相似和跨措辞检索。
-   **Hybrid Search**：并行运行词法与向量检索，合并候选。

当用户查询中有
`ERR_CONNECTION_RESET`、设备型号、工单号或函数名时，词法检索往往非常重要；当用户描述的是"设备经常掉线"而资料写的是"链路保持失败"时，语义检索更可能发挥作用。

### 6.3 RRF：合并不同检索通道

BM25
分数和向量相似度的数值范围、分布和含义不同，不能简单地把两个原始分数相加。

RRF（Reciprocal Rank Fusion）通过结果在各列表中的名次进行融合：

\[ RRF(d)=`\sum`{=tex}\_{r`\in `{=tex}R}`\frac{1}{k_0+rank_r(d)}`{=tex}
\]

其中 `rank_r(d)` 是文档 d 在某个检索列表中的排名，`k0` 是平滑常数。

RRF 的优点是无需直接校准不同检索器的原始分数，适合合并 BM25 和 Dense
的候选列表；局限是它主要利用名次，不理解候选文本与 Query
的深层语义关系。[Microsoft Learn：Reranking and
RRF](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval)。

## 7. Reranker：为什么召回之后还要重排

初始召回的目标通常是**尽量别漏掉潜在相关证据**，因此候选集合可能包含边缘相关内容。Reranker
的目标是**判断候选与当前 Query 是否真正相关**，把更有用的证据排在前面。

![混合召回、RRF 与重排](/media/rag-study/diagram-05.svg)

### 7.1 Bi-Encoder 与 Cross-Encoder

| 维度 | Bi-Encoder / 双编码器 | Cross-Encoder / 交叉编码器 |
| --- | --- | --- |
| 输入方式 | Query、Document 分别编码 | Query 与 Document 拼接后联合编码 |
| 计算位置 | 文档侧可离线预计算 | 通常在候选召回后在线计算 |
| 优势 | 全库检索效率高 | 能建模 Query 与候选文本的细粒度交互 |
| 代价 | 相关性判断相对粗 | 每个候选都要额外计算，延迟更高 |
| 常见用途 | 初始 Dense Retrieval | Top-K 候选重排 |

Cross-Encoder 不适合直接对整个语料库逐条打分；先用 BM25 / Dense
召回几十个候选，再做精排更合理。微软文档也明确指出 Cross-Encoder 通常以
Query-Chunk
对为输入，相关性更细，但延迟更高；其分数更适合用于排序，不应未经校准就当作通用置信度阈值。[Microsoft
Learn：Cross-encoder
reranking](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval)。

### 7.2 什么时候值得加 Reranker

适合：

-   Hybrid 或多路召回后，需要统一排序。
-   初始召回量较大，且噪声明显。
-   业务更重视答案准确性，能接受额外延迟。
-   文档类型复杂，初始检索分数不容易直接比较。

不一定适合：

-   查询简单、词法匹配已足够准确。
-   端到端延迟预算非常紧。
-   候选数量很少，重排带来的收益不明显。
-   额外模型调用违反数据出域或部署约束。

微软建议在测试查询上同时评估相关性指标与延迟，再决定候选集规模和最终
Top-N。[Microsoft Learn：Reranking
pipeline](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval)。

## 8. Context Assembly：检索结果不等于最终上下文

不要简单地把 Top-K Chunk 按顺序拼接后交给模型。上下文组装至少要考虑：

1.  **去重**：多个检索通道可能返回相同 Chunk。
2.  **邻块扩展**：命中某段后，必要时补充相邻 Chunk 或 Parent Section。
3.  **证据覆盖**：多子问题任务要检查不同子问题是否都有证据。
4.  **来源保留**：每段证据保留 document_id、标题、页码或 URL。
5.  **排序**：综合相关性、证据类型、时间和覆盖情况排序。
6.  **Token 预算**：预留系统指令、用户问题、工具结果和输出空间。
7.  **冲突处理**：发现新旧版本或相互矛盾的证据时，不要静默拼接，应显式标注版本和冲突。

![Context Assembly 上下文预算](/media/rag-study/diagram-08.svg)

建议 Prompt
中清楚分隔用户问题、检索证据和系统约束，并要求模型基于给定证据回答。引用标识应在检索阶段就绑定到
Chunk，不要让模型凭空生成 URL 或页码。

## 9. 生产工程还需要哪些机制

| 工程问题 | 建议机制 |
| --- | --- |
| 文档重复入库 | 稳定文档 ID、内容 Hash、幂等写入 |
| 文档更新 | 版本化索引、增量更新、旧版本清理 |
| 解析失败 | 失败队列、重试、人工回查 |
| 索引发布 | 构建新版本后校验，再切换读流量 |
| 权限泄露 | 服务端 ACL 过滤、租户隔离、缓存隔离 |
| 召回质量下降 | 固定 Query Set、检索评测、回归对比 |
| 延迟变高 | 分阶段耗时、批量 Embedding、缓存、控制候选规模 |
| 无证据却回答 | 证据阈值、拒答策略、答案忠实度评测 |

## 10. 如何评估 RAG 工程效果

把检索质量与生成质量分开看：

### 检索侧

-   **Recall@K**：标注的相关证据有多少进入前 K 个结果。
-   **MRR**：第一个相关结果出现得是否足够靠前。
-   **nDCG@K**：考虑相关性等级与排序位置的综合指标。
-   **过滤正确性**：是否只返回当前用户有权访问的内容。
-   **检索延迟**：从 Query 到候选结果的耗时。

### 生成侧

-   **Faithfulness / Groundedness**：答案中的陈述是否能被检索证据支持。
-   **Answer Relevance**：是否回答了用户实际问题。
-   **Correctness**：答案与可核实事实是否一致。
-   **Citation Precision**：引用是否真正支持相邻陈述。
-   **Abstention Quality**：证据不足时是否正确拒答。

只提高 Recall@K
不一定提高答案质量：候选中可能包含更多噪声；只提高答案相关性也不代表有证据支撑。应把检索、上下文、生成三个阶段串起来分析。

## 11. 与个人 Agent 平台的关联

**已知项目事实**：Agent 平台采用 BM25 + 向量召回 +
RRF。这个组合的工程逻辑是：词法通道负责精确术语和标识符，向量通道补充语义召回，RRF
融合两个结果列表。

**不能据此推断**：项目已经使用
Cross-Encoder、语义重排模型，或完成了某个独立 Reranker
的收益实验。除非后续有代码或实验记录佐证，不应在简历或面试中将其表述为已实现。

面试时可以这样讲：

> 我们没有把向量检索当成唯一入口，而是组合了 BM25 和向量召回，再用 RRF
> 融合。因为运维场景里既有错误码、设备型号、参数名这样的精确查询，也有自然语言描述的故障现象。两种召回各有优势，RRF
> 可以避免直接比较不同检索器的原始分数。至于 Cross-Encoder
> 重排，需要结合线上延迟预算和评测收益再决定，不能为了堆技术组件而默认加上。

## 12. 本章小结

一套 RAG
系统的效果不是由"向量数据库选哪家"单独决定的，而是由数据解析、切分、元数据、Embedding、索引、召回、重排、上下文组装和评测共同决定。

面试中最值得强调的不是背出组件名称，而是能解释每一步解决什么问题、会引入什么成本，以及如何用数据验证收益。

------------------------------------------------------------------------

## 参考资料

1.  Microsoft Learn，Build an unstructured data pipeline for
    RAG：<https://learn.microsoft.com/en-us/azure/databricks/agents/tutorials/ai-cookbook/quality-data-pipeline-rag>
2.  OpenAI，Retrieval
    guide：<https://developers.openai.com/api/docs/guides/retrieval>
3.  Microsoft Learn，RAG Information
    Retrieval：<https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval>
4.  Anthropic，Introducing Contextual
    Retrieval：<https://www.anthropic.com/research/contextual-retrieval>
5.  AWS，Contextual Retrieval on Amazon
    Bedrock：<https://aws.amazon.com/blogs/tech/amazon-bedrock-contextual-retrieval/>

### 13 外部图示补充：Contextual Retrieval

Anthropic 的 Contextual Retrieval 为每个 Chunk
增加由整篇文档生成的简短上下文，再分别用于 Embedding 和 BM25
索引。它解决的是 Chunk 脱离原文后缺少标题、主题和文档背景的问题。

![Anthropic Contextual Retrieval 原始流程图](/media/rag-study/source-06.png)

[打开原图](https://cdn.sanity.io/images/4zrzovbb/website/8f82c6175a64442ceff4334b54fac2ab3436a1d1-3840x2160.png)

来源：[Anthropic Engineering --- Introducing Contextual
Retrieval](https://www.anthropic.com/research/contextual-retrieval)。原文报告其评测中
Contextual Embeddings + Contextual BM25 降低了 Top-20 检索失败率；加入
Reranking 后进一步降低。该数据来自 Anthropic
自己的实验设置，不应当当作所有语料都能达到的保证。

### 14 更多官方架构图：Google Cloud 与 NVIDIA

Google Cloud
的参考架构把数据接入、索引构建、查询服务和质量评估放在同一张系统图中，适合从"单次检索调用"提升到"完整应用子系统"的视角理解。

![Google Cloud RAG 应用参考架构](/media/rag-study/source-07.png)

[打开原图](https://docs.cloud.google.com/static/architecture/images/rag-capable-gen-ai-app-using-vertex-ai-serving.png?authuser=3)

来源：[Google Cloud Architecture Center --- RAG infrastructure using
Agent Platform and
AlloyDB](https://docs.cloud.google.com/architecture/rag-capable-gen-ai-app-using-vertex-ai)。

NVIDIA
的图示强调检索侧组件的分工，包括文档抽取、Embedding、向量数据库、Query
Processing 和 Reranking。它适合辅助理解生产级检索链路中的模块边界。

![NVIDIA Retrieval-Augmented Generation Pipeline](/media/rag-study/source-08.jpg)

[打开原图](https://developer.download.nvidia.com/images/retrieval-augmented-generation.jpg)

来源：[NVIDIA Developer --- Retrieval-Augmented
Generation](https://developer.nvidia.com/topics/ai/retrieval-augmented-generation)。图示是
NVIDIA 的参考方案，不意味着个人项目采用了 NeMo、cuVS 或 NVIDIA
指定组件。

------------------------------------------------------------------------

**关联知识节点**：K124、K125、K126、K127、K128、K129\
**关联面试问答**：Q058--Q067、Q069、Q169、Q178、Q180--Q182、Q225


## 补充阅读 · 原有工程笔记

### 先明确要找什么证据

RAG 适合答案依赖更新快、可引用的外部资料。稳定指令和输出形式先试提示词或结构约束，明确判断可以用规则。微调可改善稳定行为和任务适配，不能保证注入的新事实永远准确或可追溯。对于时效性强的状态查询，优先核对权威查询接口。

PDF 和办公文档要保留页码、标题路径、表格结构和版本。遇到双栏、扫描件或乱码，按文档类型选择布局解析、OCR 或保留图片，并用页级样本检查阅读顺序、表头与单元格关系。索引把文档版本映射到片段 ID，删除或重新解析要让旧版本退出召回。见[分块专题](#/doc/rag-chunking)。

### 定位链路中证据在哪里丢失

先用已标注的证据片段测召回。未召回时看查询改写、过滤条件、稀疏与稠密候选；实体编号或术语很具体时，词项检索通常值得设为对照。证据进候选却不在最终上下文，查精排、去重、多文档覆盖和预算裁剪。正确证据在提示词里但生成错，固定上下文测解释、引用和拒答。对照至少比较纯稀疏、纯稠密、混合融合与融合加精排，统一索引版本和候选预算。

| 环节 | 典型指标与检查 |
| --- | --- |
| 召回 | Recall@k 或标注证据覆盖率，同时检查难查询和空结果 |
| 排序 | 相关证据的靠前程度，及最终上下文是否塞入重复段 |
| 生成 | 关键断言有证据、结论符合原文、缺证时能够拒答 |
| 系统 | 分开报告质量、查询耗时、成本和无法回答的比例 |

缓存键需要反映权限范围、索引版本、过滤条件与检索配置。检索结果带入模型前按不可信数据处理；权限过滤应在取数环节执行。上线前加错版本、无权限文档和多片段证据样本，检查改分块或加缓存会不会引入新问题。

原始页面如何变成可追溯片段，参见[PDF 解析与增量索引](#/doc/rag-document-ingest-lifecycle)。要区分改动提高了哪一层，参见[RAG 评测实战](#/doc/rag-evaluation-diagnostics)。

### 来源与边界

整理自本地技术知识库 K119–K136、K189、K250；原问答 Q064、Q075、Q168、Q169、Q175–Q185。文中无原项目测量值；工具与评估库字段以实际版本为准。

## 关联阅读与面试问答

- [如何设计 RAG 评测体系，并定位检索与生成阶段的问题？](#/doc/q-interview-082)
- [第二章｜数据特征与检索技术谱系](#/doc/rag-retrieval-methods)
- [第四章｜Long Context 与 RAG 的架构选择](#/doc/rag-long-context-selection)
- [如何保证 RAG 答案有证据支撑，并防止检索内容误导模型？](#/doc/q-rag-evidence-integrity)
- [RAG 过时了吗？如何选择检索架构？](#/doc/q-rag-retrieval-selection)
- [设计一个企业级 RAG 系统，你会怎么拆分整体流程？](#/doc/q-rag-enterprise-pipeline)
- [RAG 如何进行查询改写，处理多轮对话和复杂检索需求？](#/doc/q-interview-113-2)
- [如果让你设计一个 Agentic RAG 系统，你会怎么设计它的运行时？](#/doc/q-rag-agentic-runtime-design)
