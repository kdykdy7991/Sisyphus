{"id":"q-coding-cosine-topk-retrieval","title":"如何实现余弦相似度与 TopK 向量检索？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用纯 Python 实现余弦相似度与 TopK 向量检索：余弦值等于点积除以两向量模长乘积，只比较方向；零向量安全返回 0 分，k 小于等于 0 返回空、k 超过文档数自动截断；说明预先做 L2 归一化后可用点积替代余弦以加速检索。","tags":["手撕算法","AI 工程","Embedding","向量计算"],"related":["q-coding-minimal-rag-pipeline","rag-retrieval-methods"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 60 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（归一化与向量排序、处理零向量及 K 越界）取自原题面。","updatedAt":"2026-12-29T05:15:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-cosine-topk-retrieval`
- **对应原题**：无，工程实现题
- **考点**：Embedding、向量计算
- **优先级**：S · ★
- **练习要求**：归一化与向量排序；处理零向量及 K 越界
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/08_semantic_search_rag.py)

### 题目描述

实现两个函数：

1. `cosine_similarity(a, b)`：计算两个等长向量的余弦相似度，返回值在 $[-1, 1]$ 之间。
2. `top_k(query, docs, k)`：在给定向量列表 `docs` 中找出与 `query` 余弦相似度最高的 `k` 个，返回 `[(下标, 分数), ...]`，按分数从高到低排列。

边界要求：

- 任意一个向量为零向量（各分量全为 0）时余弦无定义，约定返回 `0.0`；
- `k <= 0` 时返回空列表；`k` 大于 `len(docs)` 时返回全部结果，不抛异常；
- 分数相同时保持原有先后顺序。

**示例**：`query = [1, 0]`，`docs = [[1, 0], [1, 1], [-1, 0], [0, 0]]`，`k = 3` 时返回 `[(0, 1.0), (1, 0.70710678...), (3, 0.0)]`。注意零向量的 `0.0` 分高于反向向量的 `-1.0` 分，所以下标 3 排在了下标 2 前面。

## 题目分析

### 1. 余弦相似度看的是「方向夹角」，不是「长度」

两个向量的余弦值就是它们夹角 $\theta$ 的余弦：

$$
\cos(\theta) = \frac{a \cdot b}{\|a\|\,\|b\|} = \frac{\sum_{i} a_i b_i}{\sqrt{\sum_i a_i^2}\cdot\sqrt{\sum_i b_i^2}}
$$

其中分母里的 $\|a\| = \sqrt{\sum_i a_i^2}$ 叫向量的 **L2 范数（模长）**。

拿一组具体数字算一遍：设 $a = [1, 2, 2]$，$b = [2, 3, 6]$。

- 点积：$a \cdot b = 1\times 2 + 2\times 3 + 2\times 6 = 20$；
- 模长：$\|a\| = \sqrt{1+4+4} = 3$，$\|b\| = \sqrt{4+9+36} = 7$；
- 余弦值：$20 / (3 \times 7) = 20/21 \approx 0.952$。

$b$ 的模长是 $a$ 的两倍多，但因为 $b \approx 3 \times a$ 附近方向很接近，余弦值接近 1。语义向量里两个句子表达的意思相近、只是用词多少不同，方向就近——这正是 Embedding 检索用余弦相似度的原因：

- $\cos\theta \approx 1$：方向几乎一致，语义相近；
- $\cos\theta \approx 0$：互相垂直，相关性弱；
- $\cos\theta \approx -1$：方向相反（在文本 Embedding 里很少见，多出现在特征对比场景）。

### 2. 三个边界要求分别怎么处理

| 要求 | 处理办法 | 不处理会怎样 |
| --- | --- | --- |
| 零向量 | 计算前检查模长平方是否为 0，是则直接返回 `0.0` | 除以 0 抛 `ZeroDivisionError` |
| $k$ 越界 | `k <= 0` 直接返回 `[]`；用 `heapq.nlargest` 取前 $k$ 个 | 自己写切片 `[:k]` 时，`k = -1` 会误返回「除最后一个以外的全部元素」 |
| 排序稳定性 | `heapq.nlargest` 分数相同时按原先后顺序返回 | 手写无序堆弹出顺序不稳定，测试对不上 |

零向量约定返回 `0.0` 后要明白一个副作用：如果 `docs` 里混入了零向量，它会排在所有负余弦结果前面。工程上最好在**建索引时就把零向量过滤掉**（比如某段文本 Embedding 失败返回了全零），检索时再用 `0.0` 兜底防崩。

### 3. 「归一化」的两个层次

题目里的「归一化与向量排序」除了指上面按模长做除法，还对应一种重要的工程做法：**预归一化（Pre-normalization）**。

先把每个文档向量 $d$ 除以自身模长变成单位向量 $\hat{d} = d / \|d\|$，在索引阶段只做一次；查询时把查询向量也归一化一次，那么：

$$
\cos(q, d) = \frac{q}{\|q\|} \cdot \frac{d}{\|d\|} = \hat{q} \cdot \hat{d}
$$

余弦相似度就退化成了**一次点积**，每个文档省掉算模长平方和开根号的开销。像 FAISS 的 `IndexFlatIP` 这类基于内积的索引，只要提前归一化就能直接当余弦检索用（很多向量数据库的 cosine 参数内部也是这么做的）。

![左侧二维坐标系中从原点出发的查询向量与四个候选向量，标注方向相近时 cos 接近 1、垂直时 cos 等于 0、反向时 cos 等于 -1；右侧列出余弦公式、零向量保护与预归一化加速三个要点](/media/q-coding-cosine-topk-retrieval.svg)

图 1　余弦相似度只看方向夹角；零向量要防除零，向量预归一化后余弦即点积。

## 参考回答

```python
import math
from heapq import nlargest


def cosine_similarity(a, b):
    if len(a) != len(b):
        raise ValueError("两个向量维度必须一致")

    dot = 0.0
    norm_sq_a = 0.0
    norm_sq_b = 0.0
    for x, y in zip(a, b):
        dot += x * y
        norm_sq_a += x * x
        norm_sq_b += y * y

    # 模长为 0 就是零向量，避免除以 0
    if norm_sq_a == 0.0 or norm_sq_b == 0.0:
        return 0.0
    return dot / (math.sqrt(norm_sq_a) * math.sqrt(norm_sq_b))


def top_k(query, docs, k):
    if k <= 0:
        return []

    scored = [(i, cosine_similarity(query, doc)) for i, doc in enumerate(docs)]
    # nlargest 按分数降序取前 k 个，k 大于总数时自动返回全部
    return nlargest(k, scored, key=lambda item: item[1])
```

几个容易写错的地方：

- **模长平方为 0 判断零向量**：不必先开根号再判断 `norm == 0`，直接看累加的 `norm_sq` 是否为 0 更省事（这里向量来自有限浮点数输入，平方和为 0 当且仅当每个分量都是 0）。
- **不用 `scores[:k]` 做 TopK**：`k` 为负数时 Python 切片的语义是「倒数第 `k` 个之前」，会静默返回大量错误结果；`k <= 0` 先拦住，`nlargest` 对 `k > len(docs)` 也安全。
- **`top_k` 返回下标而不是向量本身**：调用方通常需要知道命中的是 `docs` 里的哪条文档（比如拿去查原文和 `source`），返回 `(下标, 分数)` 最通用。如果你的 `docs` 存的是 `(doc_id, vector)` 元组，把 `i` 换成 `docs[i][0]` 即可。

## 复杂度分析

设向量维度为 $d$，候选文档数为 $n$，要求的数量为 $k$（已截断到 $n$ 以内）。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| 单次 `cosine_similarity` | $O(d)$ | $O(1)$ | 一次循环累加点积与两个模长平方，不生成中间数组 |
| `top_k`（本实现，`nlargest`） | $O(n \cdot d + n \log k)$ | $O(n)$ | 先算 $n$ 个分数各花 $O(d)$，再从 $n$ 个分数里维护大小为 $k$ 的堆；`scored` 列表存 $n$ 个二元组 |
| `top_k`（若改用全排序 `sorted`） | $O(n \cdot d + n \log n)$ | $O(n)$ | 排序本身花 $O(n \log n)$；$k$ 很小时 `nlargest` 更划算 |

如果用**预归一化**，建索引时额外花 $O(n \cdot d)$ 一次性归一化所有文档向量，查询时单次相似度从「点积 + 两个模长累加 + 开根号」降为纯点积，常数明显变小，但暴力扫描的渐近复杂度仍是 $O(n \cdot d)$。

## 关键知识点与面试追问

### 1. 余弦相似度、点积、欧氏距离怎么选？

- **余弦相似度**：只比较方向、消除向量长度差异。Sentence-BERT 类句向量训练时常配合余弦目标，检索语义相关性默认选它。
- **欧氏距离** $\|a - b\|$：同时受方向和长度影响。不过对**单位向量**有恒等式 $\|a - b\|^2 = 2 - 2\cos\theta$，此时「欧氏距离最近」和「余弦相似度最高」完全等价。
- **原始点积** $q \cdot d$：不归一化时模长大的文档天然占便宜。只有当 Embedding 模型特意让「模长代表置信度或热度」且你也认可这种偏好时才直接用内积（如部分双塔推荐模型），否则先归一化。

### 2. 预先归一化在代码里怎么落地？

索引构建和查询两侧各加几行即可：

```python
def normalize(v):
    norm = math.sqrt(sum(x * x for x in v))
    return [x / norm for x in v] if norm > 0 else [0.0] * len(v)

# 建索引时：doc_vecs = [normalize(v) for v in raw_doc_vecs]
# 查询时：q = normalize(query)，分数直接取 sum(x * y for x, y in zip(q, d))
```

注意预归一化并不改变「逐个扫描」的复杂度，只减少每次比较的运算量；真正让百万级检索变快的是下面的近似最近邻索引。

### 3. 文档量到百万级，暴力扫描还扛得住吗？

暴力算余弦每个查询要扫全部 $n$ 个向量（$O(n \cdot d)$）。在 Python 里 $n = 100$ 万、$d = 1024$ 时单次查询就要做十亿级乘加，延迟无法接受。生产环境会用 **ANN（近似最近邻）索引**——如 HNSW 图索引、IVF 倒排聚类索引——把候选比较范围缩到几千甚至几百条，用微小的召回率损失换取毫秒级响应（FAISS、Milvus、Qdrant、pgvector 均内置这类索引）。手写暴力版用于理解原理和小规模验证，大规模上线靠 ANN。延伸阅读：[RAG 检索方法概览](#/doc/rag-retrieval-methods)。

### 4. 为什么 Embedding 检索有时还不如关键词检索？

余弦相似度依赖 Embedding 模型的语义空间：遇到产品型号（`XR-2000`）、错误码（`ERR_TIMEOUT_504`）、专有缩写时，语义向量容易把字面不同但语境相似的字符串混在一起，反而漏掉精确匹配。这类场景通常用 BM25 补一路关键词召回，再按名次融合，见 [BM25 检索](#/doc/q-coding-bm25-retrieval) 和 [RRF 多路融合](#/doc/q-coding-rrf-rank-fusion)。

**参考资料**：[Python `math` 官方文档](https://docs.python.org/zh-cn/3/library/math.html)、[Wikipedia: Cosine similarity](https://en.wikipedia.org/wiki/Cosine_similarity)。
