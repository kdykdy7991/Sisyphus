{"id":"q-rag-reranker-evaluation","title":"如何通过实验判断是否值得引入 Reranker？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"先固定每条查询的候选池、版本和返回条数，对比 RRF 原顺序与同一批候选经过重排后的顺序。","tags":["RAG","混合检索","Reranker"],"related":["archive-rag-system"],"stage":"实验评测","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","parent":"q-rag-project-reranker","updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

先固定每条查询的候选池、版本和返回条数，对比 RRF 原顺序与同一批候选经过重排后的顺序。候选池召回率是上限，重点看截断后的 Recall@K、首条相关证据的 MRR 和多级相关性的 nDCG@K。

再用同一批工单做配对回放，保持主模型、提示词和检索预算一致，比较必要证据覆盖、任务成功率、专家评审可用率、P95 耗时、峰值显存和并发吞吐。按查询类型拆分结果，若收益集中在某类复杂查询，可以只对这类请求启用。
