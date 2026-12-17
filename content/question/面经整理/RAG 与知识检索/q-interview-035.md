{"id":"q-interview-035","title":"如何通过混合检索、排序融合和评测提升 RAG 的检索质量？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第八批面经整理：如何通过混合检索、排序融合和评测提升 RAG 的检索质量？","tags":["RAG"],"related":["q-rag-project-retrieval","q-rag-dense-gate"],"stage":"方案改进","status":"initial","updatedAt":"2026-12-17T07:49:09.239Z","source":"用户提供的第八批面经审核稿"}

## 参考回答
我们的知识检索采用 BM25 和稠密向量两路召回，再用 RRF 做排序融合，并保留来源与证据引用。BM25 对设备型号、错误码等精确术语较敏感，而向量检索适合语义表达不同但含义相关的问题，两者互补。RRF 根据候选在各路结果中的排名计算融合分数，不要求直接比较不同检索器的原始分数。

优化时我会按失败阶段定位：文档没入库、切分不合理、候选召回不足、排序靠后、证据没有进入模型，或者模型没正确使用证据。不是一味提高 Top-K 或添加更多模块。可分别对比 BM25、向量、混合召回，在固定数据和生成模型下测 Recall@K、MRR、nDCG、答案正确率、引用支持率和 P95 延迟；如重排有价值，再独立评估 reranker，不能把尚未使用的组件写成项目事实。

## 深入理解：从查询到证据
![双路召回与融合](/media/batch08-hybrid-retrieval.svg)

### 3.1 BM25 为什么适合精确术语？
BM25 是基于词项匹配的相关性评分，不是语义向量。常见公式为：

$$score(q,d)=\sum_{t\in q} IDF(t)\frac{f(t,d)(k_1+1)}{f(t,d)+k_1(1-b+b|d|/avgdl)}$$

词频收益逐渐饱和，文档长度归一化降低长文档自然占优的现象。IDF 使较罕见的术语更有区分度。k1 控制词频饱和，b 控制长度归一化程度；实际分词器、同义词及字段权重会影响效果。例如“GNSS E17”需要正确处理型号、连字符和大小写。向量检索则把查询和 chunk 编码到兼容的向量空间，以余弦、内积或 L2 搜索相似候选，对同义表达有优势，但不保证精确编号匹配。

### 3.2 RRF 怎样计算？

$$RRF(d)=\sum_{i:d\in L_i}\frac{1}{k+r_i(d)}$$

其中 r 从 1 开始，k 为平滑常数（不是 Top-K）。未出现在某一路的候选贡献为 0。假设 BM25 返回 A,B,C，向量返回 C,D,A，k=60：

| 候选 | BM25 rank | Dense rank | RRF |
|---|---:|---:|---:|
| A | 1 | 3 | 0.03227 |
| C | 3 | 1 | 0.03227 |
| B | 2 | — | 0.01613 |
| D | — | 2 | 0.01613 |

A、C 并列，需要稳定的二级排序规则或重排。RRF 不使用原始相关性分数，不代表校准后的置信度。它依赖候选深度与各路质量；两路都没有召回正确文档，融合无法补救；无关候选也可能因多路共现得高分。对业务精确 ID 可以增加确定性过滤/精确检索路径，而非依赖融合碰巧排名靠前。

```python
def hybrid(query, scope, k=60, depth=40, output_k=8):
    lists = parallel_search(query, scope, depth)  # 两路均执行 ACL 与版本过滤
    scores, records = {}, {}
    for result_list in lists:
        seen = set()
        for rank, item in enumerate(result_list, 1):
            key = (item.doc_id, item.revision, item.chunk_id)
            if key in seen:
                continue
            seen.add(key)
            scores[key] = scores.get(key, 0.0) + 1/(k + rank)
            records[key] = item
    ranked = sorted(scores, key=lambda x: (-scores[x], x))
    return verify_authorized_and_current([records[x] for x in ranked])[:output_k]
```

以上是融合示意；生产还应处理查询超时、单路退化、补召回、限流、版本一致性、去重及异常返回。合并键应使用规范化 chunk 身份，避免将不同来源的独立证据混同。

### 3.3 其他优化应该放在哪一层？

| 问题 | 可能优化 | 代价/边界 |
|---|---|---|
| 手册解析错误或表格丢失 | 结构化解析、保留章节与表格信息 | 解析和索引成本 |
| chunk 语义不完整 | 按章节、段落切分，必要重叠 | 过大降低定位精度，过小缺语境 |
| 用户表达与文档术语不同 | query rewrite、同义词、多查询 | 额外模型开销及语义漂移 |
| 相关候选排名靠后 | cross-encoder reranker | 对候选逐对评分，增加延迟 |
| 正确证据太长 | 压缩、按需回读、去冗余 | 保留引用与冲突事实 |
| 答案不忠于证据 | 指令、引用校验、拒答 | 格式正确不代表事实正确 |

