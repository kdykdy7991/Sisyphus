{"id":"q-linear-attention-approximation","title":"Linear Attention 近似了什么？代价是什么？","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"整理 Linear Attention 以特征映射 φ 近似 Softmax 指数相似度、借矩阵乘法结合律把复杂度降到线性的原理，给出三点代价、与 Full Attention 的对比表，并辨析与 Sparse Attention 的区别及因果前缀累积状态。","tags":["Linear Attention","特征映射","复杂度","结合律","Sparse Attention","KV Cache"],"related":["q-sparse-attention-complexity","q-llm-attention","q-llm-flash-paged-attention","q-llm-kv-cache","q-cache"],"stage":"核心原理","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；复杂度公式、特征映射近似与因果累积状态为通用技术口径，图 1 为计算顺序示意，省略归一化项。","updatedAt":"2026-12-24T09:24:00.000Z"}

## 考察意图

这是长上下文与高效 Attention 的进阶追问。面试官想看候选人能否说清「平方复杂度卡在哪里」——不是矩阵乘法本身，而是中间的 Softmax 非线性阻断了结合律；能否写出 $\exp(q^Tk/\sqrt d)\approx\phi(q)^T\phi(k)$ 的近似并说明为什么重排后复杂度变线性；以及能否理解「把历史压缩进固定大小状态」这一收益与代价的一体两面，并区分 Linear Attention 与 Sparse Attention 两条不同的降本路线。

## 参考回答

Linear Attention 主要通过改变标准 Attention 中的 Softmax 相似度计算方式，使注意力计算满足矩阵乘法的结合律，从而避免构建 $N\times N$ 的注意力矩阵，将计算复杂度从序列长度的平方级降低到线性级。

典型做法是使用特征映射函数 $\phi$，将 Softmax Attention 中的指数相似度替换或近似为特征向量的内积。

这样做的主要代价是：

- 注意力表达能力受限： 特征映射可能无法完整保留 Softmax Attention 的相似度分布。
- 历史信息压缩： 将历史 Key、Value 聚合到固定大小的状态中，可能造成细节信息丢失。
- 精确检索能力下降： 在需要从大量历史 Token 中准确定位特定信息的任务中，可能弱于 Full Attention。

### 核心计算原理

标准 Softmax Attention：

$$
\operatorname{Attention}(Q,K,V)
=\operatorname{softmax}\left(\frac{QK^T}{\sqrt d}\right)V
$$
由于中间存在 Softmax 非线性运算，无法直接调整矩阵乘法的计算顺序。

Linear Attention 通过特征映射，将相似度表示为：

$$
\exp(q^Tk/\sqrt d)\approx\phi(q)^T\phi(k)
$$
忽略归一化项后，注意力计算可以表示为：

$$
(\phi(Q)\phi(K)^T)V
=\phi(Q)(\phi(K)^TV)
$$
利用矩阵乘法结合律，优先计算 $\phi(K)^TV$，避免产生大型注意力矩阵。

图 1：标准 Attention 与 Linear Attention 的计算顺序对比，$r$ 为特征映射维度，假设 Value 维度为 $d$，省略归一化项。

![标准 Attention 与 Linear Attention 的计算顺序对比](/media/q-linear-attention-approximation.svg)

| 对比维度 | Full Attention | Linear Attention |
| --- | --- | --- |
| 计算复杂度 | $O(N^2d)$ | $O(Nrd)$ |
| 历史信息 | 保留独立 K、V | 聚合为固定大小状态 |
| 单步 Decode 注意力计算 | $O(Nd)$ | $O(rd)$ |
| 精确检索能力 | 较强 | 可能受限 |
| 长上下文扩展 | 成本较高 | 成本较低 |

当特征映射维度 $r=d$ 时，Linear Attention 的计算复杂度通常写作 $O(Nd^2)$。

### 常见追问

1. **Linear Attention 和 Sparse Attention 有什么区别？**

Sparse Attention 保留原有注意力计算机制，通过减少参与计算的 Token 对数量降低开销。

Linear Attention 改变相似度计算及矩阵运算方式，通过历史信息聚合降低开销。

2. **Linear Attention 为什么可以不保存完整的 KV Cache？**

在因果 Linear Attention 中，可以维护一个不断更新的历史聚合状态：

$$
S_t=S_{t-1}+\phi(k_t)v_t^T
$$
每生成一个 Token，只需要更新该状态，并使用当前 Query 读取其中的信息。同时还需要维护用于归一化的累积状态。

因此，历史状态的大小可以不随序列长度增长。

## 深入理解

### 平方复杂度的瓶颈是 Softmax，不是矩阵乘法

 $(\phi(Q)\phi(K)^T)V$ 与 $\phi(Q)(\phi(K)^TV)$ 在数学上是同一个式子的两种加括号方式，矩阵乘法结合律本身总是成立。真正逼迫我们先算 $QK^T$ 的是夹在中间的 Softmax：它是逐行作用在 $N\times N$ 相似度矩阵上的非线性运算，无法把 $V$ 提前吸收进来。

Linear Attention 的做法是找一个特征映射 $\phi$，把 $\exp(q^Tk/\sqrt d)$ 近似写成 $\phi(q)^T\phi(k)$。这一步把「先算两两相似度再过非线性」变成「先聚合 $\phi(K)^TV$」，于是中间的 $r\times d$ 聚合状态取代了 $N\times N$ 注意力矩阵，复杂度由 $O(N^2d)$ 降为 $O(Nrd)$。基础注意力计算过程见 [Self-Attention 与 Multi-Head Attention 的计算过程是什么？](#/doc/q-llm-attention)。

### 收益与代价来自同一个「固定大小状态」

三点代价并非并列罗列，而是同一设计的三面：

| 机制 | 带来的收益 | 对应的代价 |
| --- | --- | --- |
| 以 $\phi(q)^T\phi(k)$ 近似指数相似度 | 满足结合律、可重排计算顺序 | 表达能力受限，难以完整保留 Softmax 的尖锐相似度分布 |
| 历史聚合为 $S_t=\sum_i\phi(k_i)v_i^T$ | 状态大小固定，单步 Decode 为 $O(rd)$、无需完整 KV Cache | 细节被压缩进 $r\times d$ 矩阵，长序列上信息相互叠加 |
| 用状态读取代替逐 Token 比对 | 长上下文扩展成本较低 | 精确检索（从大量历史中定位特定事实）弱于保留独立 K、V 的 Full Attention |

归一化项在完整公式中仍需保留（分母对应 $\phi(q)^T\sum_i\phi(k_i)$），因果场景下还要维护前缀累积状态以保证只看历史。这也是为什么它对「聚合型」任务（如全局语义汇总）较友好，而对「大海捞针」式精确检索较弱；长上下文检索易受干扰的现象另见 [长上下文里为什么容易出现 Lost in the Middle？](#/doc/q-rag-lost-in-the-middle)。

### 与 Sparse Attention、FlashAttention 的路线区分

三种「高效 Attention」常被混为一谈，但改动层次不同：

| 方案 | 改了什么 | 复杂度 | 是否保留完整注意力语义 |
| --- | --- | --- | --- |
| FlashAttention | 分块计算 + 在线 Softmax，只优化显存读写 | $O(N^2d)$ | 是，精确计算，见 [FlashAttention 和 PagedAttention 有什么区别？两者能一起用吗？](#/doc/q-llm-flash-paged-attention) |
| Sparse Attention | 限制每个 Token 可见的 Token 对数量 | $O(N(W+G))$（W、G 固定） | 部分保留，连接结构改变，见 [长上下文的 Attention 复杂度是多少？Sparse Attention 有哪些典型做法？](#/doc/q-sparse-attention-complexity) |
| Linear Attention | 改变相似度计算与矩阵运算顺序 | $O(Nrd)$ | 近似，依赖 $\phi$ 的表达能力 |

简言之：FlashAttention 省显存不省计算、Sparse Attention 少算部分 Token 对、Linear Attention 把历史压缩成状态；KV Cache 原理见 [KV Cache 与 Prefix Cache 的工作原理是什么？为什么只缓存 K 和 V？](#/doc/q-cache)。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。复杂度公式、特征映射近似、对比表与两个常见追问的答复均为通用技术口径；图 1 为计算顺序示意，省略归一化项，矩阵尺寸用于突出 $N\times N$ 与 $r\times d$ 中间状态的差异，不代表某一具体模型的特征映射函数或实现配置。「精确检索可能受限」为定性判断，具体强弱取决于 $\phi$ 设计与任务，需以实测为准。
