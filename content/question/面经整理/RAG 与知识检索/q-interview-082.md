{"id":"q-interview-082","title":"如何设计 RAG 评测体系，并定位检索与生成阶段的问题？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：如何设计 RAG 评测体系，并定位检索与生成阶段的问题？","tags":["RAG"],"related":["rag-evaluation-diagnostics","rag-self-reflective-retrieval"],"stage":"实现机制","status":"initial","updatedAt":"2026-12-05T09:54:04.328Z","source":"用户提供的第九批面经审核稿；RAG专题最终接入包_20261205.zip"}

## 参考回答
我会将评测分为数据、检索、证据、生成和服务五层。先从真实用户问题构造带标准证据和参考答案的测试集，包括精确错误码、多跳、跨页、时效性、无答案以及无权限场景。检索层测 Recall@K、MRR、nDCG；生成层评估事实正确率、答案完整性、引用支持率、拒答质量。Ragas 可以辅助测 Context Precision、Context Recall、Faithfulness 和 Response Relevancy，但自动判分本身可能有误，要用专家抽查校准。

定位问题时，我会固定生成模型和提示词，比较 BM25、向量、混合检索及可选重排。进一步给同一个生成模型直接提供标注正确的证据作为 Oracle Context（理想证据对照）：如果正常链路错误而理想证据下正确，优先检查检索与组装；如果理想证据下仍错误，则检查模型理解、提示词或业务规则。最终同时报告 P95 延迟、Token 成本和各类问题的分层表现。

## 深入理解
![评测分层和错误归因](/media/batch09-eval-layers.svg)

### 3.1 检索指标怎么计算
假设某题有 3 个标注相关 Chunk A、B、C，系统返回 `[X, A, Y, C, Z]`。
- Recall@5 = 2/3，衡量标注相关证据覆盖率。
- Precision@5 = 2/5，衡量返回结果相关比例。
- MRR（跨题平均倒数排名）：此题首个相关结果排名 2，RR=1/2；无命中记 0。
- nDCG@5 用分级相关性（如 0/1/2）和排名折扣衡量排序质量：DCG=Σ(2^rel−1)/log2(rank+1)，再除以理想排序的 IDCG。MRR 只关心首个相关结果，不适合单独评估多证据题。

注意 Chunk ID 会随分块改变，跨分块方案评测时应以原文页码/跨度或事实证据单元对齐，不能直接用旧 Chunk ID 作为新索引金标。无答案题不计入普通 Recall 分母，单独评估拒答。

### 3.2 Ragas 的指标分别衡量什么
| 指标 | 常见输入 | 解释 |
|---|---|---|
| Context Precision | 问题、召回文本、参考答案或响应（视实现） | 相关文本是否排在前面；不同实现口径不同 |
| Context Recall | 问题、召回文本、参考答案（典型 LLM 版本） | 参考答案的事实能否由检索上下文支持 |
| Faithfulness | 响应、召回文本 | 生成主张中能被上下文支持的比例 |
| Response Relevancy | 问题、响应 | 回答是否切题，不保证事实正确 |

Ragas 有多种同名或相近指标实现，固定库版本、评审模型、输入字段与参数，不把上表当成所有版本的 API 签名。Faithfulness 高也可能忠实复述错误手册；Context Recall 高不代表用户有权限看到内容。

示意样本（具体 SDK 调用以所用版本为准）：
```python
sample = {
  'user_input': 'E17 告警且电压低，应先做什么？',
  'retrieved_contexts': ['...电压低时先检查供电...'],
  'response': '先检查供电',
  'reference': '先确认供电状态，不直接重启'
}
# 对固定 testset 运行各 metric；记录 score / error / latency
# 自动判分无效或超时时标记缺失，不默认为满分
```

