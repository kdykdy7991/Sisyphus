{"id":"q-sparse-attention-complexity","title":"长上下文的 Attention 复杂度是多少？Sparse Attention 有哪些典型做法？滑动窗口与全局 Token 的组合有什么缺点？","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"整理长上下文 Attention 的计算与空间复杂度、Sparse Attention 四类典型做法（滑动窗口/全局/块稀疏/随机），分析 Window + Global 的三个缺点，并辨析 FlashAttention、Decode 阶段与逐层感受野三个常见追问。","tags":["Sparse Attention","滑动窗口","全局 Token","复杂度","FlashAttention","KV Cache","长上下文"],"related":["q-llm-flash-paged-attention","q-llm-kv-cache","q-llm-attention","q-llm-position-mask","q-inference-flash-vs-paged","q-llm-vllm-scheduler"],"stage":"核心原理","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；复杂度公式与三种因果注意力模式为通用技术口径，图 1 为 12×12 教学示意，窗口大小 3、全局 Token 取第 1/7 个均为绘图举例，不代表具体模型配置。","updatedAt":"2026-12-24T09:22:25.000Z"}

## 考察意图

长上下文是大模型原理与推理部署的交叉高频考点。面试官通常分三层追问：先要能准确写出标准 Self-Attention 的时间/空间复杂度并说明 $N$、$d$ 的含义；再列举 Sparse Attention 的典型范式，看候选人是否理解「限制注意力范围」这一共同思路；最后落到 Window + Global 组合的代价，并用 FlashAttention、Decode 阶段复杂度、逐层感受野三个追问检验候选人是否把「稀疏化」与「算子优化」「KV Cache」「多层传播」混为一谈。

## 参考回答

标准 Self-Attention 中，每个 Token 都需要与其他可见 Token 计算注意力，因此计算复杂度为 $O(N^2d)$，传统实现的注意力矩阵空间复杂度为 $O(N^2)$。其中 $N$ 是序列长度，$d$ 是特征维度。

Sparse Attention 通过限制每个 Token 的注意力范围，减少计算量，典型做法包括：

- Sliding Window Attention（滑动窗口）： 每个 Token 只关注附近的 Token。
- Global Attention（全局注意力）： 设置少量全局 Token，承担跨区域的信息交互。
- Block Sparse Attention（块稀疏注意力）： 将序列划分为多个块，只计算特定块之间的注意力。
- Random Attention（随机注意力）： 随机建立部分远距离连接，增强跨区域信息交互。

滑动窗口与全局 Token 结合，可以在降低计算复杂度的同时保留一定的全局信息交互能力，但也存在几个缺点：

- 远距离信息交互受限： 普通 Token 之间缺少直接的远距离连接，需要通过多层传播或全局 Token 间接交互。
- 全局信息瓶颈： 少量全局 Token 需要承担大量跨区域的信息传递，可能造成细节信息丢失。
- 全局 Token 选择困难： 固定的全局位置不一定能够覆盖当前任务真正需要的关键信息。

复杂度对比

假设序列长度为 $N$，窗口大小为 $W$，全局 Token 数量为 $G$，忽略特征维度。

| 模式 | 复杂度 |
| --- | --- |
| Full Attention | $O(N^2)$ |
| Sliding Window | $O(NW)$ |
| Window + Global | $O(N(W+G))$ |

普通注意力、全局注意力、不参与计算三种连接示意如下（图 1：三种因果注意力模式的计算范围对比）：

![三种因果注意力模式的计算范围对比与复杂度](/media/q-sparse-attention-complexity.svg)

当 $W$ 和 $G$ 固定时，后两种方式的注意力计算复杂度都可以随序列长度线性增长。

### 常见追问

1. **FlashAttention 属于 Sparse Attention 吗？**

不属于。FlashAttention 通过分块计算、在线 Softmax 等方式减少显存读写和中间矩阵存储，保持完整注意力的计算语义，计算复杂度仍然是 $O(N^2d)$。

2. **Decode 阶段也是平方复杂度吗？**

使用 KV Cache 后，单步 Decode 只需要计算新 Token 与历史 Token 的注意力，因此单步计算复杂度为 $O(Nd)$。Prefill 阶段的完整注意力计算仍然是 $O(N^2d)$。

3. **滑动窗口之外的 Token 就完全无法影响当前 Token 了吗？**

不一定。随着 Transformer 层数增加，信息可以通过相邻窗口逐层传播，间接扩大感受野。但这种间接传播的能力有限，难以保证远距离信息的完整保留和精确检索。

Sparse Attention 的核心思想：牺牲部分直接的 Token 间交互能力，换取更低的计算开销和更长的上下文支持。

## 深入理解

### 复杂度要按阶段与口径分开看

| 阶段 / 实现 | 计算复杂度 | 注意力矩阵显存 | 说明 |
| --- | --- | --- | --- |
| Prefill 标准 Self-Attention | $O(N^2d)$ | $O(N^2)$ | 全部输入 Token 两两可见，传统实现显式存 $N\times N$ 矩阵 |
| FlashAttention（Prefill） | $O(N^2d)$ | $O(N)$ 级 | 语义不变、FLOPs 不变，靠分块与在线 Softmax 省显存读写，见 [FlashAttention 和 PagedAttention 有什么区别？两者能一起用吗？](#/doc/q-llm-flash-paged-attention) |
| Sparse Attention（W、G 固定） | $O(N(W+G))$ | $O(N(W+G))$ | 真正减少计算量，但改变了注意力连接结构 |
| 单步 Decode（KV Cache） | $O(Nd)$ | KV Cache 为 $O(N)$ | 只算新 Token 对历史的注意力，见 [KV Cache 为什么能加速推理？为什么不缓存 Q？](#/doc/q-llm-kv-cache) |

由此可见两条优化路线正交：**FlashAttention 与 KV Cache 不改计算语义，Sparse Attention 则以牺牲直接连接为代价降复杂度**。面试中把「省显存」和「省计算」混为一谈是常见失分点；vLLM 等高并发长上下文服务的显存与调度分析见 [介绍一下 vLLM，它如何处理高并发和长上下文请求？](#/doc/q-llm-vllm-scheduler)。

### 三种因果注意力模式的连接语义

配图按因果约束（Query 只能看 $j\le i$ 的 Key）绘制三个 12×12 矩阵，蓝色为普通注意力连接、橙色为全局注意力连接、浅灰为不参与计算：

| 模式 | 每个 Query 可见的 Key | 为什么能降复杂度 |
| --- | --- | --- |
| Full Attention | 当前及之前全部 Token | 无限制，故 $O(N^2)$ |
| Sliding Window（窗口 3） | 主对角线及其下方两条对角线 | 每个 Token 只看常数个 $W$ 邻居，故 $O(NW)$ |
| Window + Global（全局取第 1、7 个） | 局部窗口 + 全局 Token 的行列连接（全局颜色优先，且不得越过主对角线） | 少量全局 Token 提供跨区域通路，故 $O(N(W+G))$ |

窗口大小为 3、全局 Token 取第 1 与第 7 个仅为绘图举例；真实实现中全局 Token 可以是固定位置（如序列首部）、可学习向量或按任务动态指定。因果约束保证自回归生成时不泄露未来信息，这一点与 [Transformer 如何表达 Token 的顺序？RoPE 和因果掩码有什么区别？](#/doc/q-llm-position-mask) 中的因果掩码职责一致。

### Window + Global 三个缺点的内在联系

三个缺点其实指向同一个权衡：**跨区域信息要挤过极少数全局通道**。

1. 普通 Token 之间没有直接远距连接，远距离依赖要么靠多层窗口逐层传播（感受野随层数线性扩张，且逐层衰减），要么经全局 Token 中转。
2. 全局 Token 数量 $G$ 远小于 $N$，大量跨区域信息被压缩进少数向量，形成信息瓶颈，细节容易丢失；这与长上下文检索中「关键信息被稀释」的现象同类，见 [长上下文里为什么容易出现 Lost in the Middle？](#/doc/q-rag-lost-in-the-middle)。
3. 全局位置若固定（如只用首 Token），无法保证命中当前任务真正需要的关键事实，于是引出可学习或动态全局 Token 的设计。

因此 Sparse Attention 的选择不是「复杂度越低越好」，而是在连接密度、全局通路容量与任务检索需求之间取舍；基础注意力计算口径见 [Self-Attention 与 Multi-Head Attention 的计算过程是什么？](#/doc/q-llm-attention)。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。复杂度公式、四类 Sparse Attention 做法与三个常见追问的答复均为通用技术口径；图 1 为 12×12 教学示意，其中窗口大小 3、全局 Token 取第 1/7 个、橙色全局连接的具体范围均为绘图举例，不代表任何具体模型的注意力掩码配置。具体模型的窗口大小、全局 Token 设置与是否采用稀疏注意力，应以其公开技术报告为准。
