{"id":"q-rag-gate-vs-rrf","title":"相似度阈值和 RRF 的 k 有什么区别？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"相似度阈值决定片段能否入选，RRF 的 k 调整入选后各名次的分差。","tags":["RAG","混合检索","RRF"],"related":["archive-rag-system"],"stage":"技术对比","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","parent":"q-rag-project-retrieval","updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

相似度阈值决定片段能否入选，RRF 的 k 调整入选后各名次的分差。假设某片段在两路分别排第 1 和第 3，等权融合时得分为

$$
\frac{1}{60+1}+\frac{1}{60+3}\approx 0.03227
$$

增大 k 会缩小前后名次贡献的相对差距。已经被过滤的片段没有参排名次，调 k 无法找回它。
