{"id":"q-coding-scaled-dot-product-attention","title":"如何手写 Scaled Dot-Product Attention（含 Causal Mask）？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 Scaled Dot-Product Attention：QK^T 除以 √d_k 缩放、因果掩码与外部 mask 填 -inf 后按行做稳定 Softmax、再对 V 加权求和；讲清缩放缘由、右下对齐掩码（兼容 KV Cache 增量解码）与整行屏蔽防 NaN。","tags":["手撕算法","大模型原理","QKV","缩放","掩码"],"related":["q-coding-multi-head-attention","q-coding-stable-softmax","q-llm-attention","q-attention-scaling-softmax-numerics"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 73 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（实现缩放点积、掩码与加权求和，检查张量形状）取自原题面；纯 Python 标准库实现，支持因果掩码与外部布尔掩码。","updatedAt":"2026-12-29T05:42:05.000Z"}

## 题目信息

- **题目 ID**：`q-coding-scaled-dot-product-attention`
- **对应原题**：无，Transformer 核心算子手写题
- **考点**：QKV、缩放、掩码
- **优先级**：S · ★
- **练习要求**：实现缩放点积、掩码与加权求和；检查张量形状。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/01_attention.py)

### 题目描述

给定查询矩阵 `q`（形状 `[Lq, dk]`）、键矩阵 `k`（形状 `[Lk, dk]`）和值矩阵 `v`（形状 `[Lk, dv]`），实现：

$$\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{Q K^T}{\sqrt{d_k}} + M\right) V$$

要求：

1. 输出加权求和结果 `output`（形状 `[Lq, dv]`），同时返回每行 Softmax 概率 `weights`（形状 `[Lq, Lk]`，每行和为 `1.0`）以便核对；
2. 支持 `causal=True` 添加因果掩码（第 `i` 个查询只能关注序号不超过它的键，未来位置概率为 `0`）；对解码阶段 `Lq != Lk`（`Lq < Lk`）按右下对齐处理；
3. 支持外部传入布尔 `mask`（`True` 允许关注、`False` 屏蔽），检查 `Q, K, V` 内维与行列匹配关系，不匹配时抛 `ValueError`。

## 题目分析

### 1. 整个算子在做什么：带权重的「查字典」

把注意力想象成软查字典：`Q` 是查询条件，`K` 是每本字典条目的索引，`V` 是条目内容。

