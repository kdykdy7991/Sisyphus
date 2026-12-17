{"id":"q-rag-project-reranker","title":"你们为什么没有引入 Reranker？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"结合 48 GB 显存、迭代检索和候选缺失问题，解释独立重排模型的引入条件。","tags":["RAG","混合检索","Reranker"],"related":["q-rag-project-retrieval","q-rag-dense-gate","q-rag-rerank","q-rag-agentic-vs-traditional","archive-rag-system"],"stage":"技术选型","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","followups":["q-rag-rrf-vs-reranker","q-rag-reranker-evaluation"],"updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

我们保留了重排接口，当前部署用 `rerank.backend=none`。本地只有 48 GB 显存，优先保障主模型的长上下文和并发。额外部署 Cross-Encoder 还要为每个查询和候选片段做联合评分，多轮调查里这部分开销会反复发生。

业务上，BM25 能匹配设备型号和错误码，向量检索能覆盖不同说法的故障现象，RRF 负责融合。Agent 还可以先按症状检索，查到日志中的具体错误码后，再带着型号和版本查维修手册。这样有机会补回第一次遗漏的证据，但也会增加调用次数。

我会先区分**证据没进候选集**和**证据进来了却排得太低**。前者加重排也救不回来。后者如果频繁影响工单初判，就值得用同一批候选测试重排。现有评测没有给出独立重排模型的业务增益，不能据此断言 RRF 已经足够好。

## 不增加模型时怎么改进

先检查文档切分是否拆散了错误码和处置步骤，再看查询是否保留设备标识、准入是否误删证据。对已召回的片段，还可检查重复内容是否占满上下文。每次只改变一个环节，避免把改写、过滤和排序的收益混在一起。
