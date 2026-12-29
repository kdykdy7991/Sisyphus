{"id":"q-coding-bm25-retrieval","title":"如何手写 BM25 检索算法？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 BM25 检索：用 TF 饱和函数限制词频收益、Robertson IDF 衡量稀有词权重、长度归一化修正长文档优势；初始化时一次统计词频与 df，查询时累加各查询词得分并排序，附手算例子与中文分词、倒排索引等面试追问。","tags":["手撕算法","AI 工程","TF","IDF","长度归一化"],"related":["q-tool-search-bm25","q-coding-rrf-rank-fusion","rag-hybrid-rrf"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 61 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（构建语料统计，对查询词计算 BM25 分数并排序）取自原题面；IDF 采用 Robertson BM25 变体（与 Lucene BM25 一致）。","updatedAt":"2026-12-29T05:18:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-bm25-retrieval`
- **对应原题**：无，工程实现题
- **考点**：TF、IDF、长度归一化
- **优先级**：S
- **练习要求**：构建语料统计，对查询词计算 BM25 分数并排序
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/17_hybrid_search_and_rerank.py)

### 题目描述

实现一个 `BM25` 类：

- 初始化传入语料 `docs`（字符串列表）和参数 `k1=1.5`、`b=0.75`，构建词频、文档频率（DF）等统计；
- 提供 `score_one(query, idx)` 返回查询 `query` 对第 `idx` 篇文档的 BM25 分数；
- 提供 `search(query, top_k=5)` 返回分数最高的前 `top_k` 篇文档的 `(下标, 分数)` 列表，按分数降序排列。

约定分词方式为**转小写后按空白切分**（英文、空格分词文本直接可用；中文需先分词或做字 n-gram，见追问 1）。文档中没出现的查询词贡献 0 分，`top_k <= 0` 或语料为空时返回 `[]`。

**小语料手算示例**：语料为 `["apple banana apple", "banana cherry", "apple cherry date"]`（3 篇文档，长度分别为 3、2、3，平均长度 `avgdl = 8/3 ≈ 2.667`）。查询 `"apple"` 时，三篇文档得分约为 **0.645、0、0.445**——第 0 篇出现了 2 次 `apple`，得分却只有第 2 篇（出现 1 次）的约 1.45 倍，这就是词频饱和的效果，下面会拆开算。

## 题目分析

### 1. BM25 在解决什么问题

给一个查询，怎样给一堆文档打分？朴素的「数词出现了几次（TF）」有三个毛病：

1. **词出现得越多越好吗？** 一篇文档把 `apple` 重复 100 次，显然不该比只写 10 次相关内容的文档强 10 倍——词频收益应该**递减饱和**。
2. **什么词都算数吗？** `the` 在每篇里都出现，区分不了文档好坏；专业术语只在少数几篇出现，一旦命中信息量很大——稀有词权重应该更高（**IDF**）。
3. **长文档天然占便宜**：一篇 1000 词的文档随便就会包含查询里的词，短文档 50 词只命中一次——应该按文档长度做**归一化惩罚**。

BM25 用一个公式把这三件事一起解决：

$$
\text{score}(q, d) = \sum_{t \in q} \text{IDF}(t) \cdot \frac{f(t, d)\,(k_1 + 1)}{f(t, d) + k_1\left(1 - b + b \cdot \frac{|d|}{\text{avgdl}}\right)}
$$

式中各符号含义：

- $f(t, d)$：词 $t$ 在文档 $d$ 中出现的次数（TF）；
- $|d|$：文档 $d$ 的词数；$\text{avgdl}$：所有文档的平均词数；
- $N$：文档总数；$df(t)$：包含词 $t$ 的文档篇数（不是总出现次数，同一篇出现 10 次也只算 1 篇）。

本题采用常用的 **Robertson IDF**（Lucene BM25 同款）：

$$
\text{IDF}(t) = \ln\left(1 + \frac{N - df(t) + 0.5}{df(t) + 0.5}\right)
$$

`ln(1 + ...)` 保证 $\text{IDF}(t) > 0$；老式写法 $\ln(N / df)$ 在词出现在超过一半文档里时会变成负数（匹配上反而扣分），面试常问这个坑。

### 2. 用上面的三篇语料手算一遍

查询 $q = \text{"apple"}$，$N = 3$，$k_1 = 1.5$，$b = 0.75$，$\text{avgdl} = 8/3$。`apple` 出现在第 0、2 篇，所以 $df = 2$：

$$
\text{IDF} = \ln\left(1 + \frac{3 - 2 + 0.5}{2 + 0.5}\right) = \ln(1.6) \approx 0.470
$$

再看分母里的长度修正因子 $k_1(1 - b + b \cdot |d|/\text{avgdl})$：

- **第 0 篇**：$|d| = 3 > \text{avgdl}$，修正因子 $= 1.5 \times (0.25 + 0.75 \times 1.125) \approx 1.641$。$f = 2$，代入得：

  $$
  0.470 \times \frac{2 \times 2.5}{2 + 1.641} = 0.470 \times \frac{5}{3.641} \approx 0.645
  $$

- **第 2 篇**：长度同为 3，修正因子同为 $1.641$，但 $f = 1$：

  $$
  0.470 \times \frac{1 \times 2.5}{1 + 1.641} = 0.470 \times \frac{2.5}{2.641} \approx 0.445
  $$

- **第 1 篇**：不含 `apple`，$f = 0$，得 0 分。

对比 0.645 和 0.445：词频从 1 翻到 2，分数只涨了约 45%；如果词频涨到 20，TF 因子 $\frac{f \cdot 2.5}{f + 1.641}$ 会逼近上限 $k_1 + 1 = 2.5$。而如果第 0 篇长度翻倍到 6（远超平均长度 2.667），分母变大，同样 $f = 2$ 得分会掉下来——这就是长度归一化在起作用。

### 3. 哪些统计在初始化时算好

词频表 `tf`（每篇文档一个 `Counter`）、文档长度 `doc_len`、`avgdl`、文档频率 `df` 和每个词的 `idf` 在**建索引时算一次存起来**，查询时只做字典查表和乘加。不要每次查询都重新扫语料统计 `df`——那样时间复杂度就退化成 $O(\text{语料总词数})$ 了。

![左侧为 TF 饱和曲线：横轴词频 f 从 0 到 12，纵轴 TF 因子迅速上升后逼近上限 k1+1=2.5，并与线性增长虚线对比；右侧三张卡片分别解释 Robertson IDF、长度归一化 b 和完整打分公式](/media/q-coding-bm25-retrieval.svg)

图 1　BM25 的三个调节因子：TF 收益递减饱和、IDF 给稀有词加权、b 控制长文档惩罚力度。

## 参考回答

```python
import math
from collections import Counter
from heapq import nlargest


class BM25:
    def __init__(self, docs, k1=1.5, b=0.75):
        self.k1 = k1
        self.b = b
        self.n_docs = len(docs)
        self.tokens = [self._tokenize(doc) for doc in docs]
        self.doc_len = [len(toks) for toks in self.tokens]
        self.avgdl = sum(self.doc_len) / self.n_docs if self.n_docs else 0.0

        # 每篇文档一个词频表，同时统计 df（多少篇文档包含该词）
        self.tf = []
        df = {}
        for toks in self.tokens:
            counts = Counter(toks)
            self.tf.append(counts)
            for term in counts:
                df[term] = df.get(term, 0) + 1

        # Robertson IDF：ln(1 + (N - df + 0.5) / (df + 0.5))，始终为正
        self.idf = {
            term: math.log(1 + (self.n_docs - freq + 0.5) / (freq + 0.5))
            for term, freq in df.items()
        }

    @staticmethod
    def _tokenize(text):
        return text.lower().split()

    def score_one(self, query, idx):
        if self.avgdl == 0:
            return 0.0

        q_terms = self._tokenize(query)
        doc_tf = self.tf[idx]
        length_norm = self.k1 * (1 - self.b + self.b * self.doc_len[idx] / self.avgdl)

        total = 0.0
        for term in q_terms:
            f = doc_tf.get(term, 0)
            if f == 0:
                continue
            tf_part = f * (self.k1 + 1) / (f + length_norm)
            total += self.idf[term] * tf_part
        return total

    def search(self, query, top_k=5):
        if top_k <= 0 or self.n_docs == 0:
            return []
        scored = [(i, self.score_one(query, i)) for i in range(self.n_docs)]
        return nlargest(top_k, scored, key=lambda item: item[1])
```

几个说明：

- **为什么用 `for term in counts` 统计 `df`**：`Counter` 的键已经是一篇文档内去重后的词，遍历它统计 `df` 天然不会把同一篇文档的多次出现重复计数。
- **`length_norm` 与词无关**：对一篇文档，分母里的 $k_1(1 - b + b|d|/\text{avgdl})$ 部分跟具体哪个词无关，所以在查询词的循环外面算一次即可；`avgdl == 0`（比如所有文档都是空串）提前返回 0 防除零。
- **查询词重复出现**：代码按 `q_terms` 逐项累加，查询里重复写的词会重复加分（相当于带一点查询词频权重）。希望查询词只算一次，把循环改成 `for term in set(q_terms):` 即可。
- **要不要过滤 0 分文档**：`search` 按题意只排序取前 `top_k`；真实搜索场景建议在 `nlargest` 之前先过滤 `score > 0`，避免把毫无关键词命中的文档也当结果返回。

## 复杂度分析

设语料总词数为 $T$，词表大小为 $V$，文档数为 $n$，单次查询词数为 $m$，返回数量为 $k$。

| 阶段 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| 初始化建统计 | $O(T + V)$ | $O(T)$（最坏情况） | 分词和建 `Counter` 扫一遍全部 $T$ 个词；每个文档的 `Counter` 最坏各存 $O(T)$ 个键值对，加上 `idf` 表 $O(V)$ |
| 单次 `score_one` | $O(m)$ | $O(1)$ 额外空间 | 循环 $m$ 个查询词，每次只做哈希查表（`doc_tf.get`、`self.idf[term]`）和常数次算术运算，不算分词开销时分词为 $O(m)$ |
| `search`（暴力扫全库） | $O(n \cdot m + n \log k)$ | $O(n)$ | 对 $n$ 篇文档各调一次 `score_one` 得 $O(n \cdot m)$，再用 `nlargest` 取前 $k$ 个 |

注意「时间花在遍历 $n$ 篇文档上」这一点：暴力版即使很多文档根本不含查询词也要逐个调 `score_one`。下面的倒排索引就是解决这个浪费的。

## 关键知识点与面试追问

### 1. 中文文档直接 `.split()` 分词行不行？怎么办？

不行。中文词与词之间没有空格，`"苹果手机很好用".split()` 只会得到一整句。两种常见替代：

- **词级分词**：用 `jieba`（`jieba.lcut(text)`）或专业分词器（如 ES 的 IK 分词器）切词，通常配合停用词表去掉「的」「了」等虚词；
- **字级 n-gram**：不做分词，直接按滑窗切连续 2 字片段（bigram），例如「苹果手机」切成「苹果、果手、手机」。无需词典、对未登录新词和专名鲁棒，代价是词表更大、会切出少量无意义跨词组合，但 BM25 实践中效果很好。

面试手写时写 `.split()` 并在回答里主动说明中文要先接分词器或 bigram，就能体现你分得清练习模型和真实场景。

### 2. 老式 IDF 公式 `ln(N / df)` 有什么坑？

当某词出现在超过一半文档里（$df > N/2$）时，$N/df < 1$，取对数后 $\text{IDF} < 0$。结果是一篇**命中了查询词**的文档反而因为命中它而被**扣分**，多匹配一个词总分还变低。Robertson IDF 在分式前加 1 再取 `ln(1 + ...)`，把值域拉回 $(0, +\infty)$；Lucene 的 BM25 实现采用的正是这一变体。

### 3. 不用倒排索引，BM25 在大语料上怎么加速？

把上面的「按文档存词频」翻转成「按词存文档列表」——这就是**倒排索引**：

```python
# 建索引时多维护一张 postings：词 -> {doc_idx: tf}
postings = {}
for idx, toks in enumerate(self.tokens):
    for term, freq in Counter(toks).items():
        postings.setdefault(term, {})[idx] = freq

# 查询时只遍历包含查询词的文档，不用扫全部 n 篇
candidate_scores = {}
for term in set(query.lower().split()):
    for idx, f in postings.get(term, {}).items():
        # 对 idx 累加该词的 BM25 分量（与 score_one 中相同）
        pass
```

查询时间从 $O(n \cdot m)$ 降到 $O(\sum_{t \in q} df(t) \cdot \text{打分代价})$——只跟命中这些词的候选文档数有关，而不是跟语料总量 $n$ 成正比。真实搜索引擎（Elasticsearch / Lucene）还会给倒排表配 Block-Max WAND 等剪枝算法，只精确算最有希望进 TopK 的文档。

### 4. `k1` 和 `b` 怎么调？BM25 和向量检索什么关系？

- `k1`（常用 1.2~1.5）：控制词频饱和速度。`k1 = 0` 时 TF 因子恒为 1，退化成「词出现与否」的二值模型；`k1` 越大，堆词越划算。
- `b`（常用 0.75）：控制长度惩罚。`b = 0` 完全不惩罚长文档，`b = 1` 完全按长度比例归一化。两者都应拿标注好的验证集（用 nDCG@k 或 Recall@k）调参确定，别凭感觉改默认值。
- **和向量检索互补**：BM25 擅长精确字面匹配（型号 `XR-2000`、报错码、人名、专业术语），但对同义词和改写无能为力；向量检索擅长语义匹配但可能漏掉精确字符串。工程上常把两路召回一起跑，用 [RRF 多路融合](#/doc/q-coding-rrf-rank-fusion) 合并名次（整体方案见 [混合检索与 RRF](#/doc/rag-hybrid-rrf)，工具检索中的 BM25 应用见 [BM25 工具检索](#/doc/q-tool-search-bm25)）。

**参考资料**：[Wikipedia: Okapi BM25](https://en.wikipedia.org/wiki/Okapi_BM25)、[Lucene BM25Similarity 文档](https://lucene.apache.org/core/9_0_0/core/org/apache/lucene/search/similarities/BM25Similarity.html)。
