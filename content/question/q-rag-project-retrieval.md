{"id":"q-rag-project-retrieval","title":"你们项目中的 RAG 检索是如何实现的？做过哪些优化？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"以故障码和自然语言查询为例，说明双路召回、集合级准入和 RRF 等权融合。","tags":["RAG","混合检索","RRF"],"related":["archive-rag-system","archive-satellite-agent","q-interview-035","q-pred-dual-recall","q-rag-dense-gate","q-rag-project-reranker"],"stage":"个人项目","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","followups":["q-rag-gate-vs-rrf","q-rag-gate-selection"],"updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

我们的工单里既有设备型号、故障码，也有“终端回传断断续续”这样的描述。所以我们同时用 BM25 匹配关键词，用 Embedding 和余弦相似度找到语义接近的片段。两路分数的尺度不同，我们用 RRF 按名次等权融合，把排在前面的证据和来源交给 Agent。

实际调的是**哪些片段能参加融合**。阈值过低时会带入只有主题相似、无法解释当前故障的内容，过高又会丢掉有效证据。我们按知识库配置最低相似度，项目中有 0.50 和 0.53 两种取值，`skdy-common` 用 0.53。RRF 的平滑参数一直用 60。

## 一次查询怎样返回证据

```mermaid
flowchart TD
  Q[工单查询] --> D[Dense 向量检索]
  Q --> S[BM25 关键词检索]
  D --> A["余弦相似度 ≥ 0.53 的片段 ID"]
  S --> B[只保留允许的片段 ID]
  A --> B
  A --> F[双路等权 RRF]
  B --> F
  F --> T[返回 Top-K 片段及来源]
```

图示为 `skdy-common` 的双路正常路径。Dense 无合格片段时直接返回空，只有 Dense 有合格结果时直接使用该路结果。

| 配置 | 项目取值 | 影响 |
| --- | --- | --- |
| `dense_min_similarity` | 0.50 或 0.53 | 决定允许进入融合的片段 ID |
| `rrf_k` | 60 | 平滑各路排名贡献 |
| Top-K | 按请求限制 | 决定最终返回多少条 |

定位问题时我会保留同一条查询的两路原始名次、过滤后的 ID 和最终名次。这样才能区分检索没找到、准入时被过滤和融合后排得太低。
