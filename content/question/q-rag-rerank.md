{"id": "q-rag-rerank", "title": "为什么 RAG 通常先召回再用 Cross-Encoder 精排？", "type": "question", "category": "RAG 与知识检索", "date": "2026-12-01", "summary": "比较独立编码与查询文档联合打分，说明瓶颈在哪一层。", "tags": ["RAG", "检索"], "related": ["rag-reranking", "rag-hybrid-rrf"], "stage": "核心原理", "source": "技术知识库 K127/K129，原问答 Q182 通用部分", "status": "initial", "factStatus": "通用原理", "followups": ["q-rag-evidence-assembly"]}

## 参考回答

向量召回可以预先索引文档向量，在线只编码查询并搜索。Cross-Encoder 把查询和候选放在一起，能细看条件和上下文，但每个候选都需要在线打分。先找相对小的集合，再精排，能控制这部分延迟。

我会先确认正确证据是否进入精排。如果已进来但位置差，再看精排能否在同样的候选集里改善 MRR 或 nDCG。如果候选本身没有证据，就优先处理解析、查询和召回窗口。最终也要验证选出的片段能否支持回答。
