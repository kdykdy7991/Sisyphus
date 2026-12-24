{"id":"q-lora-zero-init-gradients","title":"LoRA 的 A 和 B 为什么不能同时初始化成零？","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"整理 LoRA 低秩分解 W′=W+(α/r)BA 中 A、B 不能同时零初始化的原因：链式法则下 ∂L/∂A=BᵀG 与 ∂L/∂B=GAᵀ 互相依赖对方非零值，全零导致梯度停滞；标准做法是 A 随机、B 零，兼顾初始行为一致与梯度正常传播，并辨析 A 零 B 随机的可行性。","tags":["LoRA","低秩分解","初始化","梯度传播","链式法则","PEFT"],"related":["q-jev-lora-mechanism","q-jev-qlora-peft","q-coding-lora-linear-layer","q-llm-ptq-qat","q-weight-vs-kvcache-quantization"],"stage":"核心原理","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24，原面经第 32 题）","factStatus":"外部面经整理稿，不是本人面试记录；梯度推导与初始化约定为通用技术口径，图 2 为 4×2、2×4、4×4 的梯度传播示意，假设上游梯度 G 非零。","updatedAt":"2026-12-24T09:26:00.000Z"}

## 考察意图

这是参数高效微调的高频原理题。面试官借一个「看似省事的初始化」考察候选人能否真正写出链式法则：$\partial L/\partial A=B^TG$ 与 $\partial L/\partial B=GA^T$ 揭示了 A、B 的梯度互相依赖对方非零值，全零会形成死锁；进一步还能追问「那能不能反过来 A 零、B 随机」，检验候选人是否理解标准做法只是满足「初始增量零 + 梯度可传播」两个约束的一种约定，而非唯一解。

## 参考回答

LoRA 将权重更新表示为两个低秩矩阵的乘积：

$$
W'=W+\frac{\alpha}{r}BA
$$
如果 A 和 B 同时初始化为零，那么初始权重增量为零，并且两个矩阵的梯度也都为零，导致 LoRA 参数无法通过梯度下降进行更新。

因此，标准 LoRA 通常将 A 随机初始化，将 B 初始化为零。

这样既能保证训练开始时模型的输出与原始模型一致，又能保证梯度正常传播。

### 为什么梯度会为零？

设：

$$
\Delta W=BA,\qquad
G=\frac{\partial L}{\partial \Delta W}
$$
忽略缩放系数，根据链式法则：

$$
\frac{\partial L}{\partial A}=B^TG
$$
$$
\frac{\partial L}{\partial B}=GA^T
$$
A、B 同时初始化为零时，$B=0$ 使 $\partial L/\partial A=0$，$A=0$ 使 $\partial L/\partial B=0$，两个矩阵互相「锁死」；而标准初始化下 $B=0$ 但 $A\neq0$，于是 $\partial L/\partial A=0$、$\partial L/\partial B=GA^T\neq0$，B 可以先更新，随后 A 也能获得非零梯度。

图 2：LoRA 两种初始化方式的梯度传播对比，假设上游梯度非零。

![LoRA 两种初始化方式的梯度传播对比](/media/q-lora-zero-init-gradients.svg)

### 常见追问

**为什么不将 A 初始化为零，B 随机初始化？**

从梯度传播原理上也可以实现训练，并且同样能够保证初始权重增量为零。

标准 LoRA 采用 A 随机初始化、B 零初始化的方式，但这并非唯一可行的初始化方案。

## 深入理解

### 两个约束与一个死锁

好的 LoRA 初始化要同时满足两个条件：

1. **初始输出不扰动原模型**：$\Delta W=BA=0$，只要 A、B 至少一个为零即可，并不需要两者都为零。
2. **梯度能够启动**：$\partial L/\partial A=B^TG$ 与 $\partial L/\partial B=GA^T$ 不能同时恒为零。

若 A、B 全零，$B=0$ 与 $A=0$ 分别把对方的梯度压成零，形成「谁都不动、谁也动不了」的死锁。这不是优化器或学习率的问题，而是前向分解带来的结构性零梯度。

### 为什么标准做法是 A 随机、B 零

把 $A\in\mathbb R^{r\times d}$ 随机初始化（常用 Kaiming 初始化）、$B\in\mathbb R^{d\times r}$ 置零后：

| 步骤 | A（随机） | B（全零） |
| --- | --- | --- |
| 初始 $\Delta W=BA$ | — | $=0$，输出与原模型一致 |
| 初始梯度 | $\partial L/\partial A=B^TG=0$ | $\partial L/\partial B=GA^T\neq0$ |
| 第 1 步更新后 | 仍不变 | B 变为非零 |
| 第 2 步起 | $\partial L/\partial A=B^TG\neq0$，A 开始更新 | 继续更新 |

对称地，若改为 A 零、B 随机，则第 1 步 A 先更新、B 随后获得梯度，同样能启动训练。标准选择 A 随机、B 零是一种约定，并非数学上唯一可行；LoRA 的整体机制与显存收益见 [LoRA 是如何实现参数高效微调的？为什么可以节省显存？](#/doc/q-jev-lora-mechanism)，手写实现见 [如何手写 LoRA Linear Layer？](#/doc/q-coding-lora-linear-layer)。

### 缩放系数与初始化并不冲突

完整更新为 $W'=W+\frac{\alpha}{r}BA$，缩放系数 $\alpha/r$ 只改变梯度幅值，不改变「全零导致梯度为零」的结论。它调节的是低秩更新相对于原权重的影响强度，与初始化共同决定训练初期的稳定性；QLoRA 与 PEFT 方法的对比见 [LoRA、QLoRA 和其他 PEFT 方法有什么区别？](#/doc/q-jev-qlora-peft)。

## 证据边界

本条为他人面经问答的整理稿（原第 32 题），不是本人面试记录。梯度推导、两种初始化方式的行为与常见追问答复为通用技术口径；图 2 使用 B(4×2)、A(2×4)、ΔW(4×4) 的维度示意并假设上游梯度 G 非零，具体随机分布与缩放系数取自实现约定，不同框架可能略有差异。
