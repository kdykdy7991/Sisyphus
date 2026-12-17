{"id":"q-rag-bm25-hit-filtered","title":"BM25 已精确命中，怎么确认是准入过滤造成的漏召回？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"先对齐知识库、索引版本和片段 ID，同一文档的不同片段不能算作同一次命中。","tags":["RAG","混合检索","召回过滤"],"related":["archive-rag-system"],"stage":"异常与边界","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","parent":"q-rag-dense-gate","updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

先对齐知识库、索引版本和片段 ID，同一文档的不同片段不能算作同一次命中。比较 BM25 原始列表、Dense 原始列表、达标 ID 集合和融合输入。如果 BM25 有该 ID、允许集合没有、融合输入也没有，就能定位到准入环节。再查 Dense 返回深度、相似度和失败事件，区分未入围、低分和检索异常。