Reranker 将 query 与候选一起编码评分（与独立 embedding 的 bi-encoder 区分），通常只作用于有限候选；本项目预留了重排接口，当前未启用。

### 3.4 如何评测与定位收益？
![检索评测分层与消融](/media/batch08-rag-eval.svg)

对同一批真实问题建立相关文档/chunk 标注（按设备术语、语义问法、多证据问题等分层），冻结语料和模型版本，采用 BM25-only、Dense-only、Hybrid-RRF 对照；有重排实验时再加入 Hybrid+rerank。保持最终上下文预算相近，记录各阶段时间。检索指标：Recall@K=前 K 找到的相关文档数/全部标注相关文档数；MRR=首个相关结果排名倒数的均值，无相关结果计 0；nDCG 比较按位置折损的分级相关性与理想排序；必要时分别评价文档级和 chunk 级，避免一个文档切成多个块导致重复计数。

端到端还测答案事实正确性、引用是否真正支持结论、无答案拒答、P50/P95 延迟及 Token。例：标注 A、C、E 三个相关文档，前四返回 A、C、B、D，Recall@4=2/3，Precision@4=1/2，首个相关在第一位 RR=1；MRR 很高并不说明多证据已经找齐。使用 oracle context 评估检索瓶颈，检查混合召回是否真的改善困难样本。以上数字是教学示例，不是项目收益。

## 项目实践
项目用 BM25 和向量双路召回，按知识库配置最低相似度，RRF 双路等权融合，平滑参数为 60。实际调整的是[候选准入阈值](#/doc/q-rag-project-retrieval)。启用后，BM25 结果也必须命中通过阈值的 Dense 片段 ID。排查[关键词漏召回](#/doc/q-rag-dense-gate)时，先检查融合输入，再分析下面的排名截断案例。

## 可能追问
**Q：为什么不直接把 BM25 分数和 cosine 相加？** 分数尺度和分布不同，需要归一化/校准及权重验证；RRF 用排名避免直接混合原始量纲，但会损失分数强度信息。

**Q：提高 Top-K 为什么不一定更好？** 召回可能增加，但无关上下文、Token 和生成干扰也会增加；需要测最终证据覆盖与正确率。

**Q：混合检索一定优于单路吗？** 不一定。若一路噪声很大或精确匹配已经足够，融合可能降低排序；按查询类型评估，并保留简单基线。

## 参考来源
- [Elastic RRF 公式与示例](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion)
- [Elastic Hybrid Search](https://www.elastic.co/docs/solutions/search/hybrid-search)
- [OpenSearch RRF](https://docs.opensearch.org/latest/vector-search/ai-search/hybrid-search/rrf/)

## 补充追问

### BM25 的稀疏表示与倒排索引
如果词表是 {接收机, 电压, E17, E71}，文档“接收机 电压 E17”可用词频向量 (1,1,1,0) 示意。实际 BM25 用倒排表 term→(doc_id, tf) 和文档长度、DF 等统计量计算相关性，并不必物理存储 |V| 维向量。BM25 的长度归一化与 IDF 使它不是简单稀疏余弦；稠密 Embedding 的维度是模型规定的 d，与词表大小无关。检索时按领域分词保留错误码和版本号。

### BM25 第一的错误码为什么会掉出 RRF Top-K？
假设 k=60，精确结果 A 仅出现在 BM25 第 1 名：1/61≈0.01639。B 在 BM25 第 2 名及 Dense 第 1 名：1/62+1/61≈0.03252。C 在两路第 3 名：2/63≈0.03175。若最终只保留 Top-2，则 A 被截断。这不是 BM25 没召回，而是融合目标偏向跨路一致性。
可通过 (1) 保护经过元数据/词项校验的精确命中进入候选；(2) 扩大各路候选和融合后的 K；(3) 对明确错误码查询提高 lexical 权重；(4) Cross-Encoder 精排并保留必需证据槽位。不要将所有 BM25 第一名无条件提升为最终答案，精确词项也可能出现在不适用版本。

### 查询与评测
查询改写见 [q-interview-113-2](#/doc/q-interview-113-2)；文档分块见 [q-rag-chunk-strategy](#/doc/q-rag-chunk-strategy)；精排见 [q-rag-rerank](#/doc/q-rag-rerank)；证据组装见 [q-rag-evidence-assembly](#/doc/q-rag-evidence-assembly)。优化先判定错误发生于入库、召回、融合截断、精排、证据组装还是生成，再做固定其余配置的消融。RRF 公式和现有项目实现保留原题正文。
