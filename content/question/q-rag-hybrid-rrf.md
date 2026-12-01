{"id": "q-rag-hybrid-rrf", "title": "BM25 和向量检索的结果怎么合并？RRF 具体怎么算？", "type": "question", "category": "RAG 与知识检索", "date": "2026-12-01", "summary": "按块 ID 合并排名贡献，区分排名融合与重排。", "tags": ["RAG", "检索"], "related": ["rag-hybrid-rrf"], "stage": "核心原理", "source": "外部面经 25 第 363 题、原问答 Q181 通用部分", "status": "initial", "factStatus": "通用原理", "followups": ["q-rag-rrf-cutoff"]}

## 参考回答

BM25 能抓住错误码或接口名，向量能覆盖同义表述，但原始分数尺度不同。RRF 用名次融合：每路第 $r$ 名贡献 $1/(k+r)$，从 1 起算，没出现的路贡献为零。用稳定块 ID 聚合，同一片段两路命中只保留一条，但两路贡献都保留。

RRF 得到统一候选顺序，需要时再让 Reranker 根据问题和证据内容重新打分。我会用标识符和语义改述两类查询做单路和混合对照，检查窗口和融合截断，而不是只看整体平均。
