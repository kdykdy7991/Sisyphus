{"id":"q-coding-lora-linear-layer","title":"如何手写 LoRA Linear Layer？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 LoRA Linear 层：冻结原权重 W，维护低秩矩阵 A [r, d_in]（随机初始化）和 B [d_out, r]（初始全 0），前向计算 y = xWᵀ + b + (alpha/r)·xAᵀBᵀ，避免显式构造 BA；提供 merge() 把增量合并进 W 返回新权重，验证合并前后输出一致（误差 < 1e-12）且合并后不修改原 W。","tags":["手撕算法","大模型原理","低秩矩阵","权重合并"],"related":["q-llm-lora-mechanism","q-lora-zero-init-gradients","q-receiver-lora-hyperparams"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 80 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（冻结原权重，计算低秩增量，验证合并前后输出一致）取自原题面；纯 Python 标准库实现，兼容与 nn.Linear 一致的 [out_features, in_features] 权重布局。","updatedAt":"2026-12-29T05:50:31.000Z"}

## 题目信息

- **题目 ID**：`q-coding-lora-linear-layer`
- **对应原题**：无，参数高效微调核心层手写题
- **考点**：低秩矩阵、权重合并
- **优先级**：S · ★
- **练习要求**：冻结原权重，计算低秩增量，验证合并前后输出一致。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/14_lora_adapter.py)

### 题目描述

实现一个 `LoRALinear` 类（权重布局与 PyTorch `nn.Linear` 保持一致：`weight` 形状为 `[out_features, in_features]`，输入行向量 `x` 前向计算 `x @ W^T + b`）：

- 初始化参数为 `weight`（`[out_features, in_features]` 的原权重）、`bias`（长度 `out_features` 列表，可选默认全 0）、秩 `r`（默认 8）、缩放系数 `alpha`（默认 16）、随机种子 `seed`；
- 内部保存冻结的原 `weight` 和 `bias`，新建两个可训练低秩矩阵：`lora_a`（形状 `[r, in_features]`，小方差正态随机初始化）和 `lora_b`（形状 `[out_features, r]`，**初始全 0**）；
- `forward(x)`：支持单条向量 `x`（形状 `[in_features]`）或批次矩阵 `x`（形状 `[T, in_features]`），计算并返回 `y = x @ (W + (alpha/r)·B·A)^T + b`；
- `merge()`：返回合并了低秩增量的新权重矩阵 `W_merged`（形状 `[out_features, in_features]`），**不修改 `self.weight`**；用 `W_merged` 直接做普通线性变换的结果必须与 `forward(x)` 一致（浮点误差 `< 1e-9`）。

## 题目分析

### 1. LoRA 的核心假设：微调带来的权重变化是「低秩」的

大模型全参数微调要把几百亿个权重全部更新，优化器还要为每个参数存梯度、动量等状态，显存开销巨大。LoRA（Low-Rank Adaptation）的想法是：预训练模型已经很强大了，针对某个下游任务微调时，权重不需要推倒重来，只需要加一个**增量 $\Delta W$**：

$$W' = W + \Delta W$$

而 $\Delta W$ 并不用 $d_{\text{in}} \times d_{\text{out}}$ 的全尺寸矩阵直接学，而是假设它可以被分解成两个**很窄**的矩阵乘积：

$$\Delta W = \frac{\alpha}{r} B A$$

- $B$ 形状是 $d_{\text{out}} \times r$，$A$ 形状是 $r \times d_{\text{in}}$，两者相乘 `B @ A` 的形状恰好是 $d_{\text{out}} \times d_{\text{in}}$（和原权重 $W$ 一样）；
- 秩 $r$ 通常很小（比如 `4, 8, 16, 64`），所以中间瓶颈只有 `r` 维——这就是「低秩分解」。

举个具体尺寸的例子：`d_in = 4096, d_out = 4096` 时，全量权重 $W$ 有 $4096 \times 4096 \approx \mathbf{1678\ 万}$ 个参数；取 `r = 8`，LoRA 只需要训练 $A, B$ 两个矩阵共 $8 \times (4096 + 4096) = \mathbf{65\ 536}$ 个参数——**不到原参数量的 0.4%**！而 $W$ 本身全程冻结不动。

### 2. 前向为什么要分两步算，而不是先算 `B @ A`

数学上两种写法等价：

$$y = x W^T + \frac{\alpha}{r} x (B A)^T = \underbrace{x W^T}_{\text{主路（冻结）}} + \frac{\alpha}{r} \underbrace{(x A^T) B^T}_{\text{旁路（低秩）}}$$

但在**训练或反向传播**时，代码里务必算 `x @ A^T @ B^T`（先算 `x @ A^T` 把维度压到 `r`，再升回 `out_features`），**绝不要显式构造 `B @ A`**：

- `B @ A` 本身要算 $d_{\text{in}} \times d_{\text{out}} \times r$ 次乘法（比如 $4096 \times 4096 \times 8 = 1.34$ 亿次），直接把这个巨型矩阵造出来就失去了低秩省计算的意义；
- 先算 `x @ A^T`（`[T, d_in] @ [d_in, r]`）只花 $T \cdot r \cdot d_{\text{in}}$，再乘 `B^T` 只花 $T \cdot r \cdot d_{\text{out}}$——两次相乘总代价是 $O(T \cdot r \cdot (d_{\text{in}} + d_{\text{out}}))$，跟参数量一样省！

只有在做**合并推理（merge）**时才把 `B @ A` 真正算出来加回 `W`（见下文「什么时候 merge」）。

### 3. 初始化：`A` 随机、`B` 全 0 的玄机

- **`lora_b` 初始化为全 `0.0`**：这样训练刚开始时 `B @ A = 0`，旁路增量严格等于 `0`，`LoRALinear` 的输出和原始预训练模型**一模一样**——微调是从原模型的行为起点开始爬坡，不会一上来就被随机噪声带偏。
- **`lora_a` 不能也全 0**：如果 `A` 和 `B` 同时全 0，反向传播时两者的梯度 $\frac{\partial L}{\partial A} \propto B^T \dots = 0$、$\frac{\partial L}{\partial B} \propto \dots A^T = 0$ 会**同时为 0**（对称死锁），参数永远学不动！所以 `A` 用小尺度随机数初始化（代码里用均值 0、标准差 $1/\sqrt{d_{\text{in}}}$ 的高斯分布）。第一步反向传播时 `B` 先拿到非零梯度开始更新，`B` 一旦非零，`A` 在下一步就有了梯度。详细推导见 [LoRA 的 A 和 B 为什么不能同时初始化为零](#/doc/q-lora-zero-init-gradients)。

### 4. `alpha / r` 缩放与合并验证

- `alpha`（缩放因子，常见设为 16 或 32）和 `r` 一起组成系数 `scaling = alpha / r`。它的作用是：**当你把秩 `r` 调大（比如从 8 改成 16）时，如果没有 `alpha/r` 缩放，`BA` 的数值尺度会跟着翻倍、导致学习率等效变大、超参要重调**；乘上 `alpha/r` 后，不同秩 `r` 下 LoRA 分支的有效学习强度大致保持稳定（`alpha` 常设为 `r` 的 1~2 倍）。
- **`merge()` 为什么前后输出一致**：因为线性变换满足分配律——
  $$x W^T + \frac{\alpha}{r} x (BA)^T = x\left(W + \frac{\alpha}{r} BA\right)^T$$
  把 $\Delta W = \frac{\alpha}{r} BA$ 预先加到 $W$ 上，再拿合并后的完整权重算一次矩阵乘法，跟「主路 + 旁路」算两次再加起来结果**数学上恒等**。推理时如果只做单模型部署、不需要随时切换不同 adapter，合并后能省掉旁路的额外计算，推理速度与原始模型完全一致（零额外延迟）。

![左侧前向双分支结构图：主路 x 乘冻结的 W^T，旁路 x 依次乘 A^T（r×d_in 随机初始化）与 B^T（d_out×r 初始全零）后乘 alpha/r，两路相加输出 y；右侧展示 r=2 时 4096 维场景的参数压缩比例、A 随机 B 全零初始化原因，以及 merge 后 W'=W+(alpha/r)BA 输出与未合并一致的验证](/media/q-coding-lora-linear-layer.svg)

图 1　LoRA 双分支前向结构、低秩参数压缩与合并等价性示意。

## 参考回答

```python
import math
import random


class LoRALinear:
    # 权重布局对齐 nn.Linear：weight 形状 [out_features, in_features]，y = x @ W^T + b
    def __init__(self, weight, bias=None, r=8, alpha=16, seed=42):
        if r <= 0:
            raise ValueError(f"秩 r 必须为正整数，收到 r={r}")
        self.out_features = len(weight)
        self.in_features = len(weight[0])
        if any(len(row) != self.in_features for row in weight):
            raise ValueError("weight 各行长度必须相等，且为 [out_features, in_features]")
        if alpha < 0:
            raise ValueError("alpha 不能为负数")

        # 1. 冻结原权重与偏置（不改动原列表内容；浅引用即可，业务里绝不就地改它们）
        self.weight = [list(row) for row in weight]  # 拷贝一份托管，外部原数组也不受影响
        self.bias = list(bias) if bias is not None else [0.0] * self.out_features
        if len(self.bias) != self.out_features:
            raise ValueError("bias 长度必须等于 out_features")

        # 2. 低秩矩阵：A [r, in_features] 随机初始化，B [out_features, r] 全零初始化
        self.r = r
        self.alpha = alpha
        self.scaling = alpha / r
        rng = random.Random(seed)
        std = 1.0 / math.sqrt(self.in_features)
        self.lora_a = [[rng.gauss(0.0, std) for _ in range(self.in_features)] for _ in range(r)]
        self.lora_b = [[0.0 for _ in range(r)] for _ in range(self.out_features)]

    def _forward_row(self, x):
        if len(x) != self.in_features:
            raise ValueError(f"输入维度应为 {self.in_features}，实际为 {len(x)}")

        # 主路：y_base = x @ W^T + bias（W 是 [out, in]，逐行点积即可）
        y_base = [
            sum(w_ij * x_i for w_ij, x_i in zip(w_row, x)) + b
            for w_row, b in zip(self.weight, self.bias)
        ]

        # 旁路：先算 x @ A^T 得长度为 r 的中间向量 h，再算 h @ B^T，绝不先算 B @ A
        h = [
            sum(a_pi * x_i for a_pi, x_i in zip(a_row, x))
            for a_row in self.lora_a
        ]
        y_lora = [
            sum(b_jp * h_p for b_jp, h_p in zip(b_row, h))
            for b_row in self.lora_b
        ]

        return [yb + self.scaling * yl for yb, yl in zip(y_base, y_lora)]

    def forward(self, x):
        if not x:
            return []
        if isinstance(x[0], list):
            return [self._forward_row(row) for row in x]  # 批次 [T, in] -> [T, out]
        return self._forward_row(x)

    __call__ = forward

    def merge(self):
        # W_merged = W + (alpha / r) * B @ A，返回新矩阵，不修改 self.weight
        merged = [list(row) for row in self.weight]
        for j in range(self.out_features):
            for i in range(self.in_features):
                delta = sum(self.lora_b[j][p] * self.lora_a[p][i] for p in range(self.r))
                merged[j][i] += self.scaling * delta
        return merged


def plain_linear(x, weight, bias):
    # 普通线性层：用合并后的权重直接算 y = x @ W_merged^T + bias
    rows = x if isinstance(x[0], list) else [x]
    out = [
        [sum(w_ij * xi for w_ij, xi in zip(w_row, row)) + b for w_row, b in zip(weight, bias)]
        for row in rows
    ]
    return out if isinstance(x[0], list) else out[0]


if __name__ == "__main__":
    W0 = [[0.5 * (i + j) - 1.0 for i in range(8)] for j in range(6)]
    b0 = [0.1 * j for j in range(6)]
    layer = LoRALinear(W0, bias=b0, r=2, alpha=4)  # scaling = 4/2 = 2
    x = [[0.2 * (t + i) for i in range(8)] for t in range(3)]

    # 初始 B=0：LoRA 输出应与原线性层完全一致
    print("初始 B=0 未扰动原模型:", layer.forward(x) == plain_linear(x, W0, b0))

    # 模拟训练后 B 变成非零值（真实场景由反向传播梯度更新 A、B）
    rng = random.Random(123)
    layer.lora_b = [[rng.gauss(0, 0.1) for _ in range(2)] for _ in range(6)]
    W0_snapshot = [row[:] for row in layer.weight]

    y_lora = layer.forward(x)
    W_merged = layer.merge()
    y_merged = plain_linear(x, W_merged, b0)

    max_err = max(abs(a - b) for r1, r2 in zip(y_lora, y_merged) for a, b in zip(r1, r2))
    print("最大绝对误差:", max_err)
    print("合并前后一致 (误差 < 1e-9):", max_err < 1e-9)
    print("原冻结权重未被修改:", layer.weight == W0_snapshot)
```

几个说明：

- **为什么 `__init__` 里把 `weight` 拷贝了一份**：原题要求是「冻结原权重」。拷贝托管后，即使调用方在外部不小心改了他们传进来的列表，也不会污染层内部权重；而内部同样绝不对 `self.weight` 做就地加减（`merge` 里用 `merged[j][i] += ...` 是在新建的 `merged` 副本上操作）。
- **`__call__ = forward` 的写法**：写在类体内等价于给实例重载 `__call__`，之后写 `layer(x)` 和 `layer.forward(x)` 完全等价（跟 PyTorch `nn.Module` 的调用习惯一致）。
- **模拟训练 vs 真训练**：demo 里直接给 `lora_b` 赋非随机零值只是为了立刻验证「非零增量下合并依然等价」。真正微调时，`lora_a` 和 `lora_b` 通过梯度下降更新（`self.weight` 从优化器参数组里剔除，只把 `lora_a, lora_b` 传给 `optimizer` 冻结生效）。

## 复杂度分析

设 `in_features = d_in`，`out_features = d_out`，秩为 `r`，输入 token 数为 `T`。

| 阶段 / 操作 | 时间复杂度 | 可训练参数量 / 额外空间 | 依据 |
| --- | --- | --- | --- |
| 未合并 `forward` | $O(T \cdot d_{\text{in}} \cdot d_{\text{out}}) + O(T \cdot r \cdot (d_{\text{in}} + d_{\text{out}}))$ | 可训练参数 $r(d_{\text{in}} + d_{\text{out}})$，冻结参数 $d_{\text{in}}d_{\text{out}}$；输出与中间 `h` 占 $O(T d_{\text{out}})$ | 主路一次全矩阵乘加 $T \cdot d_{\text{in}} d_{\text{out}}$；旁路先压到 $r$ 维再升回，避免显式算 `B @ A`（若先算 `BA` 仅算矩阵就要 $O(r \cdot d_{\text{in}} \cdot d_{\text{out}})$） |
| `merge()`（一次性） | $O(r \cdot d_{\text{in}} \cdot d_{\text{out}})$ | 新权重矩阵 $O(d_{\text{in}} d_{\text{out}})$（返回副本） | 对 `out × in` 个位置各累加 `r` 个乘积项 |
| 合并后 `forward` | $O(T \cdot d_{\text{in}} \cdot d_{\text{out}})$ | 与原 `nn.Linear` 完全一样（旁路已消失） | 只做一次普通全矩阵乘法，无额外旁路开销 |

## 关键知识点与面试追问

### 1. LoRA 到底怎么节省训练显存？只是参数少了一点吗？

最大的显存节省不是来自权重本身，而是来自**优化器状态和激活梯度**：

- **优化器状态**：用 AdamW 训练时，每个可训练参数除了自身权重，还要在显存里常驻一阶动量（momentum）和二阶动量（variance）两份额外浮点数（混合精度训练下权重+梯度+Adam 状态加起来每个参数要占十几到二十字节显存）。全量微调 7B 模型光模型+优化器状态就要上百 GB 显存；LoRA 只更新占总参数 0.1%~2% 的低秩参数，这部分优化器状态和梯度显存直接缩小两个数量级，单张消费级显卡（如 24GB 4090）就能微调 7B 模型。
- **冻结主路的梯度**：因为 $W$ 不需要梯度，反向传播不用为 $W$ 保存和累加权重梯度（但**注意**：输入激活 $x$ 的梯度在多层 LoRA 串联时仍要往回传穿过冻结层，所以激活值显存仍需视 batch/序列长度配置而定，配合 gradient checkpointing 进一步压显存）。

相关选型与 QLoRA 对比可参考 [LoRA 机制与参数高效微调](#/doc/q-llm-lora-mechanism)、[QLoRA 与 LoRA 区别](#/doc/q-llm-qlora-mechanism)。

### 2. `merge()` 合并之后还能「卸载」LoRA 回到原模型吗？和 QLoRA 结合时能直接 merge 吗？

- **未量化（FP16/BF16/FP32）场景**：合并是加减一个低秩矩阵，你把保存的原权重 `W_original` 备份好，卸载时直接 `W = W_original` 就能完全还原；切换不同任务的 LoRA adapter 时，`unmerge()`（从当前权重减去 `(alpha/r)BA`）再挂新 adapter 也很常见。
- **QLoRA（基座权重是 4-bit 量化）场景**：**不建议直接在有损的 4-bit 权重上 merge/unmerge 再反量化**，因为 `dequantize(quantize(W + ΔW))` 会引入二次量化误差、甚至 `unmerge` 做减法后再量化无法恢复原权重。QLoRA 推理如果要合并，通常先反量化成 FP16 再合并存成新模型（合并后模型不再是 4-bit 大小）；或者推理时保持「4-bit 基座 + FP16 LoRA 旁路」的未合并形式运行，同样能享受量化显存优势。

### 3. 实践中 LoRA 一般加在哪些模块上？`r` 和 `alpha` 怎么选？

- **挂载位置（`target_modules`）**：最经典的是注意力层的 `q_proj` 和 `v_proj`（LoRA 原论文发现只调这两个性价比极高）；追求更好效果时常把 `q, k, v, o` 四个注意力投影都加上，资源充裕时连同 FFN 的 `gate_proj, up_proj, down_proj`（MLP 投影）一起调。词嵌入层和最终 LM Head 参数量极大，一般不挂 LoRA。
- **`r` 的选择**：简单风格适配或数据量小时 `r = 8` 或 `16` 足够；复杂领域知识注入或数据量大时升到 `r = 32 / 64`。秩太大容易过拟合小数据集，还失去了省显存的本意。
- **`alpha` 与 `r` 的搭配**：常见经验法则是 `alpha = 2 * r`（如 `r=8, alpha=16`；`r=16, alpha=32`），这样 `scaling = 2` 让低秩分支初始梯度步幅适中。若想让 `r` 翻倍时缩放更稳健，也有工作（如 rsLoRA）建议改用 `alpha / √r` 缩放。超参经验可参考 [LoRA 的 R、Alpha 作用与取值](#/doc/q-receiver-lora-hyperparams)。

### 4. LoRA 旁路里常加 Dropout 是放在哪里的？`merge()` 后怎么处理？

LoRA 里常加 `dropout`（比如 `lora_dropout=0.05`），它作用在**旁路输入 `x` 进入 `lora_a` 之前**：`h = Dropout(x) @ A^T`，用来防止小数据集微调时低秩参数过拟合。注意它是**随机置零训练输入**的，只在训练模式开启；`merge()` 合并权重只发生在**推理阶段**（Dropout 关闭、恒等直通），所以合并逻辑本身完全不用考虑 Dropout。这也再次体现了「训练时开旁路做正则，推理时合进主路零开销」的分工。

**参考资料**：[LoRA 原论文（arXiv:2106.09685）](https://arxiv.org/abs/2106.09685)、[LoRA 原理解析](#/doc/q-llm-lora-mechanism)、[参考实现](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/14_lora_adapter.py)。
