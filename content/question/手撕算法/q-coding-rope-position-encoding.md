{"id":"q-coding-rope-position-encoding","title":"如何手写 RoPE 旋转位置编码？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 RoPE 旋转位置编码：对相邻两维（或前后半维）组成的小向量旋转 pos·θ_i 角度，频率 θ_i = base^(−2i/d) 随维度对递减；保持向量模长不变，使 Q·K 内积只依赖相对位置差 m−n；支持 start_pos 缓存偏移与 interleaved/half 两种配对约定。","tags":["手撕算法","大模型原理","相对位置","旋转矩阵"],"related":["q-llm-position-mask","q-rope-relative-position-extrapolation","q-coding-kv-cache-autoregressive"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 76 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（实现位置相关旋转，说明维度配对与位置索引）取自原题面；纯 Python 标准库实现，支持相邻配对与前后半配对两种主流约定。","updatedAt":"2026-12-29T05:50:31.000Z"}

## 题目信息

- **题目 ID**：`q-coding-rope-position-encoding`
- **对应原题**：无，大模型位置编码算子手写题
- **考点**：相对位置、旋转矩阵
- **优先级**：A
- **练习要求**：实现位置相关旋转，说明维度配对与位置索引。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/04_positional_encodings.py)

### 题目描述

给定偶数维向量 `x`（形状 `[d]`，例如 `d = 4` 或 `128`）和它在序列中的位置 `pos`（非负整数），用旋转位置编码（RoPE）对它做位置编码：

1. 实现 `apply_rope(x, pos, base=10000.0, pairing="interleaved")`，返回旋转后的新向量（不修改原列表）；
2. 支持 `pairing="interleaved"`（相邻两维配对 `(x0, x1), (x2, x3), ...`，原论文写法）和 `pairing="half"`（前后半配对 `(x0, x_{d/2}), ...`，HuggingFace LLaMA 写法）两种配对方式；
3. 支持参数 `dim` 为偶数的整段序列编码 `apply_rope_seq(seq, start_pos=0, base=10000.0, pairing="interleaved")`：把 `[T, d]` 矩阵里的第 `t` 行按位置 `start_pos + t` 旋转（`start_pos` 用于 KV Cache 增量解码时续接历史位置）。

## 题目分析

### 1. RoPE 的核心思想：不给向量「加」位置，而是按位置「转」向量

正弦位置编码是把一个位置向量**加**到 `x` 上；RoPE（Rotary Position Embedding）换了思路：**把 `x` 的特征维度两两配成若干对二维向量，每一对在自己的二维平面里按位置转一个角度**。

第 `i` 对维度（共 `d/2` 对，`i = 0, 1, ..., d/2 - 1`）的旋转角频率是：

$$\theta_i = \text{base}^{-\frac{2i}{d}} \quad (\text{base 默认 } 10000)$$

位置 `pos` 处的旋转角度为 $\phi_{i} = \text{pos} \cdot \theta_i$。把这一对二维分量 $(x_{a}, x_{b})$ 乘以标准二维旋转矩阵：

$$
\begin{pmatrix} x_a' \\ x_b' \end{pmatrix} =
\begin{pmatrix} \cos\phi_i & -\sin\phi_i \\ \sin\phi_i & \cos\phi_i \end{pmatrix}
\begin{pmatrix} x_a \\ x_b \end{pmatrix}
\quad \Longrightarrow \quad
\begin{cases}
x_a' = x_a \cos\phi_i - x_b \sin\phi_i \\
x_b' = x_a \sin\phi_i + x_b \cos\phi_i
\end{cases}
$$

手算一个最小例子：`d = 4` 时两对频率分别是 $\theta_0 = 10000^0 = 1.0$、$\theta_1 = 10000^{-2/4} = 0.01$。位置 `pos = 10` 时，第 0 对要转 `10 × 1.0 = 10` 弧度（转了好几圈，对位置变化很敏感），第 1 对只转 `10 × 0.01 = 0.1` 弧度（约 5.7°，变化缓慢）——就像时钟的秒针、分针和时针，**高低频搭配让不同尺度的相对距离都能被区分出来**。

### 2. 为什么 Q·K 内积里能自动体现出「相对位置」

旋转矩阵是正交矩阵，有两个特别好的数学性质：

1. **保模长**：只转方向不改长度，旋转前后向量范数完全相等（$\|R_\phi x\| = \|x\|$）。
2. **转置即逆转**：旋转矩阵满足 $R_m^T R_n = R_{n - m}$。

于是位置 `m` 的查询向量 $q$ 和位置 `n` 的键向量 $k$ 做点积：

$$\langle R_m q,\; R_n k \rangle = (R_m q)^T (R_n k) = q^T R_m^T R_n k = q^T R_{n-m} k$$

结果只取决于**相对位移 $n - m$**，跟绝对位置 `m`、`n` 本身无关！实测验证（`d=4`，`q=[1,0,1,0]`，`k=[1,0.5,0,1]`）：

- `pos_q = 2, pos_k = 5`（相差 `3`）：旋转后内积为 **-1.090548**；
- `pos_q = 10, pos_k = 13`（同样相差 `3`）：旋转后内积也是 **-1.090548**。

这就是为什么说 RoPE 通过绝对位置的旋转操作实现了相对位置编码（更深层的外推特性见 [RoPE 相对位置与外推](#/doc/q-rope-relative-position-extrapolation)）。

### 3. 两种配对方式与位置索引别搞混

- **`interleaved`（交错相邻配对）**：第 `i` 对取 `(x[2i], x[2i+1])`。
- **`half`（前后半配对）**：第 `i` 对取 `(x[i], x[i + d//2])`，即前半段第 `i` 个和后半段第 `i` 个配成一对。HuggingFace 的 LLaMA `apply_rotary_pos_emb` 用 `rotate_half` 实现的正是这一种（把同一组 `freqs` `cat((freqs, freqs))` 成两倍再 `view` 后的数学效果，与这里逐对旋转完全等价）。两种约定**数学本质相同，只是权重向量内部排列顺序不同**，加载不同模型预训练权重时必须跟原模型保持一致，不能混用。

增量解码接 KV Cache 时，新进来的 token 不再是位置 0 开始：缓存里已有 `past` 个 token，这批新 token 的全局位置就是 `start_pos + t`（`start_pos = past`）。把 `start_pos` 做成参数，单 token 解码传 `start_pos=过去长度` 即可。

![左半部分展示二维平面向量 (1,0) 按 pos·θ 旋转 φ 角度后模长不变的示意图与旋转公式；右半部分展示 d=4 时两对维度的频率差异（θ0=1 转得快、θ1=0.01 转得慢）以及内积只依赖相对位置差的验证数值](/media/q-coding-rope-position-encoding.svg)

图 1　RoPE 的二维旋转几何意义，以及「低维快转、高维慢转」的频率分层和相对位置性质。

## 参考回答

```python
import math


def apply_rope(x, pos, base=10000.0, pairing="interleaved"):
    # 对单个向量 x（长度为偶数 d）施加位置 pos 的 RoPE 旋转
    d = len(x)
    if d == 0 or d % 2 != 0:
        raise ValueError(f"向量维度 d 必须是非零偶数，当前 d={d}")
    if pos < 0:
        raise ValueError(f"位置 pos 必须为非负整数，当前 pos={pos}")

    out = list(x)  # 拷贝，不修改原列表
    half = d // 2
    for i in range(half):
        theta = base ** (-2.0 * i / d)
        phi = pos * theta
        c, s = math.cos(phi), math.sin(phi)

        a_idx = 2 * i if pairing == "interleaved" else i
        b_idx = 2 * i + 1 if pairing == "interleaved" else i + half
        xa, xb = x[a_idx], x[b_idx]
        out[a_idx] = xa * c - xb * s
        out[b_idx] = xa * s + xb * c
    return out


def apply_rope_seq(seq, start_pos=0, base=10000.0, pairing="interleaved"):
    # seq: [T, d] 二维列表；第 t 行对应位置 start_pos + t（用于 KV Cache 续位）
    return [
        apply_rope(row, start_pos + t, base=base, pairing=pairing)
        for t, row in enumerate(seq)
    ]


if __name__ == "__main__":
    print("位置 0 不旋转:", apply_rope([1.0, 2.0, 3.0, 4.0], pos=0))
    print("d=2 位置 1 旋转 1 弧度:", [round(v, 4) for v in apply_rope([1.0, 0.0], pos=1)])

    q = [1.0, 0.0, 1.0, 0.0]
    k = [1.0, 0.5, 0.0, 1.0]
    def dot(a, b):
        return sum(x * y for x, y in zip(a, b))
    print("pos(2,5) 内积:", round(dot(apply_rope(q, 2), apply_rope(k, 5)), 6))
    print("pos(10,13) 内积:", round(dot(apply_rope(q, 10), apply_rope(k, 13)), 6))
    print("half 配对对比:", [round(v, 4) for v in apply_rope([1, 0, 0, 2], 1, pairing="half")])
```

几个说明：

- **预计算 cos/sin 表加速**：上面为了代码紧凑每次循环里直接调 `math.cos(phi)` 和 `math.sin(phi)`。工程实现会在初始化时预生成 `freqs = [pos * theta for pos in ...]` 和 `cos`/`sin` 矩阵（甚至提前 `torch.outer` 算好缓存），推理时只做一次矩阵查表和乘加，不用每次调三角函数。纯 Python 手写下理解旋转公式本身最重要。
- **Q 和 K 都做 RoPE，V 不做**：注意力计算前对 `q` 和 `k` 各自加上位置旋转，保证它们点积带相对位置信息；`v` 承载的是内容信息，不需要旋转（否则内容本身也被角度污染了）。
- **`pairing` 合法性**：示例中只判断了是否等于 `"interleaved"`，其余落入 `"half"`；如果对外暴露接口想更严谨，加一行 `if pairing not in ("interleaved", "half"): raise ValueError(...)` 即可。

## 复杂度分析

设序列 token 数为 $T$，向量维度为 $d$，单个位置向量长度为 $d$。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `apply_rope`（单个向量） | $O(d)$ | $O(d)$（返回新向量） | 共 $d/2$ 对维度，每对算一次 `cos`、`sin` 和 4 次乘法加减（三角函数视为常数代价 O(1)） |
| `apply_rope_seq`（整段序列） | $O(T \cdot d)$ | $O(T \cdot d)$（返回的新矩阵） | 循环 $T$ 行各做一次 $O(d)$ 旋转 |

如果预计算好全部位置的 `cos`、`sin` 查表，单次旋转只剩每对 4 次乘加和 2 次加减，没有三角函数调用开销；纯数学运算复杂度仍为 $O(d)$ / $O(Td)$。

## 关键知识点与面试追问

### 1. RoPE 是绝对位置编码还是相对位置编码？有什么外推问题？

操作方式上它是**施加在绝对位置上的编码**（第 `m` 个 token 的向量直接按角度 `m·θ` 旋转），但作用效果上它是**相对位置编码**——因为进入注意力分数的 $\langle R_m q, R_n k \rangle = q^T R_{n-m} k$ 只含相对差 `m − n`。

外推问题：模型在长度为 4K 的序列上训练后，直接推理 32K 长度的上下文时，位置 `pos` 超出了训练见过的角度组合范围，且高频维度（$\theta_0 = 1$）旋转角度已经转了很多圈，注意力分布急剧恶化（困惑度飙升）。常见缓解手段：位置插值（Position Interpolation，把位置除以扩展倍数压缩回训练范围，如 `pos / 4`）、NTK-aware 缩放（调大 `base` 让高频慢下来、低频几乎不动）以及 YaRN。更多讨论见 [RoPE 外推原理](#/doc/q-rope-relative-position-extrapolation)。

### 2. RoPE 加在注意力的哪一步？加完旋转后还要不要除 √dₖ 和加因果掩码？

RoPE **只作用在投影出来的 `Q` 和 `K` 向量上**，位置在 `W_Q, W_K` 投影之后、`Q @ K^T` 点积之前：

$$S = (\text{RoPE}(Q)) \cdot (\text{RoPE}(K))^T$$

点积得到的分数矩阵后续流程完全不变：照样除以 $\sqrt{d_k}$ 缩放、照样加因果掩码 `-inf`、照样做 Softmax 乘 `V`。RoPE 不替代缩放或掩码，它只负责把「谁离谁更近」这个信息注入 Q 和 K 的方向里。RoPE 和因果掩码的职责区分可结合 [Transformer 顺序表达与掩码](#/doc/q-llm-position-mask) 复习。

### 3. 接上 KV Cache 自回归解码时，Q 和 K 的位置怎么传？

每步解码新来的 query token（或增量的一批 token）只有全局位置 `pos = past_len`（`past_len` 是缓存中已有的 KV 条数）。用 `apply_rope_seq` 写就是 `apply_rope_seq(new_k, start_pos=past_len)` 先把这一小批新 K 旋转好，**再把旋转后的 K 存进 KV Cache**（缓存里存的是「已经带位置信息的 K」和「不需要位置的 V」），下次解码直接和缓存里的 K 做点积即可，无需对历史 K 重复旋转。

### 4. RoPE 编码的是一维序列顺序，怎么处理二维图片或多模态位置？

对二维视觉 token，可以把特征维度切成两半：一半维度按**行坐标 (row)** 旋转，另一半维度按**列坐标 (col)** 旋转，组合成 2D RoPE（ axial RoPE ）。思路还是「不同维度子空间承载不同方向的位置索引」，只是索引从一维标量 `pos` 变成了坐标元组 `(row, col)` 分别应用。

**参考资料**：[RoFormer / RoPE 原论文（arXiv:2104.09864）](https://arxiv.org/abs/2104.09864)、[参考实现](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/04_positional_encodings.py)。