### 3.3 对照实验与数据口径
![Oracle Context 对照实验示意](/media/batch09-eval-oracle.svg)
| 方案 | 检索 | 生成 | 要验证什么 |
|---|---|---|---|
| A | BM25 | 固定 LLM | 精确词项基线 |
| B | Dense | 同上 | 语义召回 |
| C | Hybrid | 同上 | 融合增益 |
| D | Hybrid + 可选 Reranker | 同上 | 精排增益及延迟 |
| E | 人工金标证据 | 同上 | 理想证据下生成上限的近似估计 |

假设 100 个可回答样本，C 正确 72 个，D 正确 78 个，E 正确 90 个（纯示例）。不能据此直接断言 12 个错误全是检索问题；需要逐题配对比对正常与 Oracle 的失败、检查证据组装及提示词。可以用 bootstrap 对成对指标差值估计置信区间，记录 P95 与单位正确回答成本。评测集和调参集要分开。

## 项目实践
现有项目可将真实告警与人工研判中引用的手册/日志作为金标来源，分别评估检索工具和最终研判，不能将专家报告可用率等同于 Ragas Faithfulness。没有独立确认的 Ragas 实验数值，不应给面试官编造分数；可以提供评测设计和真实已有指标口径。

## 可能追问
- **传统检索比 RAG 慢吗？** 纯关键词计算一般不必比生成慢；应对照的是完成同一业务任务的端到端耗时、人工搜索与阅读成本、成功率，而不是偷换比较对象。
- **如何防止评审 LLM 偏差？** 盲审、固定 rubric、人工复核、不同题型分层、样本互换顺序；量化评审与专家的一致性。
- **相关答案没有引用怎么办？** 分别计算正确率和引用覆盖率；无证据支撑不算可靠回答。

