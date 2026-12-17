{"id":"q-rag-rrf-vs-reranker","title":"RRF 能替代 Reranker 吗？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"RRF 按各路名次汇总支持度，Cross-Encoder 直接读取查询和候选文本来判断相关性。","tags":["RAG","混合检索","Reranker"],"related":["archive-rag-system"],"stage":"技术对比","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","parent":"q-rag-project-reranker","updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

RRF 按各路名次汇总支持度，Cross-Encoder 直接读取查询和候选文本来判断相关性。例如两个片段都命中了同一个故障码，其中一个只适用于旧固件。RRF 只能利用已有排名，重排模型有机会结合问题中的版本条件区分它们。明确的版本限制仍应由元数据过滤保证。
