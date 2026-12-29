{"id":"q-coding-layernorm-rmsnorm","title":"如何手写 LayerNorm 与 RMSNorm？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 LayerNorm 与 RMSNorm：LayerNorm 对最后一维减均值、除标准差 sqrt(var+eps) 再加可学 gamma/beta；RMSNorm 不减均值、只除以均方根 sqrt(mean(x^2)+eps) 乘 gamma，无 beta。附 [1,2,2,4] 手算对比、eps 放根号内原因、Pre-LN/Post-LN 与两者不变性差异。","tags":["手撕算法","大模型原理","归一化"],"related":["q-coding-multi-head-attention","q-coding-stable-softmax","q-llm-bert-gpt"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 75 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（区分均值中心化与均方根归一化，处理 epsilon）取自原题面；纯 Python 标准库实现，支持一维向量与二维批次。","updatedAt":"2026-12-29T05:42:05.000Z"}

## 题目信息

- **题目 ID**：`q-coding-layernorm-rmsnorm`
- **对应原题**：无，大模型基础算子手写题
- **考点**：归一化
- **优先级**：S
- **练习要求**：区分均值中心化与均方根归一化；处理 epsilon。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/05_layernorm_and_softmax.py)

### 题目描述

分别实现 `LayerNorm` 和 `RMSNorm` 两个类：

- 初始化传入特征维度 `dim`，内部维护可学习的缩放参数 `gamma`（初始全为 `1.0`）和（仅 LayerNorm 的）平移参数 `beta`（初始全为 `0.0`），以及数值稳定超参 `eps`（LayerNorm 默认 `1e-5`，RMSNorm 默认 `1e-6`）；
- 调用实例（实现 `__call__`）时支持传入单条向量 `[D]` 或一个批次 `[B, D]`，**只沿最后一维（特征维 `D`）做归一化**；输入行长度与 `dim` 不符时抛 `ValueError`。

**手算对照**：输入向量 `x = [1, 2, 2, 4]`（`D = 4`，`eps` 极小暂忽略）：

- `LayerNorm`：均值 `2.25`、方差 `1.1875`、标准差约 `1.0897` → 输出约为 `[-1.1471, -0.2294, -0.2294, 1.6059]`（均值 0、方差 1）；
- `RMSNorm`：平方均值 `6.25`、均方根恰好是 **`2.5`** → 直接相除得到 **`[0.4, 0.8, 0.8, 1.6]`**（均值不为 0）。

## 题目分析

### 1. 为什么深度网络里要做归一化

神经网络每一层都在改变激活值的尺度：如果某层输出忽大忽小，传给 Softmax 会让梯度饱和，传给下一层权重会让反向传播梯度要么爆炸要么消失，迫使学习率调得极小。

LayerNorm 的思路是：**不管输入原来在什么位置、什么尺度，把它重新拉成均值 0、方差 1 的标准分布，再用可学习的 `gamma` 和 `beta` 把模型需要的偏移和缩放学回来**（让网络自己决定这一层最优的分布形状，而不是硬性锁死在标准正态）。

### 2. LayerNorm：先中心化，再标准化

公式（对单条样本的 $D$ 个特征计算统计量）：

$$\mu = \frac{1}{D}\sum_{i=1}^{D} x_i, \qquad \sigma^2 = \frac{1}{D}\sum_{i=1}^{D}(x_i - \mu)^2$$

$$y_i = \frac{x_i - \mu}{\sqrt{\sigma^2 + \epsilon}} \cdot \gamma_i + \beta_i$$

三个关键点：

- **方差用总体方差（除以 $D$，不是 $D-1$）**：这与 PyTorch `nn.LayerNorm` 一致，我们是对完整特征向量做变换，不是在抽样估计总体统计量。
- **epsilon 加在根号里面（`sqrt(var + eps)`）**：作用是在方差为 `0`（比如整行所有特征值完全相同）时防止除以 `0`，同时保证梯度平滑可导。如果写成 `sqrt(var) + eps`，导数在 `var → 0` 附近依然奇异（$1/\sqrt{\text{var}}$ 发散），数值保护效果差很多。
- **gamma 乘在分子缩放之后，最后加 beta**：`gamma` 负责恢复特征维各自的尺度，`beta` 负责恢复平移。

### 3. RMSNorm：砍掉均值中心化，只保留尺度归一化

RMSNorm（Root Mean Square Layer Normalization）的出发点是：**LayerNorm 的收益主要来自「缩放不变性」，而「减均值再归一」这部分计算既费时收益又有限**。于是直接砍掉减均值和 `beta`，只按均方根缩放：

$$\text{ms} = \frac{1}{D}\sum_{i=1}^{D} x_i^2, \qquad y_i = \frac{x_i}{\sqrt{\text{ms} + \epsilon}} \cdot \gamma_i$$

同样是 `x = [1, 2, 2, 4]`：它的重心在 `2.25` 处偏正，LayerNorm 会先把它掰到以 0 为中心；RMSNorm 根本不管中心在哪，只量一下「整体幅度有多大」（`2.5`），把所有数除以 `2.5` 缩到合适量级，所以输出均值是 `0.8` 而不是 `0`。

因为少算一遍均值、少做 $D$ 次减法和平方差累加，RMSNorm 在 GPU 融合 kernel（如 Llama 里的 fused RMSNorm）里比 LayerNorm 快约 10%~15% 归一化耗时，效果在大模型上几乎无损——这也是 LLaMA、Qwen、Gemma 等主流开源大模型纷纷采用它的原因。

![同一输入向量 [1,2,2,4] 分别走 LayerNorm 和 RMSNorm 两条流程：LayerNorm 经过减均值 2.25、除以标准差、乘 gamma 加 beta 输出零均值向量；RMSNorm 跳过均值减法，直接除以均方根 2.5 乘 gamma 得到 0.4/0.8/0.8/1.6](/media/q-coding-layernorm-rmsnorm.svg)

图 1　LayerNorm 与 RMSNorm 对照：差别就在「减不减均值」，epsilon 都放在根号内。

## 参考回答

```python
import math


class LayerNorm:
    def __init__(self, dim, eps=1e-5):
        if dim <= 0:
            raise ValueError("dim 必须为正整数")
        self.dim = dim
        self.eps = eps
        self.gamma = [1.0] * dim
        self.beta = [0.0] * dim

    def _norm_row(self, row):
        if len(row) != self.dim:
            raise ValueError(f"特征维应为 {self.dim}，实际为 {len(row)}")
        mean = sum(row) / self.dim
        var = sum((x - mean) ** 2 for x in row) / self.dim
        denom = math.sqrt(var + self.eps)
        return [(x - mean) / denom * g + b for x, g, b in zip(row, self.gamma, self.beta)]

    def __call__(self, x):
        if not x:
            return []
        if not isinstance(x[0], list):
            return self._norm_row(x)
        return [self._norm_row(row) for row in x]


class RMSNorm:
    def __init__(self, dim, eps=1e-6):
        if dim <= 0:
            raise ValueError("dim 必须为正整数")
        self.dim = dim
        self.eps = eps
        self.gamma = [1.0] * dim

    def _norm_row(self, row):
        if len(row) != self.dim:
            raise ValueError(f"特征维应为 {self.dim}，实际为 {len(row)}")
        ms = sum(x * x for x in row) / self.dim
        denom = math.sqrt(ms + self.eps)
        return [x / denom * g for x, g in zip(row, self.gamma)]

    def __call__(self, x):
        if not x:
            return []
        if not isinstance(x[0], list):
            return self._norm_row(x)
        return [self._norm_row(row) for row in x]


if __name__ == "__main__":
    x = [1.0, 2.0, 2.0, 4.0]
    print("LayerNorm:", [round(v, 4) for v in LayerNorm(4)(x)])
    print("RMSNorm:  ", [round(v, 4) for v in RMSNorm(4)(x)])

    # 常数向量测试（方差为 0，检验 eps 防除零）
    c = [5.0, 5.0, 5.0]
    print("全同元素 LayerNorm:", LayerNorm(3)(c))   # [0.0, 0.0, 0.0]
    print("全同元素 RMSNorm:  ", RMSNorm(3)(c))      # 非零但有限，不除零
```

几个说明：

- **统计量沿最后一维、逐样本独立计算**：对一个 batch 里的每一行各自算 `mean` 和 `var`，样本与样本之间互不干扰——这一点和 BatchNorm 正好相反（BatchNorm 是对同一特征跨 batch 所有样本算均值方差）。
- **可学习参数 `gamma` / `beta` 存在实例属性上**：笔试里没有 `nn.Parameter` 就用普通 Python 列表保存，标出它是「训练时更新的参数、推理时固定」，并演示在 `__init__` 初始化即可；面试官若要求模拟更新 `gamma`，直接修改 `ln.gamma[i]` 下次调用就会生效。
- **全零向量输入（`x = [0, 0, ...]`）**：两者分母都是 `sqrt(0 + eps) > 0`，输出全是 `0.0`，不会除零。

## 复杂度分析

设输入共有 $B$ 行（batch 大小，单向量时 $B=1$），特征维度为 $D$，$N = B \cdot D$。

| 操作 | 时间复杂度 | 空间复杂度（不含输出） | 依据 |
| --- | --- | --- | --- |
| `LayerNorm` | $O(N)$ | $O(D)$（一行临时统计复用，不算返回的新列表） | 每行求 `mean`（一趟 $D$ 次加法）、求 `var`（一趟 $D$ 次乘加）、算结果（一趟 $D$ 次乘除加减），常数趟扫描 |
| `RMSNorm` | $O(N)$ | $O(D)$（同上） | 每行只求一趟 `sum(x*x)` 和一趟结果，比 LayerNorm 少一趟均值累加和一趟平方差累加 |

两者渐进复杂度都是 $O(B \cdot D)$，RMSNorm 的优势在于**减少了算术运算次数与中间变量**（硬件上主要是融合 kernel 减少显存读写往返），而不是降低大 O 阶。

## 关键知识点与面试追问

### 1. LayerNorm 和 RMSNorm 在「平移」与「缩放」下的不变性有什么差别？

- **对输入整体放大 $k$ 倍（$x \to kx$，$k > 0$）**：两者都基本不变！
  - LayerNorm：分子 $kx - k\mu = k(x - \mu)$，分母 $\sqrt{k^2\sigma^2 + \epsilon} \approx k\sigma$（$\epsilon$ 忽略时严格不变），$k$ 约掉了；
  - RMSNorm：分子 $kx$，分母 $\sqrt{k^2 \cdot \text{ms} + \epsilon} \approx k \cdot \text{rms}$，$k$ 同样约掉。
- **对输入整体加一个常数偏移（$x \to x + c$）**：**只有 LayerNorm 不变**，RMSNorm 会变！因为 LayerNorm 先减了均值 $\mu + c$ 把偏移抵消了，而 RMSNorm 没有减均值，加上 $c$ 后向量的模长变了，缩放结果也跟着变。

所以可以说：LayerNorm 具有**位置平移 + 尺度缩放双重不变性**，RMSNorm 只保留了**尺度缩放不变性**。正因为如此，LayerNorm 最后一层的 `beta` 有用武之地，而 RMSNorm 只需一个 `gamma`。

### 2. BatchNorm 在 NLP / 大模型里为什么被 LayerNorm 取代？

- **BatchNorm 跨 batch 统计**：序列长度不齐（变长 padding）、batch size 小或在线推理（一次来 1 条样本）时，跨 batch 算出的均值方差噪声大且不稳定；训练时的 batch 统计量和推理时累计的全局滑动平均不一致，会造成训练-推理分布偏移（train/inference skew）。
- **LayerNorm 逐样本独立归一化**：跟 batch 里有哪些其他句子完全无关，训练单卡小 batch、推理 batch=1 结果完全一致，序列长度变化也无所谓。
- 代价是 LayerNorm 不能享受 BatchNorm 那种跨样本统计的微小正则化效果，但在 Transformer 里这几乎不算缺点。

### 3. Pre-LN 和 Post-LN 有什么区别？为什么大模型都用 Pre-LN？

以一个子层（Attention 或 FFN）记为 $f$、残差输入为 $x$：

- **Post-LN（原始 Transformer 论文）**：$y = \text{LN}(x + f(x))$。残差主干每过一层就被 LayerNorm 重新归一化一次，深层堆叠（如几十上百层）时靠近输出端的梯度尺度容易失衡，经常需要**学习率 warm-up（预热）**，否则训练初期容易发散。
- **Pre-LN（现代 GPT / LLaMA 等主流大模型）**：$y = x + f(\text{LN}(x))$。残差通路 $x$ 本身**从第一层直通最后一层，中间不被 LayerNorm 缩放**，梯度可以顺畅地一路回传到底层，深层训练稳定得多，大模型训练几乎必用 Pre-LN（包括 GPT-2/3、LLaMA 等）。
- Pre-LN 的小副作用是：因为残差主干不断累加，越往后主干向量的方差越大，最后一层输出之后通常还要在最终 LM Head（输出 logits 的线性层）**前面再补一个 final LayerNorm / RMSNorm** 收口——读模型代码时能看到 `model.norm` 就是这个最终归一化层。Transformer 架构背景可结合 [BERT、GPT 与原始 Transformer 区别](#/doc/q-llm-bert-gpt) 一起复习。

### 4. RMSNorm 有偏置项 beta 吗？Gemma 的变体又有什么不同？

标准 RMSNorm **只有缩放权重 `gamma`（weight），没有 `beta`**（RMSNorm 原论文指出重中心化的 `beta` 贡献极小，去掉后更简洁）。不过有些实现（或特定模型的配置项）会把 RMSNorm 包装成和 LayerNorm 一样的接口，保留 `bias` 参数名——面试时以「标准 RMSNorm 无 bias，只有 gamma」为准。另外 Google Gemma 系列用了「零中心 `gamma`」技巧（存的是 `gamma - 1`，计算时乘 `(1.0 + gamma)`），目的是让参数初始增量为 0、正则化直接作用在偏离恒等变换的距离上，属于可选了解项，不用写进主代码里。

**参考资料**：[参考实现](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/05_layernorm_and_softmax.py)、[PyTorch LayerNorm 文档](https://pytorch.org/docs/stable/generated/torch.nn.LayerNorm.html)、[RMSNorm 论文（arXiv:1910.07467）](https://arxiv.org/abs/1910.07467)。