## 参考来源
- [Ragas 指标目录](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/)
- [Sentence Transformers：两阶段检索](https://www.sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html)

## 专题补充 · RAG 质量怎么评估？Ragas 如何用、怎么做端到端测试？

**技术标签**：RAG 评测、Hit@K、MRR、Faithfulness、Ragas、回归门禁\
**题型标签**：评测验证、系统设计\
**关联知识**：K250、K121、K130、K251

> 来源：阶段稿 v0.2 2.6 Q05（原第 6 题）+ 3.3.4.3 Q32（同题合并）。

### 一、考察知识点

-   分层评测、独立问题与证据标注、生成忠实度、错误归因、Judge 偏差

### 二、面试回答

我会把 RAG 效果与整个 Agent
效果分开。**检索层**用有正确证据标注的真实查询评估 Hit@K、Recall@K、MRR
或
nDCG，验证设备型号、告警码、版本与自然语言故障描述能否找到正确片段；**生成层**看忠实度、答案正确性、引用是否支持结论、证据不足时的拒答行为；最后把检索失败按解析、分块、召回、排序、生成归因。

| 指标 | 回答什么问题 | 注意 |
| --- | --- | --- |
| Hit@K / Recall@K | 正确证据是否进入候选、覆盖多少 | 需标注相关片段；Hit 与 Recall 不同 |
| MRR / nDCG | 首个相关证据是否靠前、排序质量 | MRR 只看首个相关项；nDCG 可用分级相关性 |
| Faithfulness | 可验证声明是否被检索上下文支持 | **忠于错误上下文仍可能事实错误** |
| Response Relevancy | 回答是否切题 | 不等于正确 |
| Context Precision / Recall | 检索内容相关性与证据覆盖 | Ragas 有带参考/不带参考变体，按版本与输入字段确定 |
| 业务专家可用率 | 研判建议是否可接受 | 须固定 rubric、样本与分母；**不等于 RAG 指标** |

准备样本时覆盖准确告警码、自然语言现象、跨文档证据、无答案与易误匹配负例；每条走完整检索→证据组装→生成，保留输入输出与阶段耗时。Ragas
可作为自动评测组件，但**不能保证完全不需要参考数据或人工标注，Judge
本身也需校准**。每次调整 chunking、embedding、topK
都要固定版本与测试集做回归；若接入
CI，可设经过验证的质量与延迟门槛，**不能直接照搬前辈
Faithfulness≥0.7、P95≤5s**。

### 三、核心指标怎么区分

| 指标 | 主要衡量 | 关键边界 |
| --- | --- | --- |
| Context Precision | 相关 Chunk 是否排在前面 | 主要看排序；高 Precision 不代表没有漏掉其他证据 |
| Context Recall | 参考答案中的关键信息是否能从召回上下文中找到 | 需要 reference 或 reference contexts；没有参照就无法判断遗漏 |
| Faithfulness | 答案中的事实陈述是否得到检索上下文支持 | 忠于错误上下文仍可能得高分，不证明知识源真实 |
| Answer / Response Relevancy | 答案是否切题、回应用户问题 | 不等于事实正确性 |
| Answer / Factual Correctness | 答案与参考事实或参考答案是否一致 | 需要 reference；不能用 Faithfulness 替代 |
| Context Entity Recall | 关键实体是否覆盖 | 依赖参考实体或相应标注 |
| Noise Sensitivity | 无关或错误上下文是否容易误导答案 | 需结合具体版本定义与输入字段解释 |

**一个例子**：召回十段，只有两段有用且排在末尾，Recall 可能尚可但
Precision
较差；如果只召回一段很相关的材料，却漏掉回答所需的其他事实，Precision
可能高而 Recall 低。

### 四、评测集与实验如何设计

1.  以真实用户问题和专家问题为主，合成问题用于补充多跳、抽象和长尾覆盖；合成样本要抽检。
2.  每条样本尽量保存
    query、参考答案、参考证据/contexts、查询类型和权限条件；不同指标所需字段并不相同。
3.  覆盖单跳/多跳、具体事实/抽象总结、同义改写、无答案、证据不足、冲突版本、时效性、权限过滤和专业术语。
4.  固定数据集、模型、Embedding、索引、Top-K、Prompt、Judge
    模型及版本，先建立基线。
5.  一次调整一个主要变量，保留检索上下文、生成答案、指标分项、延迟与成本，使用同一测试集做回归；另留独立测试集，避免反复调参造成乐观偏差。
6.  对 Judge 与专家判断不一致的样本做人工复核，修订 Rubric
    或评测提示词。

RAGAS 能降低逐条人工评测成本，但不能完全替代人工。LLM Judge
可能受回答长度、流畅度、专业术语理解、Prompt 和模型版本影响。RAGAS v0.4
起 API 与实验组织方式有变化，实际使用要固定依赖版本、核对对应
API，不要混用不同版本的 `evaluate()` 与新式 Collections-Based Metrics
用法。

### 五、延伸追问

-   **Context Precision 和 Context Recall 有什么区别？** Precision
    关注相关证据的排序位置；Recall 关注参考答案需要的证据是否找全。
-   **Faithfulness 和 Answer Relevancy 能代表答案正确吗？**
    不能。前者检查答案是否受上下文支持，后者检查是否切题；二者都不能证明上下文真实，事实正确性需要参考事实或专家复核。
-   **没有参考答案能计算 Context Recall 吗？** 缺少 reference 或
    reference
    contexts，就没有判断"漏掉什么"的基准，不能把无参考评测等同于 Context
    Recall。
-   **RAGAS 能完全自动评测吗？** 不能。Judge
    需要人工标注样本校准，关键业务仍需人工抽检。
-   **为什么要留出测试集？**
    如果反复用同一测试集调参，最终分数会偏乐观。
-   **RAGAS 总分能作为上线门槛吗？**
    不建议只看总分；应结合关键分项、业务 Rubric、失败样本、延迟和成本。
-   **业务专家可用率能当检索命中率吗？**
    不能，判定对象与分母不同；它是业务验收指标，不是 Recall@K 或 Hit@K。

**状态**：已整理（RAGAS
接入、版本与项目侧具体评测实现仍以源码和实测为准）。

## 关联专题资料

- [第六章｜RAGAS 与 RAG 质量评测：从单项指标到实验闭环](#/doc/rag-evaluation-diagnostics)
- [第七章｜Self-RAG 与自反思检索](#/doc/rag-self-reflective-retrieval)
