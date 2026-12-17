{"id":"q-rag-rerank","title":"为什么 RAG 通常先召回再使用 Cross-Encoder 重排？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：为什么 RAG 通常先召回再使用 Cross-Encoder 重排？","tags":["RAG","检索"],"related":["rag-reranking","rag-hybrid-rrf","q-rag-project-reranker"],"stage":"核心原理","source":"技术知识库 K127/K129，原问答 Q182 通用部分；用户提供的第九批面经审核稿","status":"initial","factStatus":"通用原理","followups":["q-rag-evidence-assembly"],"updatedAt":"2026-12-17T07:49:09.239Z"}

## 参考回答
Bi-Encoder 分别编码 query 和文档，文档向量可提前计算并建立索引，在线只需编码 query，再用向量相似度快速召回，适合大规模搜索。Cross-Encoder 将 query 与候选文本联合输入模型，让两者 token 进行交互，能够更细致地判断否定、条件、术语及上下文关系，但必须对每个候选重新推理，不能直接为整个文档库预计算一个通用相关性分数。

因此通常先通过 BM25、向量检索等获取高召回候选，必要时用 RRF 融合，再对有限候选做 Cross-Encoder 精排，最后按相关性、证据覆盖和预算组装。Reranker 只能重新排序已有候选，无法找回没有进入候选集的证据。实际选择候选 K 和精排模型时，要对比 Recall@K、nDCG、最终正确率、P95 延迟与单位任务成本。

## 深入理解
![双编码器与交叉编码器的计算区别](/media/batch09-rerank-encoders.svg)

### 3.1 为什么 Cross-Encoder 更细致？
Bi-Encoder 将整段文本压缩为一个向量，query 和 document 的表示独立计算；相似度函数通常较简单。Cross-Encoder 输入 `[query tokens; separator; document tokens]`（格式由模型决定），联合 Transformer 处理 token 间关系，通过分类头、回归头或特定生成式相关性输出得到分数。常见训练是用正/负 query-document 对做二分类或排序学习。部分 Reranker 采用 decoder 结构与特定 token logits，不应将所有模型描述成固定 CLS 分类头。

例如查询“E17 告警时是否允许远程重启”，候选 A 是“E17 供电异常，禁止直接重启”，B 是“E71 告警可远程重启”。向量召回可能都很接近；Cross-Encoder 可能更好地区分具体编号和否定词，但不保证一定正确，精确编号仍可用规则保护。

### 3.2 计算开销
假设库有 100 万 Chunk，768 维向量。Flat 精确内积约需 7.68 亿个标量乘加（忽略其他开销），ANN 可减少被比较的候选。Cross-Encoder 对全库则需 100 万次 pair 打分，远重于简单向量内积。先召回 60 个候选，再批量打分 60 对，规模降低约 16,667 倍的 pair 数（不是实际延迟倍率）。Transformer 的全注意力计算对序列长度大致二次增长，实际内核、架构、batching 和输入长度都会影响延迟。

![候选数量与各阶段搜索范围](/media/batch09-rerank-funnel.svg)

```python
lex = bm25(query, k=80, filters=acl)
sem = dense(query, k=80, filters=acl)
union = rrf([lex, sem])
candidates = protect_exact_matches(union, lex, limit=60)
pairs = [(query, c.text) for c in candidates]
scores = reranker.predict(pairs, batch_size=16)
ranked = sorted(zip(candidates, scores), key=lambda x:x[1], reverse=True)
return assemble_evidence(ranked, token_budget=1800)
```
数字仅用于说明，实际需测量。输入超长时按模型最大长度截断可能丢失重要条件；可以按子块打分、保留父上下文，或针对长候选分段打分再合并，避免默认只保留前部。

### 3.3 分数与阈值
余弦相似度、BM25、RRF、Cross-Encoder logits 不在同一个尺度。Reranker 的分数不是天然校准概率，即使经过 sigmoid 也不一定等于真实相关概率。对有答案/无答案的业务测试集绘制 precision-recall 曲线，依据漏召回与误引证代价选择阈值；必要时校准，保留未知分支。RRF 用名次融合多路结果，Cross-Encoder 重新理解 query-document pair，两者不能混为一谈。

## 项目实践
项目支持可选重排，当前部署未启用。若必要证据在准入时被排除，重排无法恢复它。只有候选池已经覆盖证据，才适合评估排序改善能否抵消额外推理成本。详见[为什么没有部署 Reranker](#/doc/q-rag-project-reranker)。

## 可能追问
- **精排为什么不能提高召回上限？** 给定候选集合，未召回的证据无法通过排序出现；但较小 Top-K 内的 Recall 可以提高。
- **精排失败怎么办？** 在剩余时间允许时退回融合排序，标记降级；高风险任务若证据不足则拒绝输出确定结论。
- **什么时候不需要精排？** 结构化精确查询、候选少、基础检索足够好或严格低延迟时；以实验判断。

## 参考来源
- [Sentence Transformers：Retrieve & Re-Rank](https://www.sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html)
- [Sentence Transformers：模型用法](https://www.sbert.net/docs/sentence_transformer/usage/usage.html)
