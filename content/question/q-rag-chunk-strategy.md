{"id": "q-rag-chunk-strategy", "title": "技术文档做 RAG 时，你怎么选分块策略和 Chunk Size？", "type": "question", "category": "RAG 与知识检索", "date": "2026-12-01", "summary": "用证据粒度和实测对比决定切法与长度。", "tags": ["RAG", "检索"], "related": ["rag-chunking"], "stage": "技术选型", "source": "原问答 Q058–Q060、Q063、Q067，外部面经 25 第 362 题", "status": "initial", "factStatus": "通用原理", "followups": ["q-rag-cross-chunk"]}

## 参考回答

我会先看查询要找的是一个字段、一条带条件的操作，还是一整段解释。技术文档通常先保留标题路径、表格和代码块，再对过长章节按段落、句子递归切分。FAQ 可以直接用一问一答做检索单元。长度限制以实际 Embedding tokenizer 和生成预算衡量。

我会拿同一批查询和原文证据对比几组粒度。小块定位准但容易丢条件，大块更完整却可能混入无关主题。如果正确块排在前面但缺上半段条件，就试邻块或父块回取。如果正确块都没被召回，要先看解析、切分和检索表示。最后一起看证据覆盖、重复率、Token 和延迟。
