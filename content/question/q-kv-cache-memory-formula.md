{"id":"q-kv-cache-memory-formula","title":"KV Cache 显存如何计算？公式与实例计算。","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"整理 KV Cache 显存通用公式 M=2×L×H_kv×D_h×N×B×S 及各项含义，给出 GQA 32 层 / 8 KV Head / 128 / 32K / BF16 / 并发 4 的完整实例（128 KiB/token、4 GiB/序列、16 GiB 总计），并列出六个可编辑参数与精度切换的计算器规格，以及为何用 KV Head 与公式适用边界两个常见追问。","tags":["KV Cache","显存计算","GQA","BF16","并发","精度"],"related":["q-llm-kv-heads-memory","q-llm-inference-sizing","q-cache","q-llm-kv-cache","k-llm-inference-deployment"],"stage":"性能影响","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；公式与实例为通用技术口径，理论值不含模型权重、量化元数据、运行时缓冲区、Block 分配开销，也不考虑前缀共享，与具体引擎实际容量存在差异。","updatedAt":"2026-12-24T09:35:43.000Z"}

## 考察意图

这是推理部署的高频计算题。面试官想看候选人能否从模型结构（层数、KV Head 数、Head Dimension）与推理负载（上下文长度、并发、精度）逐项推出显存公式，尤其是能否正确区分 GQA 下的 KV Head 数与 Query Head 数——这是最容易用错的一项；再进一步能否算清单位换算（Bytes → KiB → GiB），并说明理论公式与引擎实际可用容量之间还差哪些开销。

## 参考回答

KV Cache 用于缓存历史 Token 在各个 Transformer 层中的 Key 和 Value，避免 Decode 阶段重复计算历史 Token 的 K、V。

对于采用标准 Attention、MHA 或 GQA 的模型，KV Cache 显存主要取决于模型层数、KV Head 数量、Head Dimension、缓存 Token 数量以及数据精度。

计算公式为：

$$
M=2\times L\times H_{kv}\times D_h
\times N\times B\times S
$$
| 参数 | 含义 |
| --- | --- |
| 2 | Key 和 Value 两份缓存 |
| $L$ | Attention 层数 |
| $H_{kv}$ | KV Head 数量 |
| $D_h$ | 每个 Head 的维度 |
| $N$ | 每条序列的缓存 Token 数量 |
| $B$ | 并发序列数量，假设等长 |
| $S$ | 每个元素占用的字节数 |

### 实例计算

假设一个采用 GQA 的模型具有以下配置：

- 32 层 Attention
- 32 个 Query Head、8 个 KV Head
- Head Dimension 为 128
- 上下文长度为 32K（32768 Token）
- KV Cache 精度为 BF16（2 字节）
- 并发数为 4

单个 Token 的 KV Cache 占用：

$$
2\times32\times8\times128\times2
=128\text{ KiB}
$$
单条 32K 序列：

$$
128\text{ KiB}\times32768=4\text{ GiB}
$$
4 条并发序列：

$$
4\times4=16\text{ GiB}
$$
### KV Cache 显存计算器（规格）

| 可编辑参数 | 默认值 | 说明 |
| --- | --- | --- |
| Attention 层数 $L$ | 32 | — |
| KV Head 数量 $H_{kv}$ | 8 | — |
| Head Dimension $D_h$ | 128 | — |
| 上下文 Token 数 $N$ | 32768 | — |
| 并发序列数 $B$ | 4 | — |
| KV Cache 精度 $S$ | BF16（2 Bytes） | 支持 FP32(4)、BF16(2)、FP16(2)、FP8(1)、INT8(1)、INT4(0.5) |

默认输出：单 Token 占用 128.00 KiB，单序列占用 4.000 GiB，KV Cache 理论总显存 16.000 GiB。

口径说明：不包含模型权重、量化元数据、运行时缓冲区及 Block 分配开销，也不考虑前缀共享。

### 常见追问

1. **为什么使用 KV Head 数量，而非 Query Head 数量？**

因为 KV Cache 只缓存 Key 和 Value。在 GQA 中，多个 Query Head 共享一组 KV Head，因此能够显著降低 KV Cache 显存占用。

2. **这个公式适用于所有模型吗？**

不适用。对于 MLA、Linear Attention、混合注意力架构，需要根据实际缓存结构和各层的注意力机制分别计算。

## 深入理解

### 单位换算与逐项核对

以实例逐项展开，避免「128 KiB」「4 GiB」成为死记数字：

| 步骤 | 计算 | 结果 |
| --- | --- | --- |
| 单 Token 字节数 | $2\times32\times8\times128\times2=131072$ Bytes | 128 KiB |
| 单条 32K 序列 | $128\text{ KiB}\times32768=4\times1024^3$ Bytes | 4 GiB |
| 4 条并发 | $4\times4\text{ GiB}$ | 16 GiB |

单 Token 字节数固定为 $2 L H_{kv} D_h S$：它是「一层一个 KV Head 的 K+V 向量长度 $2D_h$」乘以「层数 $L$」与「KV Head 数 $H_{kv}$」，再乘每元素字节数 $S$。预填充与解码阶段对同一条序列共用这份缓存，因此 $N$ 取当前已缓存 Token 数（输入 + 已生成），并发 $B$ 条等长序列直接线性相加。

### 为什么是 $H_{kv}$ 而不是 $H_q$

MHA 中每个 Query Head 对应独立 K/V，$H_{kv}=H_q$；GQA 把 Query Head 分组、每组共享一组 K/V，$H_{kv}<H_q$；MQA 极端地让所有 Query Head 共享一组 K/V，$H_{kv}=1$。实例中 32 个 Query Head、8 个 KV Head 即 GQA 4:1，相比 MHA（$H_{kv}=32$）KV Cache 直接降到 1/4。因此估算显存必须读模型 config 里的 KV Head 数，用 Query Head 数会高估。GQA/MQA 的机制与显存影响见 [MHA、GQA、MQA 有什么区别？如何估算 KV Cache 显存？](#/doc/q-llm-kv-heads-memory)。

### 公式的适用边界与理论值偏差

这个公式只适用于「每层都按标准全注意力缓存独立 K、V」的架构。MLA 缓存的是压缩后的低秩 latent 而非完整 K/V；Linear Attention 维护固定大小的聚合状态 $S_t$，历史状态不随序列长度线性增长（见 [Linear Attention 近似了什么？代价是什么？](#/doc/q-linear-attention-approximation)）；混合注意力、滑动窗口、跨层共享 KV 则要逐层按实际缓存结构累加。

即便在适用范围内，16 GiB 也只是「纯 K/V 数据」的理论值。引擎实际分配还要计入量化 scale、Block 分页向上取整、运行时工作区、模型权重，以及 Prefix Cache 共享带来的节省；因此不能把模型宣称的最大上下文长度直接等同于当前 GPU 能同时承载的并发数。完整的显存预算与容量估算见 [如何估算一个 LLM 的显存需求、上下文容量与实际推理性能？](#/doc/q-llm-inference-sizing)，只缓存 K/V 的原因见 [KV Cache 与 Prefix Cache 的工作原理是什么？为什么只缓存 K 和 V？](#/doc/q-cache)。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。公式、参数含义、32 层 / 8 KV Head / 128 / 32K / BF16 / 并发 4 的实例与两个常见追问答复均为通用技术口径，与站内 KV Cache 显存估算口径一致。计算结果为理论值，不含模型权重、量化元数据、运行时缓冲区、Block 分配开销，也不考虑前缀共享；不同引擎与硬件的实际可用容量以实测为准。
