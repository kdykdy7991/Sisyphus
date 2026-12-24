{"id":"q-attention-scaling-softmax-numerics","title":"Transformer 的 Attention 为什么要除以 √dₖ？换成别的缩放值会怎样？不缩放会怎样？Softmax 在大维度下会有什么数值问题？","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"合并回答面经第 11、12 题：推导 QKᵀ 点积方差为 dₖ 故除以 √dₖ 稳定方差，对比不缩放、除以 √dₖ、除以 dₖ 对 Softmax 分布与梯度的影响，并区分梯度饱和与指数溢出两类数值问题及对策。","tags":["Transformer","Attention","缩放点积","Softmax","数值稳定性","梯度饱和"],"related":["q-llm-attention","k-llm-architecture-training","q-coding-scaled-dot-product-attention","q-coding-stable-softmax"],"stage":"核心原理","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24），原建议将第 11、12 题合并回答","factStatus":"外部面经整理稿的合并回答，不是本人面试记录；dₖ=64 与点积 [-8, 0, 8, 16] 为教学算例，Q/K 分量独立且零均值单位方差为推导假设，不对应项目实测。","updatedAt":"2026-12-24T08:55:25.000Z"}

## 考察意图

这是大模型原理中关于数值稳定性的经典追问，原面经建议将第 11、12 题合并回答。面试官想看候选人能否从概率统计推出 √dₖ 的来源（而不是背「论文这么写」）、能否解释缩放过大或过小分别让 Softmax 走向饱和还是平坦，以及能否区分「Attention 缩放」与「减去最大值」这两个机制各自解决的问题，不把梯度饱和与指数溢出混为一谈。

## 参考回答

Scaled Dot-Product Attention 的计算公式为：

$$
\operatorname{Attention}(Q,K,V)=
\operatorname{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)V
$$

其中 $d_k$ 是 Query 和 Key 的向量维度。

假设 Q 和 K 的各分量相互独立，均值为 0，方差为 1，那么它们的点积为：

$$
q\cdot k=\sum_{i=1}^{d_k}q_i k_i
$$

其均值为 0，方差为 $d_k$，标准差为 $\sqrt{d_k}$。

因此，随着向量维度增大，点积的波动范围也会增大。除以 $\sqrt{d_k}$ 可以将方差稳定在 1 附近，避免 Attention logits 的尺度随维度增长。

### 不缩放或者换成其他缩放值会怎样？

不同缩放方式对 Softmax 的影响（以 $d_k = 64$、原始点积 $[-8, 0, 8, 16]$ 为例）：

| 缩放方式 | 点积方差 | 影响 |
| --- | --- | --- |
| 不缩放 | $d_k$ | Softmax 容易饱和，梯度趋近于零 |
| 除以 $\sqrt{d_k}$ | $1$ | 数值尺度相对稳定 |
| 除以 $d_k$ | $1/d_k$ | 注意力分布容易过于平坦，不同 Token 的相关性差异被过度削弱 |

![Attention 除以 √d_k 的推导、三种缩放对比及 Softmax 两类数值问题](/media/q-attention-scaling-softmax-numerics.svg)

### Softmax 有什么数值问题？

主要有两个问题：

第一，**梯度饱和**。当 logits 之间的差距过大时，Softmax 输出容易接近 0 或 1，导致梯度趋近于零，影响模型训练。

第二，**数值溢出**。Softmax 涉及指数运算：

$$
p_i=\frac{e^{x_i}}{\sum_j e^{x_j}}
$$

当输入数值过大时，指数运算可能发生上溢；数值过小时则可能发生下溢，在 FP16 等低精度计算中尤其需要注意。

通常采用 Numerically Stable Softmax（数值稳定的 Softmax），在计算指数前减去最大值：

$$
p_i=\frac{e^{x_i-\max(x)}}{\sum_j e^{x_j-\max(x)}}
$$

这样不会改变 Softmax 的数学结果，同时可以避免指数上溢，但极小概率仍可能下溢。

需要注意，Attention 缩放主要解决数值尺度和梯度饱和问题，减去最大值主要解决数值溢出问题。两者的作用不同。

## 深入理解

### 推导的前提与结论

在「各分量独立、均值 0、方差 1」的假设下，乘积 $q_i k_i$ 的均值为 0、方差为 $Var(q_i)Var(k_i)=1$，$d_k$ 项独立相加后方差为 $d_k$、标准差为 $\sqrt{d_k}$。因此除以 $\sqrt{d_k}$ 本质上是一次方差归一化：把 logits 的标准差拉回 1，使其不随 head 维度增大而失控。若实际模型对 Q、K 做了归一化或采用了不同的初始化与缩放策略，点积量级不再严格服从这一假设，但「按方差量级缩放」的思路不变。Self-Attention 与 Multi-Head Attention 的完整计算过程见 [Self-Attention 与 Multi-Head Attention 的计算过程是什么？](#/doc/q-llm-attention)，架构视角的说明见 [大模型架构与训练机制](#/doc/k-llm-architecture-training) 中的「Transformer 架构与两级注意力」一节。

### 三种缩放为什么分别落在饱和、稳定、平坦

以原回答的 $d_k=64$ 算例（$\sqrt{d_k}=8$，原始点积 $[-8,0,8,16]$）把三种情况摊开看：

| 缩放方式 | 缩放后 logits | Softmax 分布特征 | 后果 |
| --- | --- | --- | --- |
| 不缩放 | $[-8,0,8,16]$ | 最大 logit 占绝对优势，接近 one-hot | 饱和区梯度趋近于零，难以训练 |
| 除以 $\sqrt{d_k}=8$ | $[-1,0,1,2]$ | 权重有区分度但不极端 | 尺度稳定，梯度可用 |
| 除以 $d_k=64$ | $[-0.125,0,0.125,0.25]$ | 各 Token 权重接近均匀 | 相关性差异被抹平，注意力失去选择性 |

缩放不足与缩放过度是两端：前者让 Softmax 进入饱和区，后者让分布过于平坦。$\sqrt{d_k}$ 之所以是常用默认值，是因为它恰好抵消了点积标准差随维度的增长，而不是一个可以随便替换的魔法数；换成别的缩放值需要重新评估 logits 方差与下游梯度。

### 两类数值问题不能混为一谈

- **梯度饱和**是 Softmax 的函数性质：由 logits 之间的**差距**决定，差距越大越接近 0/1，导数 $p_i(1-p_i)$ 越小。Attention 缩放从源头控制 logits 尺度，属于模型计算设计层面的对策。
- **数值溢出**是浮点实现问题：由指数运算 $e^{x_i}$ 在有限精度下的表示范围决定，与 logits 相对差距不完全等价。减最大值使最大指数为 $e^0=1$，从而避免上溢，且因分子分母同乘常数 $e^{-\max(x)}$ 而数学结果不变；但极小项仍可能下溢为 0，在 FP16 等低精度下更明显。

两者可以叠加使用：先按 $\sqrt{d_k}$ 缩放控制尺度，再用减最大值保证数值稳定，分别解决不同层面的问题。对应的手写实现练习见 [如何手写 Scaled Dot-Product Attention（含 Causal Mask）？](#/doc/q-coding-scaled-dot-product-attention) 与 [如何手写数值稳定的 Softmax？](#/doc/q-coding-stable-softmax)。

## 证据边界

本条为他人面经问答的合并整理稿（原第 11、12 题合并回答），不是本人面试记录。推导依赖「Q、K 各分量独立且零均值单位方差」的前提，$d_k=64$ 与 $[-8,0,8,16]$ 是用于说明三种缩放差异的教学算例，不代表任何具体模型的实测 logits 或训练曲线。回答时应以推导与前提说明为主，不把算例数值当作实验结论。
