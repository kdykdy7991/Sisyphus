{"id":"rag-self-reflective-retrieval","title":"第七章｜Self-RAG 与自反思检索","type":"knowledge","category":"RAG 与知识检索","date":"2026-12-05","summary":"Self-RAG 与自反思检索","tags":["RAG"],"related":["rag-evaluation-diagnostics","rag-knowledge-base-security","q-rag-evidence-integrity","q-interview-082"],"source":"RAG专题最终接入包_20261205.zip · 07_Self-RAG与自反思检索.md","updatedAt":"2026-12-05T09:54:04.328Z"}

> 本章只展开原始资料 17.7.3 的 Self-RAG 机制与外部评估闭环，不重新讲解
> Agentic RAG（第五章）或 RAGAS 通用指标（第六章）。核心是理解：经典
> Self-RAG
> 把"是否检索、证据是否相关、生成是否受支持、回答是否有用"变成模型训练和推理过程中的显式反思信号。

## 1. 为什么需要 Self-RAG

传统 RAG 通常会在生成前固定执行一次检索，并把 Top-K
文档直接拼接进上下文。这种方式有两个问题：

1.  **不需要检索时也检索**：简单问题、常识性问题或不依赖外部事实的任务，固定检索可能引入无关材料。
2.  **检索后不一定用对证据**：召回的段落可能与问题不相关；即使证据相关，模型生成的陈述也不一定被证据支持。

Self-RAG
论文提出的核心想法是：让模型按需检索，并在生成过程中对检索段落和自己的输出进行细粒度评价。模型不仅生成普通文本，还生成专门的
Reflection Tokens（反思
Token），让检索和生成质量评价成为可控制的推理信号。

![Self-RAG 与固定检索式 RAG 的差异](/media/rag-study/diagram-19.svg)

论文：Asai et al., *Self-RAG: Learning to Retrieve, Generate, and
Critique through Self-Reflection*，2023 年预印本，发表于 ICLR 2024。

## 2. Self-RAG 的核心机制

Self-RAG 使用四类反思信号。前三类主要在生成片段级别使用，IsUse
则用于评价整体输出的效用。

| 反思信号 | 输入 | 输出类别 | 判断对象 |
| --- | --- | --- | --- |
| Retrieve | 问题及此前生成内容（论文记为 x / x,y） | yes / no / continue | 当前是否需要检索、是否继续检索 |
| IsRel | 问题 x、检索段落 d | relevant / irrelevant | 段落是否为解决当前问题提供有用信息 |
| IsSup | 问题 x、段落 d、生成片段 y | fully supported / partially supported / no support | 生成内容中的可核查陈述是否被段落支持 |
| IsUse | 问题 x、整体回答 y | 1--5 | 回答对用户是否有用 |

![四类 Reflection Tokens 及其判断对象](/media/rag-study/diagram-20.svg)

### 2.1 Retrieve：决定是否需要检索

Retrieve
不是简单判断"用户有没有提问"。它判断当前生成任务是否需要外部段落来改善回答：

-   `yes`：需要调用 Retriever 获取外部证据。
-   `no`：当前任务可以不检索，直接依赖模型已有能力继续生成。
-   `continue`：继续当前生成过程，后续片段仍可能触发检索。

因此 Self-RAG
不要求每条请求都先检索，也可以在生成过程中按片段决定是否需要补充证据。

### 2.2 IsRel：判断检索段落是否相关

Retriever 返回多个候选段落后，模型会判断每个段落是否对解决当前问题有用：

-   `relevant`：段落与当前问题相关，能够提供有用信息。
-   `irrelevant`：段落没有提供解决当前问题所需的信息。

相关性评价发生在具体问题和候选段落之间，不等于文档来源可信，也不等于段落中的事实一定正确。

### 2.3 IsSup：判断生成内容是否受到证据支持

IsSup 关注生成片段与检索段落之间的支持关系：

-   `fully supported`：可核查陈述均受到证据支持。
-   `partially supported`：只有部分陈述受到支持。
-   `no support`：没有足够证据支持生成内容。

它比"答案看起来是否合理"更具体，要求回到当前证据判断模型输出。但模型自评仍可能出错，因此不能将其视为独立事实验证。

### 2.4 IsUse：判断回答是否有用

IsUse 对整体回答给出 1--5
的效用评价。它关注回答对原始问题是否有用，而不是只判断某一条证据是否相关。

需要区分：

