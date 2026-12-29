{"id":"q-coding-cross-entropy-loss","title":"如何手写 Cross Entropy Loss？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写稳定的交叉熵损失：用 LogSumExp 直接计算 -log p_target = logsumexp(logits) - logits[target]，避免先 softmax 后取 log 导致的下溢与 log(0)=-inf；支持批次 reduction（mean/sum/none）与 ignore_index，附手算例子与 label smoothing 等追问。","tags":["手撕算法","大模型原理","交叉熵","LogSumExp"],"related":["q-coding-stable-softmax","q-coding-llm-sampling"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 72 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（由 logits 计算稳定的 log-softmax，支持批次平均，对照官方算子）取自原题面；纯 Python 标准库实现，PyTorch 对照公式在正文中说明。","updatedAt":"2026-12-29T05:42:05.000Z"}

## 题目信息

- **题目 ID**：`q-coding-cross-entropy-loss`
- **对应原题**：无，大模型基础算子手写题
- **考点**：交叉熵、LogSumExp
- **优先级**：S
- **练习要求**：由 logits 计算稳定的 log-softmax，支持批次平均；对照官方算子。
- **相关资料**：[PyTorch CrossEntropyLoss 官方文档](https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html)

### 题目描述

给定模型输出的原始分数 `logits`（未过 Softmax）与真实类别下标 `target`，实现交叉熵损失：

- 输入支持单样本（`logits` 为一维列表 `[V]`，`targets` 为整数）和批次（`logits` 为二维列表 `[B, V]`，`targets` 为长度 `B` 的整数列表）；
- 支持 `reduction="mean"`（默认，对有效样本求平均）、`"sum"`、`"none"`（逐样本返回）三种模式，支持可选 `ignore_index` 忽略填充位置；
- 要求数值稳定：遇到极端小概率（如正确类 logit 为 `-1000`）不返回 `inf`，而是给出符合数学定义的有限损失值（如 `1000.0`）。

**手算示例**：`logits = [2.0, 1.0, 0.1]`，目标类 `target = 2` 时损失约为 **2.3170**；若 `target = 0`，损失约为 **0.4170**（越确信正确类，损失越小）。

## 题目分析

### 1. 交叉熵的物理含义：只惩罚真实类别那一项

分类问题里，真实标签是 one-hot 向量（目标类 $y$ 处为 $1$，其余为 $0$）。交叉熵 $\text{CE}(p, y) = -\sum_k y_k \log p_k$ 展开后，$y_k = 0$ 的项全被消掉，只剩一项：

$$L = -\log p_y = -\log\left(\frac{e^{z_y}}{\sum_{j=1}^{V} e^{z_j}}\right)$$

所以写代码时根本不需要生成完整的 one-hot 向量，只要算出**目标类 logit 的 log 概率再取负号**。

### 2. 为什么不能写 `-math.log(softmax(z)[target])`

有两层问题：

1. **下溢变成 `log(0) = -inf`**：假设正确类 logit 是 `-1000`，最大 logit 是 `0`。做 Softmax 时 $e^{-1000}$ 在双精度下直接下溢为 `0.0`，随后 `math.log(0.0)` 抛 `ValueError: math domain error`（或返回 `-inf`）。可它真实的损失明明只有 `1000.0`（logit 差 $1000$，惩罚就是 $1000$）。
2. **多算了一次指数和除法**：Softmax 本来就有分母求和，`log` 会把指数又消回来，中间却先付出了精度丢失的代价。

把对数和指数合并（Log-Softmax / LogSumExp 技巧），利用对数运算法则直接化简：

$$-\log\frac{e^{z_y}}{\sum_j e^{z_j}} = \log\left(\sum_{j=1}^{V} e^{z_j}\right) - z_y = \text{LSE}(z) - z_y$$

再利用减最大值恒等式保证 $\ln(\sum e^{z_j})$ 不溢出：

$$\text{LSE}(z) = m + \ln\left(\sum_{j=1}^{V} e^{z_j - m}\right), \quad m = \max(z)$$

注意 $\text{loss} = \text{LSE}(z) - z_y$ 里**减法放在最后一步**，两个数都是正常量级的浮点数，没有任何小概率被截断成 0。套到 `[0, -1000]`、`target=1` 的例子：$m = 0$，$\text{LSE} = 0 + \ln(1 + e^{-1000}) \approx 0$，损失 $= 0 - (-1000) = 1000.0$，干干净净。

### 3. `mean` 模式的忽略标签细节

`ignore_index`（比如 LLM 训练里 padding 位置常标为 `-100`）的样本：

- 不贡献分子（不算损失）；
- **也不计入 `mean` 的分母**——PyTorch `CrossEntropyLoss(ignore_index=...)` 默认就是对非忽略样本求平均。如果按总 batch 大小去除，填充多的句子会把梯度稀释掉。

![左侧展示错误路径 softmax 下溢成 0 后取 log 报错与正确路径 LogSumExp 合并计算 logsumexp(z)-z_y 得到有限损失；右侧给出 logits=[2.0,1.0,0.1] target=2 的手算结果 2.31703 和 ignore_index 不参与分母的说明](/media/q-coding-cross-entropy-loss.svg)

图 1　交叉熵一步到位：损失 $= \ln(\sum_j e^{z_j - m}) + m - z_y$，永远不碰接近 0 的小概率值。

## 参考回答

```python
import math


def log_softmax(logits):
    # 稳定 log-softmax：直接返回 log 概率，不生成中间的指数概率值
    m = max(logits)
    log_sum_exp = m + math.log(sum(math.exp(x - m) for x in logits))
    return [x - log_sum_exp for x in logits]


def cross_entropy_loss(logits, targets, reduction="mean", ignore_index=None):
    # logits: 单样本 [V]（targets 为 int）或批次 [B, V]（targets 为长度 B 的列表）
    # reduction: "mean"（忽略 ignore_index 后求均值）/ "sum" / "none"
    single = not isinstance(targets, list)
    batch = [logits] if single else logits
    target_list = [targets] if single else targets

    if len(batch) != len(target_list):
        raise ValueError(f"样本数 {len(batch)} 与标签数 {len(target_list)} 不一致")
    if reduction not in ("mean", "sum", "none"):
        raise ValueError(f"不支持的 reduction: {reduction}")

    losses = []
    for row, target in zip(batch, target_list):
        if ignore_index is not None and target == ignore_index:
            continue
        if not row or not 0 <= target < len(row):
            raise ValueError(f"标签 {target} 不在有效类别范围 [0, {len(row)}) 内")
        ls = log_softmax(row)
        losses.append(-ls[target])

    if reduction == "none":
        return losses
    if not losses:
        return 0.0
    total = sum(losses)
    return total if reduction == "sum" else total / len(losses)


if __name__ == "__main__":
    print("target=2:", cross_entropy_loss([2.0, 1.0, 0.1], 2))        # 约 2.31703
    print("target=0:", cross_entropy_loss([2.0, 1.0, 0.1], 0))        # 约 0.41703
    print("极端下溢测试:", cross_entropy_loss([0.0, -1000.0], 1))      # 精确约 1000.0

    batch_logits = [[2.0, 1.0, 0.1], [0.5, 2.5, 0.2], [1.0, 2.0, 3.0]]
    batch_targets = [2, 1, -100]
    print("批次各样本损失:", cross_entropy_loss(batch_logits, batch_targets, reduction="none", ignore_index=-100))
    print("忽略 -100 后的均值:", cross_entropy_loss(batch_logits, batch_targets, ignore_index=-100))
```

对照官方算子：在 PyTorch 里，上面 `cross_entropy_loss` 等价于 `torch.nn.functional.cross_entropy(torch.tensor(logits), torch.tensor(targets), ignore_index=-100 if ignore_index is not None else ...)`。注意 `F.cross_entropy` 接收的必须是**未过 Softmax 的 logits**，如果你先手动做了 Softmax 再传给 `F.cross_entropy`，等于多算了一次指数归一化，损失会明显偏小。

## 复杂度分析

设单样本类别数（词表大小）为 $V$，批次大小为 $B$，$N = B \cdot V$ 为总元素数。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `log_softmax`（一行） | $O(V)$ | $O(V)$（返回的列表） | 求 `max`、`exp` 求和、构造 `x - lse` 列表各扫一遍，共 $O(V)$ |
| `cross_entropy_loss` | $O(N)$ | $O(V + B)$ 额外空间 | 每行算一次 `log_softmax`（返回的 `ls` 在下一轮循环被覆盖，峰值只驻留一行 $O(V)$，乘积级可视为 $O(V)$ 工作缓冲）；`losses` 列表存最多 $B$ 个损失值，求和时再扫 $O(B)$ |

补充：上面为了演示 `log_softmax` 复用而构造了 `ls` 列表；纯算标量损失时可以只累加 `exp` 不建列表，把单样本工作缓冲降到 $O(1)$，面试时说明这一点即可。

## 关键知识点与面试追问

### 1. Cross Entropy 和 KL 散度是什么关系？

KL 散度衡量用分布 $q$ 近似真实分布 $p$ 时的信息损失：

$$D_{KL}(p \| q) = \sum_k p_k \log\frac{p_k}{q_k} = \underbrace{\sum_k p_k \log q_k}_{-\text{CE}(p, q)} - \underbrace{\sum_k p_k \log p_k}_{\text{熵 } H(p)} \quad \Longrightarrow \quad \text{CE}(p, q) = H(p) + D_{KL}(p \| q)$$

训练时标签 $p$ 固定，其信息熵 $H(p)$ 是常数，所以**最小化交叉熵等价于最小化 $D_{KL}(p \| q)$**——这就是为什么 LLM 预训练/微调直接最小化交叉熵损失（等价于最大似然估计），而蒸馏时若软标签来自固定教师模型，交叉熵与 KL 散度也只差一个常数梯度为零的项。

### 2. `ignore_index` 全部命中或标签越界时怎么办？

- **全部被 `ignore_index` 跳过**：`losses` 为空列表，我们的代码返回 `0.0`（PyTorch 返回 `nan`，因为 `0 / 0` 未定义）。如果上游接反向传播，要留意 PyTorch 在全忽略 batch 下梯度可能出现 `NaN` 的工程坑；面试手写下主动说明「返回 `0.0` 防止除零，训练里应保证 batch 内至少有一个有效 token」是加分项。
- **标签越界（负数但不是 `ignore_index`，或 $\ge V$）**：主动抛 `ValueError`，别让它像 Python 负数索引那样静默取到倒数第几个元素——比如 `target = -1` 会被 Python 当成最后一个类别，属于极难排查的静默 bug。

### 3. Label Smoothing（标签平滑）是什么？公式怎么改？

真实标签硬邦邦地非 0 即 1，会让模型对正确类的 logit 极度自信、拉大 logits 尺度。Label Smoothing 把目标分布改成 $(1-\varepsilon)$ 分给正确类、$\varepsilon$ 平滑分给所有类别（PyTorch 做法：每类分 $\varepsilon / V$）：

$$L_{\text{smooth}} = (1 - \varepsilon)\,(-\log p_y) + \varepsilon \cdot \left(-\frac{1}{V}\sum_{k=1}^{V} \log p_k\right)$$

实现时手上有 `log_softmax(row)` 列表，算两个期望求和即可。它等价于把 one-hot 标签换成平滑后的软标签再算交叉熵，常用于提升泛化与模型校准（注意在知识蒸馏里对 teacher 软标签平滑过多会抹平暗知识，需要权衡）。

### 4. 为什么不用 MSE 做分类损失？

分类输出是离散概率分布，MSE 对「把正确类概率从 0.99 推到 0.999」和「从 0.5 推到 0.51」的梯度形状远不如交叉熵贴合概率解释；配合 Sigmoid/Softmax 时 MSE 还容易在预测错得很离谱时遇到饱和区梯度消失（$\sigma'$ 趋近 0），而交叉熵配合 Softmax 对 logit $z_k$ 的梯度非常简洁：

$$\frac{\partial L}{\partial z_k} = p_k - \mathbb{1}[k = y]$$

预测概率减去真实 one-hot——**错得越离谱梯度越大，学起来越快**。这个梯度式子在面试里手写推导很加分。

**参考资料**：[PyTorch CrossEntropyLoss 文档](https://docs.pytorch.org/docs/stable/generated/torch.nn.CrossEntropyLoss.html)、[数值稳定 Softmax](#/doc/q-coding-stable-softmax)。
