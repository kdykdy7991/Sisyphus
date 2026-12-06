{"id":"rag-retrieval-methods","title":"第二章｜数据特征与检索技术谱系","type":"knowledge","category":"RAG 与知识检索","date":"2026-12-05","summary":"数据特征与检索技术谱系","tags":["RAG"],"related":["rag-foundations","rag-end-to-end","q-rag-retrieval-selection","q-coding-agent-context-selection","q-interview-113-2","rag-hybrid-rrf","q-interview-035","q-interview-094"],"source":"RAG专题最终接入包_20261205.zip · 02_数据特征与检索技术谱系.md","updatedAt":"2026-12-05T09:54:04.328Z"}

> 本章目标：理解不同检索技术分别擅长解决什么问题，知道为什么结构化数据通常不需要向量化、为什么
> BM25 仍然重要，以及何时需要语义检索、混合检索或 GraphRAG。
>
> 内容标记：**\[原始材料\]** 表示来自前辈截图；**\[官方资料补充\]**
> 表示依据论文或官方文档补充；**\[整理分析\]**
> 表示为帮助理解而作的归纳。

## 1. 先判断数据结构，再选择检索方式

检索选型的第一步不是问"用哪个向量数据库"，而是先看数据本身是什么结构，以及用户会怎样提问。

### 1.1 结构化数据

结构化数据具有明确字段、类型和约束，通常可以通过
SQL、索引或确定性程序定位。

例子：

-   用户表：`user_id`、`name`、`status`、`created_at`；
-   工单表：`ticket_id`、`device_id`、`severity`、`created_at`；
-   代码符号：函数名、类名、文件路径、模块名；
-   业务记录：订单号、合同编号、设备序列号。

如果问题是"查找工单号为 T-1024 的记录"或"筛选 11 月 1 日之后、状态为
open
的工单"，应该优先使用字段过滤和数据库查询，而不是把这些字段转成向量后再做相似度搜索。

### 1.2 非结构化数据

非结构化数据没有稳定、可直接依赖的字段组织，主要内容以自然语言、文档段落或多模态内容存在。

例子：

-   企业 Wiki、操作手册、会议纪要；
-   合同正文、客服对话、故障报告；
-   技术文档、设计说明、经验总结；
-   大量自然语言描述的日志和问题记录。

这类数据的难点通常是：同一个意思有多种表达方式，用户问题与原文用词不一致，目标内容分散在多份文档中。因此，语义检索、词法检索和混合检索可能发挥作用。

### 1.3 半结构化数据与元数据

实际数据通常不是简单的二分法。JSON、Markdown、日志、HTML、带表格的 PDF
等内容可能同时包含正文和结构字段。

例如一份故障报告：

``` json
{
  "station_id": "ST-0081",
  "created_at": "2026-11-28T10:30:00Z",
  "severity": "critical",
  "content": "接收机持续出现载波跟踪中断……"
}
```

这里：

-   `station_id`、`created_at`、`severity` 适合做结构化过滤；
-   `content` 可能需要全文检索、BM25 或语义检索；
-   最终可以先按设备、时间和严重程度过滤，再对正文进行相关性召回。

**不要把"非结构化正文需要语义搜索"误解成"整个记录的所有字段都应该向量化"。**
元数据过滤和语义检索通常可以组合。

## 2. 精确检索：grep / ripgrep

### 2.1 核心机制

`grep`
根据给定模式搜索文本，输出匹配的行。它可以使用普通字符串或正则表达式，适合查找明确的函数名、变量名、错误码、配置键和文件内容。\[1\]

`ripgrep`（命令
`rg`）是面向开发者的递归文本搜索工具，默认递归搜索当前目录，并遵循
`.gitignore`
规则，通常跳过隐藏目录和二进制文件；也支持文件类型、Glob、正则表达式等过滤条件。\[2\]

示例：

``` bash
# 搜索函数名
rg -n "getUserProfile" src/

# 搜索认证相关的精确标识符
rg -n "validateJWT|verifyToken" src/

# 只搜索 TypeScript 文件
rg -n "session" -t ts -t tsx src/

# 输出匹配行及其前后文
rg -n -C 3 "permission denied" .
```

