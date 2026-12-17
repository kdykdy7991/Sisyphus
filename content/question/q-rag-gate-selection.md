{"id":"q-rag-gate-selection","title":"为什么 skdy-common 用 0.53？怎样选择最低相似度？","type":"question","category":"RAG 与知识检索","date":"2026-12-17","summary":"0.53 是这个知识库的实际配置，现有材料没有证明它是最优值。","tags":["RAG","混合检索","RRF"],"related":["archive-rag-system"],"stage":"实验评测","status":"initial","source":"用户提供的本地检索核查结果与项目选型说明、RAG 项目档案","parent":"q-rag-project-retrieval","updatedAt":"2026-12-17T07:48:38.007Z"}

## 参考回答

0.53 是这个知识库的实际配置，现有材料没有证明它是最优值。它也不代表有 53% 的概率相关。

我会把查询按故障码、自然语言症状和无答案问题分组，标注必要证据，固定索引、Embedding、候选深度和 RRF。对比关闭阈值、0.50、0.53 及附近取值，分别看必要证据召回率、返回片段精确率和无答案误召回率。先满足关键故障的召回要求，再减少噪声，最后用独立工单复测。