1. **算相关度**：`Q` 和 `K^T` 做矩阵乘法，得到 `[Lq, Lk]` 的分数矩阵——第 `i` 行第 `j` 列就是第 `i` 个 query 与第 `j` 个 key 的点积（越相似分数越高）。
2. **除 `√dk` 缩放**：为什么要除以 $\sqrt{d_k}$？假设 $Q, K$ 各分量是均值 0、方差 1 的独立随机变量，点积 $\sum_{m=1}^{d_k} q_m k_m$ 的均值仍是 0，但**方差变成 $d_k$、标准差变成 $\sqrt{d_k}$**。$d_k$ 一大（比如 128），点积数值动辄十几二十，Softmax 会被推到接近 one-hot 的饱和区，梯度趋近 0。除以 $\sqrt{d_k}$ 后方差拉回 1，Softmax 工作在平滑可导的区间（原理见 [Attention 缩放与数值问题](#/doc/q-attention-scaling-softmax-numerics)）。
3. **加掩码 $M$（填 `-inf` 而不是 `0`）**：把不允许看的位置填成负无穷。在 Softmax 里 $e^{-\infty} = 0$，所以被屏蔽位置权重严格为 `0`，剩下的位置重新归一化到和为 `1`。
4. **对 V 加权求和**：概率矩阵 `[Lq, Lk]` 乘 `V` `[Lk, dv]`，得到 `[Lq, dv]`——每个输出向量是它可见的那些 Value 向量的凸组合。

### 2. Causal Mask 为什么是「上三角填 -inf」

自回归语言模型里，位置 `i` 在生成下一个词时不能偷看位置 `j > i` 的未来 token。对 `Lq = Lk = 3` 的分数矩阵，允许保留的位置在**下三角（含对角线）**，上三角全部置 `-inf`：

$$
\begin{bmatrix}
s_{00} & -\infty & -\infty \\
s_{10} & s_{11} & -\infty \\
s_{20} & s_{21} & s_{22}
\end{bmatrix}
\xrightarrow{\text{逐行 Softmax}}
\begin{bmatrix}
1 & 0 & 0 \\
p_{10} & p_{11} & 0 \\
p_{20} & p_{21} & p_{22}
\end{bmatrix}
$$

第 0 行只能看自己（概率 100% 落在 `V[0]` 上）；第 1 行在 `0` 和 `1` 之间分配权重；第 2 行在 `0, 1, 2` 之间分配权重。

**右下对齐偏移（应对 `Lq != Lk`）**：KV Cache 推理时，历史 KV 缓存里有 `Lk` 个 token（比如 10 个），新进来的查询只有 `Lq = 1` 个（最新那个 token 的全局下标是 `9`）。如果还用 `j <= i` 判断，第 0 行就只看得到 `key 0` 了！把全局位置对齐到右侧，可见上界应为 `j <= i + (Lk - Lq)`（即 `0 <= j <= 9`）。`Lq == Lk` 时偏移 `offset = 0`，自然退化成普通方阵因果掩码。这是手写题里非常亮眼的细节。

### 3. 全行被屏蔽时的 NaN 陷阱

如果某个 query 被外部 `mask` 把所有 key 都屏蔽了，整行分数都是 `-inf`。这时 `max(row)` 也是 `-inf`，`-inf - (-inf) = nan`，Softmax 输出整行 `NaN` 并污染后续所有计算。标准做法是特判：整行全是 `-inf` 时返回全 `0` 向量（本行对所有 Value 不加权，输出零向量）。

![注意力计算四步流水线与 3×3 因果掩码矩阵变化：原始分数 QK^T/√dk 经上三角填 -inf 后变成下三角矩阵，再经逐行 Softmax 变成每行和为 1 的概率矩阵，乘 V 后输出每个位置只看历史信息的加权向量](/media/q-coding-scaled-dot-product-attention.svg)

图 1　缩放点积注意力主流程，以及 3×3 因果掩码在上三角置 `-inf` 前后 Softmax 概率的变化。

## 参考回答

```python
import math


def transpose(mat):
    return [list(col) for col in zip(*mat)]


def matmul(a, b):
    if not a or not b or len(a[0]) != len(b):
        raise ValueError("matmul 形状不匹配")
    cols = list(zip(*b))
    return [[sum(x * y for x, y in zip(row, col)) for col in cols] for row in a]


def _softmax_row(row):
    m = max(row)
    if m == float("-inf"):
        # 整行都被屏蔽：约定返回全 0，避免 -inf - (-inf) 产生 NaN
        return [0.0] * len(row)
    exps = [math.exp(x - m) for x in row]
    total = sum(exps)
    return [e / total for e in exps]


def scaled_dot_product_attention(q, k, v, mask=None, causal=False):
    # q: [Lq, dk]，k: [Lk, dk]，v: [Lk, dv]
    # mask: 可选布尔矩阵 [Lq, Lk]，True=允许关注，False=屏蔽
    # 返回 (output [Lq, dv], weights [Lq, Lk])
    if not q or not k or not v:
        raise ValueError("q, k, v 均不能为空")
    lq, dk = len(q), len(q[0])
    lk = len(k)
    if any(len(row) != dk for row in q) or any(len(row) != dk for row in k):
        raise ValueError("Q 与 K 的特征维 dk 必须一致且各行等长")
    dv = len(v[0])
    if len(v) != lk or any(len(row) != dv for row in v):
        raise ValueError(f"V 必须是 [{lk}, dv] 的矩阵，与 K 的行数 {lk} 对应")
    if mask is not None:
        if len(mask) != lq or any(len(r) != lk for r in mask):
            raise ValueError(f"mask 形状必须是 [{lq}, {lk}]")

    scale = math.sqrt(dk)
    raw_scores = matmul(q, transpose(k))

    offset = lk - lq  # Lq == Lk 时为 0；增量解码 Lq < Lk 时右下对齐
    weights = []
    for i in range(lq):
        row = []
        for j in range(lk):
            visible = (j <= i + offset) if causal else True
            if mask is not None and not mask[i][j]:
                visible = False
            row.append(raw_scores[i][j] / scale if visible else float("-inf"))
        weights.append(_softmax_row(row))

    return matmul(weights, v), weights


if __name__ == "__main__":
    q = [[1.0, 0.0], [0.0, 1.0]]
    k = [[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]]
    v = [[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]]
    out, w = scaled_dot_product_attention(q, k, v, causal=True)
    print("causal 右下对齐权重:")
    for r in w:
        print("  ", [round(x, 4) for x in r])
    print("output:")
    for r in out:
        print("  ", [round(x, 4) for x in r])
```

几个说明：

- **外部 `mask` 与 `causal=True` 是「同时满足才可见」关系**（逻辑与）：两者都给时，既不能在因果未来位置，也不能在外部 mask 禁止的位置。填充 padding mask 就常和 causal mask 叠加使用。
- **掩码放在除以 `√dk` 之后填 `-inf`**：先对有效分数缩放再填 `-inf`，两种顺序数学结果一样，但先缩放再掩码读起来更贴近公式 $\text{softmax}(QK^T/\sqrt{d_k} + M)V$。
- **为什么不填 `-1e9` 或 `-65504`（FP16 最小值）**：float32/float64 下 `-1e9` 够用，FP16 下 `exp(-1e9 - m)` 是 0 但超大负数相加可能在特定 kernel 溢出；`-inf` 语义最干净，配合 `_softmax_row` 的 `-inf` 特判最稳。

## 复杂度分析

设查询数 $L_q$、键/值数 $L_k$、键维 $d_k$、值维 $d_v$（自注意力时 $L_q = L_k = L$，$d_k = d_v = d$）。

| 步骤 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `Q @ K^T` | $O(L_q \cdot L_k \cdot d_k)$ | $O(L_q \cdot L_k)$ | 结果有 $L_q \cdot L_k$ 个元素，每个点积做 $d_k$ 次乘加 |
| 缩放、掩码、逐行 Softmax | $O(L_q \cdot L_k)$ | $O(L_q \cdot L_k)$ | 对每个分数做常数次算术运算；概率矩阵存 $L_q \cdot L_k$ 个数 |
| `weights @ V` | $O(L_q \cdot L_k \cdot d_v)$ | $O(L_q \cdot d_v)$（不含返回矩阵） | 输出 $L_q \cdot d_v$ 个元素，每个是对 $L_k$ 个 Value 加权和 |

总时间复杂度为 **$O(L_q L_k (d_k + d_v))$**，自注意力下是 $O(L^2 d)$——长上下文场景注意力计算量随序列长度**平方增长**，这正是 FlashAttention、稀疏注意力等技术要解决的问题（延伸阅读：[Sparse Attention 复杂度](#/doc/q-sparse-attention-complexity)）。

## 关键知识点与面试追问

### 1. 因果掩码和 Padding Mask（填充掩码）有什么区别？Padding 该加在哪？

- **Causal Mask**：挡住「未来位置」（$j > i$），形状是规则的右上三角，训练和解码自回归生成都要用（防止信息泄漏，保证训练和推理一致）。
- **Padding Mask**：挡住序列里 `padding` 补齐的无效 token（通常标 `-100` 或 `pad_token_id`）。它不区分前后——哪怕一个 padding 在当前位置左边，也不该把注意力权重浪费在它身上。形状取决于 batch 内各条序列的实际长度，常写成 `[B, 1, 1, Lk]` 或 `[B, 1, Lq, Lk]` 广播到多头矩阵上。

### 2. 如果用 PyTorch 官方算子怎么写？

```python
import torch
import torch.nn.functional as F

# q, k, v: [B, H, Lq, dk]（带 batch 和头维度），causal=True 内部会自动加上三角掩码
out = F.scaled_dot_product_attention(q, k, v, attn_mask=None, is_causal=True)
```

面试手写完可以补一句：官方 `F.scaled_dot_product_attention` 底层会根据硬件和序列长度自动选择 FlashAttention、内存高效注意力或普通数学实现，手写版本对应它的「math fallback」逻辑——先显式构造 `[Lq, Lk]` 注意力矩阵。

### 3. 注意力分数能不能为负？权重最大最小能是多少？

分数当然可以负（点积衡量方向相似度，向量方向相反就是负值），负分数经过 `exp` 后仍为正数，Softmax 后权重严格落在 `(0, 1)` 之间且每行和为 `1`。所以注意力输出永远落在被关注 Value 向量的**凸包内部**（是 Value 的加权平均，不会被放大超出 Value 的最大范围）——这也是为什么后面还要接残差连接和 LayerNorm，让信息既能保留原向量又能按需重组。

### 4. Cross-Attention 和 Self-Attention 在这份代码里怎么区分？

同一份函数就能表示 Cross-Attention！Self-Attention 是 `Q, K, V` 都来自同一个序列（`Lq == Lk`）；Cross-Attention（如 Encoder-Decoder 解码器关注编码器输出）是 `Q` 来自解码器序列（长度 `Lq`），而 `K, V` 来自编码器输出（长度 `Lk`）。Cross-Attention 里**不能用 causal mask**——解码器位置 `i` 可以看编码器的所有位置 `0..Lk-1`，不存在「未来编码器输出」一说。这也正好说明为什么我们上面把 `causal` 写成显式开关而不是默认开启。

**参考资料**：[Self-Attention 与 Multi-Head Attention 计算过程](#/doc/q-llm-attention)、[Attention 缩放与 Softmax 数值问题](#/doc/q-attention-scaling-softmax-numerics)。