### 2.2 为什么代码搜索经常不需要 Embedding

\[原始材料\] 前辈用 `getUserProfile`
举例：如果要定位一个拼写明确的函数名，精确搜索可以直接命中；此时再引入
Embedding、向量库和语义排序，可能增加索引维护和查询链路复杂度，却没有带来实际收益。

这个判断适用于**已知符号、标识符和精确字符串**，但不能扩大成"代码搜索永远不需要语义检索"。

-   搜索 `getUserProfile`：精确搜索通常是首选。
-   搜索"负责用户身份校验的代码"：可能涉及
    `auth`、`login`、`session`、`jwt`、`identity`
    等多种表达，单个关键词可能漏掉相关代码。
-   搜索"登录失败后如何刷新凭证"：可能需要结合关键词搜索、代码结构分析、语义检索和
    Agent 多轮探索。

因此，代码检索的合理策略通常是：**明确符号先精确搜索；表达模糊或跨概念时，再增加查询改写、关键词扩展或语义搜索。**

### 2.3 优点与边界

优点：

-   不需要 Embedding 模型和向量索引；
-   对精确标识符、路径、错误码和代码符号直接有效；
-   结果可定位到文件和行号，便于后续读取上下文；
-   工具链简单，容易集成到 Coding Agent 的工具集中。

局限：

-   依赖词面匹配或正则表达式，不能自动理解同义词和概念关系；
-   查询表达不准确时，可能出现漏召回；
-   搜索命中行不等于理解了完整代码逻辑，仍需读取上下文、调用关系和测试；
-   搜索结果可能受忽略规则、文件类型过滤、生成目录和权限边界影响。

\[原始材料中的经验判断\] "日常代码定位 90% 用 grep
就够了"是前辈对特定工作流的经验总结，不是公开基准，也不是普遍统计。实际比例需要根据代码库、任务类型和工具链评测。

## 3. 词法检索：BM25

### 3.1 BM25 是什么

BM25（Best Matching
25）是经典的词项相关性排序算法。它根据查询词在文档中的出现情况，以及词项在整个文档集合中的稀有程度，对候选文档进行打分。

它不是简单的"出现关键词就返回"，而是综合考虑：

1.  **词频（TF）：**
    查询词在当前文档中出现多少次。出现更多通常有帮助，但收益会逐渐饱和，不会无限线性增长。
2.  **逆文档频率（IDF）：**
    一个词如果几乎每篇文档都有，区分能力就弱；如果只在少数文档中出现，通常更有区分度。
3.  **文档长度归一化：**
    长文档更容易出现查询词，需要考虑文档长度与集合平均长度的关系。

一个常见的 BM25 形式可以写为：

\[ `\operatorname{BM25}`{=tex}(D,Q)=`\sum`{=tex}\_{q`\in `{=tex}Q}
IDF(q)`\cdot`{=tex}
`\frac{f(q,D)(k_1+1)}{f(q,D)+k_1\left(1-b+b\frac{|D|}{\operatorname{avgdl}}\right)}`{=tex}
\]

其中：

-   (D)：候选文档；(Q)：查询词集合；
-   (f(q,D))：查询词 (q) 在文档 (D) 中的词频；
-   (\|D\|)：文档长度；(`\operatorname{avgdl}`{=tex})：集合平均文档长度；
-   (k_1)：控制词频饱和程度；(b)：控制文档长度归一化程度。

不同搜索引擎可能采用不同实现细节和默认参数。Lucene 10.3.1 的
`BM25Similarity` 文档给出的默认值是 `k1 = 1.2`、`b = 0.75`；这属于该版本
Lucene 的默认配置，不应当写成所有 BM25 实现的固定参数。\[3\]

### 3.2 BM25 背后的倒排索引

常见全文检索系统会先对文本做分析，例如分词、大小写归一化、词干处理或停用词处理，然后建立倒排索引。

倒排索引可以理解为"词 → 包含这个词的文档列表"：

