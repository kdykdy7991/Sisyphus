{"id":"q-interview-082","title":"如何设计 RAG 评测体系，并定位检索与生成阶段的问题？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：如何设计 RAG 评测体系，并定位检索与生成阶段的问题？","tags":["RAG"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:12:33.000Z","source":"用户提供的第九批面经审核稿"}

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
