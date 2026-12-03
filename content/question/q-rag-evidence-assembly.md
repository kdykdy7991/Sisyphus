{"id":"q-rag-evidence-assembly","title":"RAG 召回多段文本后，如何组装高质量的证据上下文？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：RAG 召回多段文本后，如何组装高质量的证据上下文？","tags":["RAG","检索"],"related":["rag-reranking","rag-chunking"],"stage":"工程实践","source":"外部面经 25 第 364 题、技术知识库 K125/K128/K129；用户提供的第九批面经审核稿","status":"initial","factStatus":"通用原理","parent":"q-rag-rerank","updatedAt":"2026-12-03T07:12:33.000Z"}

## 参考回答
我不会直接将 Top-K 文本拼接给模型，因为其中可能有重复片段、过时版本、上下文残缺、同源证据挤占其他事实，以及超过 Token 预算的问题。先按权限和版本筛选，再按 Chunk ID 和原文跨度去重；对命中但条件不完整的片段动态扩展相邻块或父章节。根据问题需要覆盖不同证据维度，在预算内选择相关且互补的内容，保留来源、页码和引用 ID，必要时呈现冲突而不是用排序分数消除冲突。

组装器与 Reranker 的职责不同：Reranker 判断单个候选与查询的相关性，组装器判断多个候选组合后是否能支持完整任务。评测应看最终输入模型的证据覆盖率、重复率、正确率和 Token 成本。

## 深入理解
![从候选集合到证据包](/media/batch09-evidence-assembly.svg)

### 3.1 处理同一文档的多个候选
同源并不等于冗余。A 页写适用条件，B 页写操作步骤，两者均必要；两个窗口的相同文本则可以按 offset 合并。不同文档逐字复制同一内容也不能算两份独立佐证。先按 (version_id, start, end) 合并重叠跨度，再使用来源指纹或语义相似判断重复，但保留证据语义、来源时间与关键字段。对独立来源设置多样性策略而非硬性“每个文档只允许一块”。

### 3.2 预算内选择的具体过程
假设模型允许本次证据 1,200 tokens：
| 候选 | 相关性 | Token | 内容 |
|---|---:|---:|---|
| A | 0.96 | 500 | E17 故障步骤 |
| B | 0.94 | 480 | A 的重叠窗口 |
| C | 0.90 | 360 | E17 适用条件 |
| D | 0.87 | 280 | 告警现场日志 |

直接取 A+B+C 需要 1,340 tokens，且重复；选 A+C+D 为 1,140 tokens，覆盖步骤、条件及现场状态。示意分数不是 Cross-Encoder 通用概率。

可以使用 MMR（Maximal Marginal Relevance，最大边际相关性）：对未选候选 d，计算 `λ rel(q,d) − (1−λ) max_{s∈S} sim(d,s)`；λ 越大越重视相关性，越小越重视多样性。应对齐分数尺度；MMR 不能自动保证多跳证据齐全，还需必需证据槽位或覆盖约束。

```python
candidates = authorize_and_filter_version(retrieved)
candidates = merge_overlapping_spans(candidates)
candidates = expand_needed_neighbors(candidates, max_extra_tokens=300)
candidates = reauthorize(candidates)
selected = cover_required_evidence(candidates, budget)
while remaining_budget(selected) > 0:
    eligible = [c for c in candidates if c not in selected and fits(c, selected)]
    d = best_marginal_gain_per_token(eligible, selected)
    if not d: break
    selected.append(d)
return pack_with_citation_ids(selected)
```
这是贪心设计示意，实际实现还应处理证据重叠和边际收益不为正的情况；预留系统指令、工具定义、用户输入和输出预算，不能只测 Chunk 长度。

### 3.3 证据呈现
将原始查询、关键业务约束放在可信指令区域，候选文本作为数据区域，按逻辑主题与原文顺序组织（不是简单按相关性倒序）。每条证据包含 `evidence_id, doc_version, page, span, excerpt, retrieved_at`。对时间与版本矛盾明确标注；找不到必要证据时主动输出缺失项，而不是填补模型推测。若做摘要，关键数字、条件、否定词应逐条回指原文。引用格式如 `[E03]` 只允许从实际证据集合选择。

## 项目实践
你的告警研判报告已经重视证据和来源引用。现有混合召回可作为组装器上游；MMR、邻块扩展及覆盖优化属于可选设计，不宣称已经实装。与 Agent 历史折叠不同，本题面向一次 RAG 查询的外部知识选择。

## 可能追问
- **为什么不是 Top-K 越大越好？** 重复和干扰可能降低生成质量，增加 prefill、成本；应测最终证据覆盖和正确率。
- **相邻块什么时候扩展？** 缺少前提、表头、指代或步骤连续性时扩展，限制同章节、同版本和预算；不能跨权限。
- **怎么处理来源冲突？** 优先核验来源权威性、时间、适用型号和现场数据；保留冲突及未确认状态。

## 参考来源
- [Azure RAG 信息检索与排序](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval)
- [MMR 原始论文](https://doi.org/10.1145/290941.291025)