``` text
正向理解：
文档 A：agent、memory、tool
文档 B：agent、retrieval、search
文档 C：memory、context、cache

倒排索引：
agent     → A, B
memory    → A, C
retrieval → B
search    → B
context   → C
cache     → C
```

查询 `agent memory`
时，搜索引擎可以从对应词项的倒排列表中找到候选文档，再按相关性打分排序。Elasticsearch
文档说明，其全文检索使用分析器处理文本、构建倒排索引，并默认使用 Okapi
BM25 进行相关性评分。\[4\]

![Elastic 官方全文检索架构图：从文本分析、倒排索引构建到相关性评分。](/media/rag-study/source-02.svg)

[打开原图](https://www.elastic.co/docs/solutions/images/elasticsearch-reference-full-text-search-overview.svg)

图 5 来源：[Elastic --- How full-text search
works](https://www.elastic.co/docs/solutions/search/full-text/how-full-text-works)。官方图示，

### 3.3 BM25 适合什么，不适合什么

适合：

-   关键词、专有名词、产品型号、错误码；
-   用户明确给出部分原文或术语；
-   文档库中词汇相对稳定，词项匹配具有较强意义；
-   需要较快、可解释的全文检索。

不足：

-   用户表达和文档表达差异很大时，词面匹配可能召回不足；
-   不会天然理解"账号认证"和"身份校验"之间的语义关系；
-   依赖分析器、分词、字段权重和查询配置，中文场景还需要特别关注分词质量、词典和同义词处理。

## 4. 语义检索：Embedding 与向量搜索

### 4.1 核心机制

Embedding
模型将文本编码成一个多维数值向量。语义相近的文本，在模型训练目标和向量空间设计合理的前提下，通常会具有更接近的向量表示。

检索过程一般是：

1.  文档或 Chunk 经过文档编码器，生成向量；
2.  向量和对应文档 ID、正文、元数据一起存储；
3.  用户问题经过查询编码器，生成查询向量；
4.  系统计算查询向量与候选文档向量的相似度；
5.  返回 Top-K 近邻，再将对应文本交给后续流程。

常见相似度或距离包括 Cosine Similarity、Dot Product 和 L2
Distance。具体使用哪种度量，需要与 Embedding
模型训练方式和向量归一化约定保持一致。

> 原始 RAG 论文中的 Query Encoder、向量检索和候选文档返回关系见第一章图
> 1。本节重点解释 Dense Retrieval 的编码与近邻搜索机制。

### 4.2 Dense Retrieval 与 DPR

Dense Passage
Retrieval（DPR）是经典的密集向量检索方法之一。它使用双编码器（Bi-Encoder）：查询编码器生成查询向量，文档编码器生成文档向量，再通过向量相似度检索候选段落。\[5\]

DPR 论文的实验表明，在其开放域问答数据集和实验设置下，Dense Retriever 的
Top-20 passage retrieval accuracy 相比强 Lucene-BM25 基线有 9%～19%
的绝对提升。\[5\]

这里必须保留实验边界：这是特定模型、数据集、任务和评价指标下的结果，不能推导出"Embedding
在所有检索场景都比 BM25 好"。

### 4.3 向量检索的工程特点

优点：

-   能处理一定程度的同义表达和语义相近问题；
-   不要求查询与原文出现完全相同的词；
-   适合大量自然语言知识、语义问答和跨表达检索。

代价与风险：

-   需要 Embedding 模型、向量生成和索引维护；
-   模型升级、分块策略变化或数据变化可能要求重新计算或更新向量；
-   向量相似不等于事实相关，语义相近但条件不同的文档也可能被召回；
-   对精确
    ID、短代码符号、罕见缩写和型号，语义检索可能不如精确匹配或词法检索可靠；
-   大规模检索需要考虑 ANN 索引的召回率、内存、延迟和过滤能力。

Elasticsearch 的官方向量检索文档将 kNN
描述为按向量相似度查找近邻，并区分近似 kNN 与精确
kNN：前者通常适合大规模、低延迟场景，后者适合小数据集或经过强过滤的候选子集。\[6\]

![Elastic 官方向量检索工作流：Embedding 模型生成向量，向量写入索引，查询时执行 kNN 搜索。](/media/rag-study/source-03.jpg)

[打开原图](https://images.contentstack.io/v3/assets/bltefdd0b53724fa2ce/bltb88231adca6b0a23/66cf8011e49f550754eebadc/vector-database-architecture-infographic-3-vector-embeddings.jpg)

图 6 来源：[Elastic --- What is a Vector
Database?](https://www.elastic.co/what-is/vector-database)。官方图示，

## 5. 混合检索：BM25 + Dense Retrieval

### 5.1 为什么要混合

BM25 和 Embedding 的优势互补：

-   BM25 对明确词项、型号、标识符和专有名词更敏感；
-   Dense Retrieval 对同义表达、语义相近内容和不同措辞更有帮助。

当一个查询既包含精确关键词，又包含模糊语义时，单一检索器可能漏掉一部分有价值的候选文档。混合检索可以并行执行词法检索和向量检索，再把两组候选合并排序。

### 5.2 典型流程

``` text
                 用户 Query
                     │
             ┌───────┴────────┐
             │                │
          BM25 检索        向量检索
             │                │
         候选列表 A        候选列表 B
             │                │
             └───────┬────────┘
                     │
                结果融合
             （例如 RRF）
                     │
               Top-N 候选
                     │
             可选 Reranker
                     │
                最终 Top-K
```

![Elastic 官方 Hybrid Search 流程图：词法检索与语义检索并行执行，再进行结果融合。](/media/rag-study/source-04.webp)

[打开原图](https://images.contentstack.io/v3/assets/bltefdd0b53724fa2ce/blt8f4940673d06cce3/6936f5ccf27a386c7bf58391/diagram-hybrid-search-elasticsearch-lexical-search-retrieve-and-score.webp)

图 3 来源：[Elastic --- What is Hybrid
Search?](https://www.elastic.co/what-is/hybrid-search)。

### 5.3 RRF 为什么常用于混合检索

BM25
分数和向量相似度通常不在同一个数值尺度上，直接把两个分数相加，需要额外处理归一化、权重和分布差异。

Reciprocal Rank
Fusion（RRF）使用候选文档在各结果列表中的名次进行融合，而不是直接比较不同检索器的原始分数。一个常见形式是：

\[
`\operatorname{RRF}`{=tex}(d)=`\sum`{=tex}\_{r`\in `{=tex}R}`\frac{1}{k+\operatorname{rank}_r(d)}`{=tex}
\]

其中 (R) 是多个检索结果列表，(`\operatorname{rank}`{=tex}\_r(d)) 是文档
(d) 在列表 (r) 中的排名，(k) 是平滑常数。

直观理解：一个文档如果在多个检索器的结果中都排得靠前，融合得分就会更高；即使不同检索器原始分数的尺度不同，也不需要直接进行分数对齐。Elastic
官方文档推荐将 RRF 用于混合检索，以融合全文检索和向量检索的排名。\[7\]

### 5.4 与实际项目的关联

已知的卫星物联网告警研判 Agent 项目采用 **BM25 + 向量召回 +
RRF**。这对应本章介绍的 Hybrid
Search：先通过词法检索和语义检索分别召回候选，再使用 RRF 合并排序。

面试中可以把它解释为：BM25
负责保留明确术语、告警名称、设备标识等词面匹配能力；向量召回负责覆盖自然语言描述和语义相近的知识片段；RRF
则在不直接比较两路原始分数的情况下融合排名。

这里仅记录已知的三项机制。本批没有依据证明该项目还使用了 Cross-Encoder
Reranker，因此不把 Reranker 写成项目已实现能力。

### 5.5 混合检索不等于一定更好

它会增加：

-   两路检索的执行和资源开销；
-   候选合并、去重和排序逻辑；
-   参数和评估维度；
-   故障定位难度。

如果查询大多数是精确标识符，BM25
或精确搜索可能已经足够；如果查询以语义问答为主，向量检索可能更简单；只有在两类召回都能带来实际增益时，才值得增加混合链路。

## 6. 结构化查询与 Metadata 过滤

### 6.1 哪些问题应该交给数据库

下面这些需求的核心不是"语义相似"，而是字段条件：

-   查询某个作者的所有文档；
-   按提交时间倒序排列；
-   只看某个目录或仓库；
-   过滤某个租户、设备、项目或权限范围；
-   查找指定状态、版本、生效时间的记录；
-   将文档与工单、用户、设备等业务表进行 Join。

这类问题应该优先使用 SQL、索引和 Metadata 过滤。PostgreSQL 的 JSONB
文档也说明，可以通过 GIN 索引高效查询 JSONB
文档中的键和值；这说明结构化字段完全可以由数据库索引解决，不需要为了"接入
AI"而把所有字段转成向量。\[8\]

### 6.2 Metadata 与语义检索如何组合

假设企业知识库里有大量操作手册，用户问："2026 年 10
月之后，华东区域关于接收机固件升级的操作要求是什么？"

可以把问题拆成两类条件：

-   **结构化条件：** 时间范围、区域、文档类型、有效状态；
-   **语义条件：**
    "固件升级操作要求"可能在正文中写作"版本更新流程""升级前检查""升级回退"等。

一种合理的组合方式是：先用 Metadata
将候选范围缩小到符合权限、时间和区域的文档，再在候选正文中使用
BM25、Embedding 或 Hybrid Search 找到相关段落。

但权限过滤必须在检索链路中可靠执行，不能只依赖模型在 Prompt
中"不要读取无权内容"的文字要求。

## 7. GraphRAG：利用实体关系和全局结构检索

### 7.1 为什么需要图结构

普通向量检索通常擅长找与当前查询语义相似的片段，但有些问题需要理解多个实体之间的关系，或者从大量文档中归纳整体主题。

例如：

-   某个设备型号与哪些固件版本、故障现象和处置方案相关？
-   某项政策变化影响了哪些部门、流程和系统？
-   多份报告共同反映出哪些系统性风险？

如果只取 Top-K 相似
Chunk，可能找到局部相关内容，却缺少实体之间的关系或全局结构。

### 7.2 Microsoft GraphRAG 的基本流程

Microsoft GraphRAG
的官方索引架构包括加载文档、切分文档、抽取图结构、抽取
Claims、嵌入文本块、检测社区、嵌入实体和生成社区报告等步骤。\[9\]

可以概括为：

1.  读取和切分原始文档；
2.  使用模型从文本中抽取实体和关系；
3.  组织成知识图谱；
4.  对图进行社区发现；
5.  为社区生成摘要或报告；
6.  查询时根据问题类型使用局部实体关系信息或社区摘要。

![GraphRAG 索引和查询阶段示意图：从源文档抽取实体与关系，构建知识图谱和社区摘要，再生成全局答案。](/media/rag-study/source-05.jpg)

[打开原图](https://weaviate.io/assets/images/pipeline-stages-1a14cbd8e36a1670e0faa8e732ac5a7f.jpg)

图 4 来源：Weaviate 技术文章对 Microsoft GraphRAG
Pipeline 的示意：[Exploring RAG and
GraphRAG](https://weaviate.io/blog/graph-rag)。官方实现流程以 [Microsoft
GraphRAG
Architecture](https://microsoft.github.io/graphrag/index/architecture/)
和 [Overview](https://microsoft.github.io/graphrag/index/overview/)
为准。

### 7.3 GraphRAG 的价值和代价

价值：

-   显式表达实体及其关系；
-   支持围绕实体邻域进行局部检索；
-   通过社区和摘要支持跨大量文档的主题性、全局性问题；
-   对关系推理和全局归纳类任务提供不同于单纯 Top-K Chunk
    的信息组织方式。

代价：

-   索引阶段需要模型抽取实体、关系和摘要，成本通常高于简单全文或向量索引；
-   抽取错误会传播到图结构和社区摘要；
-   图谱需要随着源文档更新而维护；
-   不是所有问答都需要图结构，简单事实查询可能使用 BM25
    或向量检索更直接。

因此，GraphRAG 不是"传统 RAG
的全面替代品"，而是针对实体关系和全局结构问题的一种架构选择。Microsoft
官方文档也将 GraphRAG 定义为从非结构化文本中抽取实体、关系和
Claims，并进行社区发现、摘要和向量化的可配置数据管道。\[10\]

## 8. 检索方式选型：从最轻工具开始

### 8.1 选型总表

| 数据或查询特征 | 优先考虑 | 为什么 | 主要风险 |
| --- | --- | --- | --- |
| 已知函数名、变量名、路径、错误码 | grep / ripgrep | 精确匹配简单直接 | 查询词不准确时容易漏掉 |
| 明确关键词、专有名词、产品型号 | BM25 | 词项匹配和相关性排序成熟 | 同义表达可能召回不足 |
| 自然语言描述、同义词、跨概念表达 | Embedding | 可以按语义相似度找候选 | 语义相近不代表条件一致 |
| 同时有精确术语和模糊描述 | Hybrid Search | 结合词法与语义召回 | 增加链路和调优成本 |
| 作者、时间、状态、路径、租户、权限 | SQL / Metadata | 字段条件明确、可精确过滤 | 需要正确建模和索引字段 |
| 跨实体关系、全局主题和多文档关系 | GraphRAG | 显式利用实体关系和社区结构 | 构建、维护和查询成本较高 |
| 需要模型动态决定检索步骤 | Agentic Retrieval | 查询改写、工具选择和迭代由 Agent 控制 | 多轮调用带来 Token、延迟和不确定性 |

### 8.2 选型决策树

``` text
先看数据与查询
│
├─ 是否有明确字段条件（时间、作者、状态、权限、ID）？
│  ├─ 是 → SQL / Metadata 过滤
│  └─ 否 → 继续
│
├─ 是否是已知符号、路径、错误码或精确字符串？
│  ├─ 是 → grep / ripgrep
│  └─ 否 → 继续
│
├─ 是否主要依赖明确词项匹配？
│  ├─ 是 → BM25
│  └─ 否 → 继续
│
├─ 是否存在同义表达、跨词汇或概念检索？
│  ├─ 是 → Embedding / Hybrid Search
│  └─ 否 → 先检查数据和查询定义
│
├─ 是否需要跨实体关系或全局主题归纳？
│  ├─ 是 → 评估 GraphRAG
│  └─ 否 → 保持简单检索链路
│
└─ 是否需要模型根据证据动态继续检索？
   └─ 是 → 在已有检索工具上增加 Agentic 控制
```

这不是严格互斥的技术树。真实系统可能先做权限和 Metadata 过滤，再并行运行
BM25 和向量检索，最后由 Agent 决定是否继续追查。

![检索方式谱系：按查询精确程度和语义需求选择检索工具。](/media/rag-study/retrieval-methods.svg)

### 8.3 用原始材料中的场景练习

**场景 A：Coding Agent 在中小型代码库里定位函数。**

用户知道函数名 `getUserProfile`，先用 `rg`
搜索即可。读取命中位置及上下文，再沿调用链查看相关代码。此时引入
Embedding 不一定有收益。

**场景 B：代码库很大，精确搜索速度或结果规模不理想。**

先明确瓶颈究竟是扫描速度、文件数量、查询表达还是结果排序。可以通过文件类型和目录过滤、ripgrep、BM25
倒排索引等方式解决词法搜索问题。只有当查询本身存在语义差异时，再增加
Embedding 或 Agentic Query Rewrite。原材料中的"5GB / 10
万文件"只能作为经验性触发例子，不能作为通用阈值。

**场景 C：查找分散在 `auth`、`login`、`session`、`jwt`
等不同位置的用户鉴权逻辑。**

这是跨词汇检索问题。可以先用同义词扩展和多关键词搜索，再结合语义检索召回候选；Coding
Agent 还可以读取命中结果后，根据新发现的类名、调用关系和接口继续搜索。

**场景 D：分析两份合同，找出其中遗漏的安全要求。**

如果两份合同都能完整放入上下文，且任务需要整体对照，可以先考虑长上下文；如果合同数量多、资料规模大，则需要检索缩小范围，必要时结合实体关系、章节结构或文档级摘要。普通
Top-K 向量检索不一定能可靠回答"某项要求在哪份文档中缺失"这类全局问题。

**场景 E：数十万份客服、法律或企业 Wiki 文档。**

如果文档主要是自然语言，词面表达存在差异，传统 RAG（BM25、Embedding
或混合检索）仍然有价值。先做好权限过滤、文档时效、元数据和评估，再决定是否需要
Agentic Retrieval 或 GraphRAG。

**场景 F：按作者、提交时间、文件路径和关键词组合查询。**

作者、时间、路径属于结构化条件；关键词属于全文检索条件。可以使用数据库或搜索引擎的字段过滤与全文检索组合，不要用向量相似度替代精确条件。

## 9. 本章小结

1.  检索选型首先看数据结构和查询形态，不要先决定向量数据库。
2.  grep / ripgrep 适合精确符号和字符串；BM25 适合词项相关性；Embedding
    适合语义相似；Hybrid Search 组合两者。
3.  Metadata、SQL
    和权限过滤负责明确字段条件；不需要把每个字段都转成向量。
4.  GraphRAG
    通过实体、关系和社区结构支持特定的局部关系和全局主题问题，但索引成本和维护复杂度更高。
5.  Agentic Retrieval
    是检索控制和迭代方式的变化，可以建立在上述检索工具之上。
6.  优先选择能够满足需求的最简单方案，再用真实查询集验证是否需要增加复杂度。

### 延伸阅读

1.  [GNU Grep
    Manual](https://www.gnu.org/software/grep/manual/grep.html)。
2.  [ripgrep 官方仓库 README](https://github.com/BurntSushi/ripgrep)。
3.  [Lucene 10.3.1
    BM25Similarity](https://lucene.apache.org/core/10_3_1/core/org/apache/lucene/search/similarities/BM25Similarity.html)。
4.  [Elasticsearch --- How full-text search
    works](https://www.elastic.co/docs/solutions/search/full-text/how-full-text-works)。
5.  Karpukhin et al. (2020), [Dense Passage Retrieval for Open-Domain
    Question Answering](https://aclanthology.org/2020.emnlp-main.550/)。
6.  [Elasticsearch --- Vector
    search](https://www.elastic.co/docs/solutions/search/vector)。
7.  [Elasticsearch --- Hybrid
    search](https://www.elastic.co/docs/solutions/search/hybrid-search)。
8.  [PostgreSQL --- JSON Types and JSONB
    Indexing](https://www.postgresql.org/docs/15/datatype-json.html)。
9.  [Microsoft GraphRAG --- Indexing
    Architecture](https://microsoft.github.io/graphrag/index/architecture/)。
10. [Microsoft GraphRAG ---
    Overview](https://microsoft.github.io/graphrag/index/overview/)。

------------------------------------------------------------------------

**下一章：** 第三章进入传统 RAG
的工程实现，重点讲文档接入、解析、Chunking、Embedding、索引构建、Top-K、Reranker、上下文组装和来源追溯。

------------------------------------------------------------------------

**关联知识节点**：K122、K123、K127、K128、K131、K132\
**关联面试问答**：Q070、Q071、Q181、Q228

## 关联阅读与面试问答

- [第一章｜RAG 基础与概念边界](#/doc/rag-foundations)
- [第三章｜传统 RAG 工程实现](#/doc/rag-end-to-end)
- [RAG 过时了吗？如何选择检索架构？](#/doc/q-rag-retrieval-selection)
- [Coding Agent 获取代码上下文时，如何在按需搜索、结构化索引和向量检索之间取舍？](#/doc/q-coding-agent-context-selection)
- [RAG 如何进行查询改写，处理多轮对话和复杂检索需求？](#/doc/q-interview-113-2)