-   IsRel：证据对问题有没有帮助。
-   IsSup：生成内容有没有证据支持。
-   IsUse：整体回答对用户是否有用。

三者不能互相替代。一个段落可以相关，但不足以支持答案中的全部陈述；一个答案也可能事实受支持，却没有完整回答用户问题。

## 3. Self-RAG 的推理流程

Self-RAG 按输出片段逐步生成。论文实验中以句子作为一个
Segment，但框架并不限定必须以完整句子为唯一粒度。

![Self-RAG 推理时序](/media/rag-study/diagram-21.svg)

简化过程如下：

1.  Generator 根据用户输入和此前生成内容预测 Retrieve 信号。
2.  如果判断为
    `no`，模型可以不检索，直接生成下一个片段，并对输出进行评价。
3.  如果判断为 `yes`，Retriever
    根据当前问题和生成上下文召回多个候选段落。
4.  Generator 对候选段落进行相关性评价（IsRel）。
5.  对相关段落，模型生成对应的候选输出片段。
6.  模型进一步预测 IsSup，判断该片段是否受到相应段落支持。
7.  模型生成 IsUse，对整体回答效用进行评价。
8.  解码阶段结合反思信号对候选片段排序，选择更符合当前偏好的输出。

### 3.1 多段落并行与候选选择

论文描述的推理过程会并行处理多个检索段落，并对候选生成进行比较。模型不只是把
Top-K
段落全部拼在一起，而是根据相关性、支持度和效用等信号，对不同候选片段进行评价。

论文进一步使用 segment-level beam search（片段级束搜索），将反思 Token
的概率组合成片段评分，以便根据不同任务偏好调整检索频率、事实支持和回答完整性之间的权衡。

**注意**：这不是"把四个标签简单加权后就能得到绝对正确答案"。它是论文中训练得到的反思信号与特定解码策略的组合；具体评分权重和解码行为需要结合论文实现理解。

## 4. Self-RAG 如何训练

经典 Self-RAG 不是只在 Prompt
中增加一句"请检查自己的答案"。论文训练流程包含 Critic 和 Generator
两个阶段。

![Self-RAG 训练数据与模型训练流程](/media/rag-study/diagram-22.svg)

### 4.1 Critic 数据构建

-   准备原始任务输入和输出样本。
-   使用 GPT-4 等强模型按不同反思信号的定义生成监督标签。
-   将不同类别的反思标签整理为 Critic 的监督训练数据。

论文说明，人工逐条标注成本较高，因此使用 GPT-4
生成反思标签，再将这些判断能力蒸馏到内部 Critic 模型中。

### 4.2 Critic 模型训练

Critic 以预训练语言模型初始化，通过条件语言建模目标学习预测反思
Token。它负责对段落相关性、生成支持度和回答效用等内容产生标签。

### 4.3 Generator 训练数据构建

使用 Retriever 和训练好的 Critic 处理原始任务样本：

1.  判断是否需要检索。
2.  必要时检索相关段落。
3.  对检索段落生成 IsRel 标签。
4.  对生成片段产生 IsSup 标签。
5.  对整体输出产生 IsUse 标签。
6.  将普通文本、检索段落和反思 Token 组织成 Generator 的训练样本。

### 4.4 Generator 模型训练

Generator 使用扩展后的词表，把普通文本和反思 Token 一起作为下一 Token
预测目标进行训练。

这一步的关键是：模型学会在正常生成文本的同时生成反思 Token。推理阶段由
Generator 自己预测这些信号，不需要每次都再部署一个独立 Critic
来给它打标签。

## 5. Self-RAG 与 RAGAS 外部评估的区别

原始资料 17.7.3.4 提出用 RAGAS 指标近似承担部分 Self-RAG
的评价功能。这个思路可以作为工程工作流，但必须区分"功能近似"和"原论文机制"。

| Self-RAG 信号 | RAGAS / 外部评估的近似方式 | 关键边界 |
| --- | --- | --- |
| Retrieve | 规则或 LLM 判断是否需要检索 | RAGAS 没有与 Retrieve 完全对应的通用指标 |
| IsRel | Context Relevance、Context Precision 等 | 评估器输入、参考数据和定义依指标版本而异 |
| IsSup | Faithfulness | 关注答案是否受上下文支持，不证明上下文本身真实 |
| IsUse | Answer Relevancy；有参考答案时可辅助使用 Answer Correctness | 相关性不等于事实正确性，也不等同于论文中的 IsUse |

