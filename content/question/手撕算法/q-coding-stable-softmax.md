{"id":"q-coding-stable-softmax","title":"如何手写数值稳定的 Softmax？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写数值稳定的 Softmax：先沿指定维度减去最大值 max(x) 再取指数，防止 exp 溢出导致 inf/inf=NaN；支持 1D 到多维嵌套列表的 axis 参数，附 [1000, 1001, 1002] 极端 logits 手算与温度参数、全 -inf 行等追问。","tags":["手撕算法","大模型原理","数值溢出","归一化"],"related":["q-coding-cross-entropy-loss","q-coding-scaled-dot-product-attention","q-attention-scaling-softmax-numerics"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 71 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（沿指定维度减最大值后计算，测试极端 logits）取自原题面；多维 axis 支持用纯 Python 标准库实现。","updatedAt":"2026-12-29T05:42:05.000Z"}

## 题目信息

- **题目 ID**：`q-coding-stable-softmax`
- **对应原题**：无，大模型基础算子手写题
- **考点**：数值溢出、归一化
- **优先级**：S · ★
- **练习要求**：沿指定维度减最大值后计算；测试极端 logits。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/05_layernorm_and_softmax.py)

### 题目描述

实现 Softmax 函数：

$$\text{softmax}(z)_i = \frac{e^{z_i}}{\sum_{j=1}^{V} e^{z_j}}$$

要求：

1. 支持一维列表 `logits` 计算 Softmax 概率分布，结果长度不变且总和为 `1.0`；
2. 支持多维嵌套列表并通过参数 `axis` 指定沿哪个维度归一化（默认 `axis=-1` 即最后一维，支持负轴）；
3. 输入含极端大值（如 `[1000, 1001, 1002]`）或极端小值（如 `[-1000, -1001, -1002]`）时不溢出、不返回 `NaN`。

## 题目分析

### 1. 朴素写法为什么会在极端 logits 上炸掉

直接按定义写 `exp(x) / sum(exp(x))`，当 logits 是 `[1000, 1001, 1002]` 时，`math.exp(1000)` 约为 $10^{434}$，远超 IEEE 754 双精度浮点数的最大值（约 $1.8 \times 10^{308}$）。Python 会直接抛出 `OverflowError: math range error`，在 C++/NumPy/PyTorch 里则变成 `inf`，紧接着 `inf / inf` 得到 `NaN`。

### 2. 核心恒等式：分子分母同除一个 $e^c$

对任意常数 $c$：

$$\frac{e^{z_i}}{\sum_j e^{z_j}} = \frac{e^{z_i - c}}{\sum_j e^{z_j - c}}$$

令 $c = \max(z)$，平移后的 logits 最大值变成 `0`，于是：

- 所有指数项都满足 $z_i - c \le 0$，即 $e^{z_i - c} \in (0, 1]$——**永远不会向上溢出**；
- 至少有一项是 $e^0 = 1$，分母 $\sum_j e^{z_j - c} \ge 1$——**分母永远不会是 0，也不会因整体过小而下溢为 0**。

当某个 $z_i - c$ 特别小（比如 `-1002`）时，`math.exp(-1002)` 只是下溢变成 `0.0`（在 float 精度下概率本来就小到可以忽略），对结果没有危害。这就是减最大值一石二鸟的稳定性保证。

### 3. `axis` 选错是常见语义 bug

二维张量 `[[1, 2, 3], [1, 2, 3]]` 上：

- 沿 `axis=-1`（每行内部归一化）：每一行变成一个概率分布，每行和为 `1`，适合「每个位置对词表各类别的概率」；
- 沿 `axis=0`（跨行同一列归一化）：每一列和为 `1`，在 Transformer 注意力里代表「每个 Key 分给各 Query 的权重」，而不是标准的 Query 对 Key 注意力权重。

所以写多维版时，必须明确**是在哪一维上做归一化**。代码里处理 `axis == 0` 时，把第 0 维的子列表按位置用 `zip(*data)` 聚成一列，逐列递归做完 `softmax_1d` 再拼回行结构，不需要引入 numpy。

![左侧对比朴素 exp 在 logits=1000 时溢出得到 inf/inf=NaN 与减去最大值 1002 后 exp 平移到 0 以下正常输出 0.090/0.245/0.665 的两条路径；右侧展示 2×3 矩阵沿 axis=1 按行归一化与沿 axis=0 按列归一化的区别](/media/q-coding-stable-softmax.svg)

图 1　左：减最大值不改变数学结果却能消除溢出；右：`axis` 决定「沿哪一维加起来等于 1」。

## 参考回答

```python
import math


def softmax_1d(logits):
    if not logits:
        return []
    m = max(logits)
    exps = [math.exp(x - m) for x in logits]
    total = sum(exps)
    return [e / total for e in exps]


def _softmax_axis(data, axis):
    if axis > 0:
        return [_softmax_axis(sub, axis - 1) for sub in data]
    # axis == 0：若元素还是子列表，用 zip(*data) 按列取出，递归处理后再按行拼回
    if isinstance(data[0], list):
        cols = [_softmax_axis(list(col), 0) for col in zip(*data)]
        return [list(row) for row in zip(*cols)]
    return softmax_1d(data)


def softmax(logits, axis=-1):
    if not isinstance(logits, list) or not logits:
        return []
    ndim = 0
    cur = logits
    while isinstance(cur, list):
        ndim += 1
        if not cur:
            return []
        cur = cur[0]

    if axis < 0:
        axis += ndim
    if not 0 <= axis < ndim:
        raise ValueError(f"axis={axis} 越界，输入只有 {ndim} 维")
    return _softmax_axis(logits, axis)


if __name__ == "__main__":
    p = softmax_1d([1000, 1001, 1002])
    print("极端大 logits:", [round(v, 4) for v in p], "sum =", sum(p))
    print("整体平移验证:", softmax_1d([-1000, -1001, -1002]))
    m = [[1000, 1001, 1002], [1000, 1001, 1002]]
    print("axis=1（每行和为1）:", [[round(v, 4) for v in r] for r in softmax(m, axis=1)])
    print("axis=0（每列和为1）:", [[round(v, 4) for v in r] for r in softmax(m, axis=0)])
```

几个说明：

- **用 `x - m` 平移而不改动原列表**：列表推导式返回新列表，调用方传入的 `logits` 不会被修改（无 in-place 副作用）。
- **空列表与空子列表**：提前返回 `[]`，避免 `max([])` 报 `ValueError`；`axis` 越界主动抛 `ValueError` 而不是静默算错维度。
- **时间开销**：`max`、`exp`、`sum` 三趟都是线性扫描，常数因子略多于一趟合并，但完全是 O(V) 内存带宽级操作，在神经网络里这点开销远低于矩阵乘法。

## 复杂度分析

设输入张量元素总数为 $N$，归一化维度的长度为 $V$，维数为 $d$（固定常数）。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `softmax_1d` | $O(V)$ | $O(V)$ | `max` 扫一趟、列表推导算 `exp` 一趟、`sum` 与归一化各一趟，共 $4V$ 次量级操作；新建 `exps` 列表存 $V$ 个浮点数 |
| 多维 `softmax` | $O(N)$ | $O(N)$（返回新结果） | 递归沿各维拆解，每个元素恰好被 `exp` 与除法各处理一次；`zip(*data)` 会产生中间列表，总空间与输入规模 $N$ 成正比 |

注：不算输入解析本身的输出空间，原地复用缓冲区的工业实现可把额外空间压到 $O(V)$（缓存分母与指数值）。

## 关键知识点与面试追问

### 1. 减最大值后，概率值还跟原来完全一样吗？

数学上**完全相等**（见上文分子分母同除 $e^c$ 的恒等式），只是浮点舍入误差可能在小数点后第 15~16 位有细微差别。它的意义不是改变分布，而是**改变浮点数表示范围**：把原本落在 $10^{434}$ 量级的指数拉回到 $(0, 1]$ 区间。

### 2. Softmax 遇到全 `-inf` 的一行会发生什么？怎么处理？

如果一行全是 `float("-inf")`（典型场景：某一行被因果掩码或填充掩码全部屏蔽），`max` 得到 `-inf`，`-inf - (-inf)` 变成 `nan`，整行都是 `NaN`。工程上通常约定这种「无任何可见位置」的行输出全 `0` 向量（PyTorch `F.scaled_dot_product_attention` 就是这个行为），只需在归一化前加一句判断：

```python
m = max(row)
if m == float("-inf"):
    return [0.0] * len(row)  # 整行被屏蔽，不输出 NaN
```

后面的 [Scaled Dot-Product Attention](#/doc/q-coding-scaled-dot-product-attention) 里就用了这个处理。

### 3. 大模型采样里的温度参数 T 怎么加？开太大会怎样？

把 logits 除以温度 $T$ 再送进 Softmax：$p_i = \frac{e^{z_i / T}}{\sum_j e^{z_j / T}}$。

- $T < 1$（低温）：放大 logit 之间的差距，高概率项更突出，输出更确定、更保守（$T \to 0$ 趋近于 argmax）；
- $T > 1$（高温）：拉平差距，分布更均匀、输出更随机（$T \to \infty$ 趋近于均匀分布）。

注意除温度要在**减最大值之前或同时**做（`math.exp(x / temperature - m / temperature)` 或先把整行除以 `temperature` 再取 `max`），别把未缩放的 logits 减完 `max` 再除以 `T`，那样温度就作用偏了。完整采样策略见 [LLM 采样算法](#/doc/q-coding-llm-sampling)。

**参考资料**：[Attention 缩放与 Softmax 数值问题](#/doc/q-attention-scaling-softmax-numerics)、[参考实现](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/05_layernorm_and_softmax.py)。
