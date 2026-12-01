{"id": "q-rag-cross-chunk", "title": "命中的片段缺少上文条件，直接增加分块重叠够吗？", "type": "question", "category": "RAG 与知识检索", "date": "2026-12-01", "summary": "区分建库重叠与在线邻块或父块回取。", "tags": ["RAG", "检索"], "related": ["rag-chunking", "rag-reranking"], "stage": "方案改进", "source": "原问答 Q060/Q063、K125/K128", "status": "initial", "factStatus": "通用原理", "parent": "q-rag-chunk-strategy"}

## 参考回答

如果是相邻句子偶尔被切开，小幅重叠能减少这类遗漏，但它会让相同内容重复占据候选。条件经常写在同章节前面时，我会保留块序号和父段 ID，由小块负责匹配，命中后按文档版本回取邻块或父段，再去重并限制总长度。条件来自另一篇文档时，则要独立检索那条证据。验证时看完整条件是否真正进入上下文，以及为此多花了多少 Token。