### 5.1 两种实现方式不要混为一谈

**经典 Self-RAG：模型内生的反思机制**

-   通过训练数据和 Reflection Tokens 微调 Generator。
-   模型在推理时自行产生 Retrieve、IsRel、IsSup、IsUse 等信号。
-   反思信号参与候选生成和解码选择。

**借鉴 Self-RAG 思想的外部评估工作流**

-   先运行普通 RAG。
-   再调用外部 Judge 或 RAGAS 评估上下文与答案。
-   根据评估结果决定过滤噪声、重新检索、重新生成或拒答。

后者不需要训练 Reflection
Tokens，但会额外增加评估调用、延迟和成本。仅仅离线运行 RAGAS
评测，更不能称为"实现了在线 Self-RAG"。

## 6. Self-RAG 的优势、成本与边界

| 维度 | 价值 | 代价或限制 |
| --- | --- | --- |
| 按需检索 | 避免所有问题都固定检索 | 需要模型学会判断何时检索 |
| 证据相关性评价 | 减少无关段落直接进入生成 | IsRel 仍是模型判断，可能误判 |
| 生成支持度评价 | 显式检查生成片段与证据关系 | 自评不等于独立事实核验 |
| 效用评价 | 可以按任务偏好调整输出选择 | 效用信号需要定义和监督数据 |
| 片段级解码 | 可结合反思 Token 概率做候选排序 | 推理与解码逻辑更复杂 |
| 训练适配 | 将反思能力融入 Generator | 需要 Critic 标注、数据构建和模型微调 |

### 6.1 不能过度推断的地方

-   Self-RAG 的自省信号是模型预测结果，不是形式化证明。
-   IsSup 高不能证明来源内容真实，只表示模型认为输出受到给定段落支持。
-   IsUse 高不能代替业务验收标准。
-   RAGAS 的 Faithfulness 与 Self-RAG 的 IsSup
    有功能相似性，但并非同一个指标或同一种训练机制。
-   Self-RAG
    是一种有特定训练和推理设计的框架，不能把所有"检索后再让模型反思"的流程都称为经典
    Self-RAG。

## 7. 什么时候值得考虑 Self-RAG

可以优先评估的情况：

-   请求中既有需要外部事实的任务，也有不需要检索的任务。
-   固定 Top-K 检索容易引入大量无关上下文。
-   需要对生成片段的证据支持度进行显式评价。
-   能够构建有质量的反思标签和训练数据，并承担模型适配成本。

不宜仅为"增加一个高级 RAG
名词"而采用。若当前系统只需要在生成后做简单质量检查，外部评估器或确定性规则可能更简单；如果没有足够训练数据和模型适配能力，经典
Self-RAG 的训练路径未必合适。

## 8. 本章小结

-   Self-RAG 的核心是按需检索和细粒度自反思，不是固定 RAG
    后多跑一次评测。
-   四类信号分别回答是否检索、证据是否相关、输出是否受支持、回答是否有用。
-   Critic 负责产生训练反思标签，Generator 学习普通文本与反思 Token
    的联合生成；推理时由 Generator 自己预测反思信号。
-   RAGAS 可以承担部分外部评估功能，但只是近似映射，不等于经典
    Self-RAG。
-   自反思信号仍可能出错，必须通过独立评测、可信来源和必要的人工核验建立质量边界。

------------------------------------------------------------------------

## 参考资料

1.  Asai et al., *Self-RAG: Learning to Retrieve, Generate, and Critique
    through
    Self-Reflection*，arXiv:2310.11511：<https://arxiv.org/abs/2310.11511>
2.  ICLR 2024 论文页面：<https://openreview.net/forum?id=hSyW5go0v8>
3.  作者官方实现与训练说明：<https://github.com/AkariAsai/self-rag>
4.  Ragas Available
    Metrics：<https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/>

------------------------------------------------------------------------

**关联知识节点**：K134\
**关联面试问答**：Q072

## 关联阅读与面试问答

- [第六章｜RAGAS 与 RAG 质量评测：从单项指标到实验闭环](#/doc/rag-evaluation-diagnostics)
- [第八章｜RAG 安全与知识库污染](#/doc/rag-knowledge-base-security)
- [如何保证 RAG 答案有证据支撑，并防止检索内容误导模型？](#/doc/q-rag-evidence-integrity)
- [如何设计 RAG 评测体系，并定位检索与生成阶段的问题？](#/doc/q-interview-082)
