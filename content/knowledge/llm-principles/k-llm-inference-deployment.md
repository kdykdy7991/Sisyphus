{"id":"k-llm-inference-deployment","title":"大模型推理机制与部署优化","type":"knowledge","category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:27:48.156Z","source":"《大语言模型专题_完整接入包》 · k-llm-inference-deployment.md","summary":"沿一次请求解释预填充、解码、缓存、调度、部署和推理性能评估。","tags":["大语言模型","专题资料"],"related":["q-llm-cpu-llama","q-llm-distributed-serving","q-llm-flash-paged-attention","q-llm-inference-benchmark","q-llm-inference-memory","q-llm-kv-cache","q-llm-kv-heads-memory","q-llm-prefill-decode","q-llm-prefix-cache","q-llm-sampling","q-llm-speculative-decoding","q-llm-vllm-scheduler"]}

## 导读

模型训练结束后，推理系统的任务是在有限硬件上，根据输入生成正确的输出，并满足延迟、吞吐、并发和成本要求。**能装下模型、能处理最长上下文、能承载目标并发、能达到业务时延，是四个不同的问题。** 本篇以典型自回归 Decoder-only Transformer 为主，沿着请求从进入服务到结束生成的链路，解释推理机制、资源预算和优化方法。混合注意力、状态空间模型、MLA 和 MoE 等架构需要根据实际配置另行计算。

## 1. 从请求到 Token：推理的计算链路

### 1.1 自回归生成

给定输入 token 序列 x，模型按照条件概率逐步生成输出 y：

`P(y | x) = ∏ P(y_t | x, y_1, ..., y_(t-1))`

这意味着下一个 token 的计算依赖已经确定的前缀。训练阶段可以用已知正确答案并行计算各位置的预测损失；普通自回归生成时未来 token 不知道，不能直接用一次前向得到任意长度的正确输出。一个推理服务大致有以下链路：

| 阶段 | 实际操作 | 可能的瓶颈 |
|---|---|---|
| 请求接入 | 校验消息、应用 Chat Template、分词、校验长度 | HTTP、CPU 分词、队列 |
| 调度 | 决定本轮处理哪些序列、分配 KV blocks | 排队、容量限制 |
| 模型前向 | Embedding → 多层 Transformer → LM Head | GEMM、Attention、显存带宽 |
| 采样 | 应用 logits 处理器，选择下一 token | 词表大小、约束解码、采样开销 |
| 输出 | 增量反分词、停止判断、流式返回 | 解析器、客户端、网络 |
| 循环或退出 | 继续生成；EOS、长度上限、停止条件、取消 | KV 释放、缓存复用 |

LM Head 将最后一层 hidden state 映射到词表维度。如果 hidden size 为 4096，词表为 150,000，则单位置输出是 150,000 个 logits，而不是 4096 个概率，也不是已经生成的自然语言。采样器决定下一 token ID，然后增量解码成文本。工具调用场景还需要模板、结构化解码或解析器；流式 JSON 参数可能跨多个 token，不能假设每个 chunk 都是有效 JSON。

### 1.2 Prefill 和 Decode

Prefill 处理尚未缓存的 prompt tokens，计算各层 Q/K/V 与隐藏状态，将 prompt 的 K/V 写入缓存。最后一个有效位置的 logits 可以直接采样首个输出 token。常规 Decode 则把上一轮采样出来的 token 送进模型，追加该 token 的各层 K/V，并采样下一 token。两阶段是逻辑区分，具体引擎可以将 prompt 分块、将多请求的 prefill/decode 混合调度或分离到不同 worker。

![自回归生成与 KV 写入的时序](/media/llm-principles/generation-timeline.svg)

> **自回归生成与键值缓存写入**。首个输出 y1 在预填充结束时生成，它的 Key 和 Value 到下一次前向才写入缓存。若 y3 是结束标记（EOS，End of Sequence）并立即退出，通常无需再处理它。推测解码等多位置验证方案的时序会有所不同。
>
> 原创时序图。

| 对比维度 | Prefill | Decode（常规单步） |
|---|---|---|
| 本轮处理 token | 一段未缓存输入 | 每条活跃序列通常一个新 token |
| Attention query 长度 | 多位置 | 通常 1 |
| 并行性 | prompt 内多个位置可并行（带因果掩码） | 跨序列可并行，单序列依赖前一输出 |
| 算术强度 | 长 prompt 时 GEMM 往往计算密集 | 小 batch 常受权重和 KV 读取带宽限制 |
| 用户可见指标 | TTFT 的组成部分 | TPOT、ITL、输出 tokens/s |

这里的计算密集/带宽密集不是绝对属性。短 prompt、小 batch 的 prefill 也可能受带宽或 kernel launch 限制；增大 decode batch 可以提高权重复用，但 KV 读取随活跃序列数和上下文增长，长上下文也会改变瓶颈。

### 1.3 为什么流式输出更快，但不一定缩短总耗时

流式输出让用户在第一批文本可用时就看到结果，不必等整个回答结束；它改善感知延迟，不必然减少模型计算。网络缓冲、token 到字符的边界、反分词及工具调用解析都可能使一个 chunk 含多个 token，或者多个 token 没有立刻形成可见文字。客户端中断时应主动传播取消信号，停止继续调度、回收请求资源；仅关闭前端界面不能保证后端停止生成。

## 2. 生成策略与采样参数

### 2.1 从 logits 到概率

对词表中的 logits z，用 temperature T 调整后再做 softmax：

`p_i = exp(z_i/T) / Σ_j exp(z_j/T)`（T > 0）

实际实现使用减去最大值等数值稳定方法。T 越小，分布越尖锐；T 越大，分布越平坦。T=0 通常是 API 对 greedy decoding 的特殊约定，不是将 0 代进除法。Top-K 只保留分数最高的 K 个候选，Top-P（nucleus sampling）保留按概率降序累计达到阈值的最小候选集合，再归一化采样。实际处理顺序和边界取决于引擎实现。

例如 logits 为 [3, 2, 1]，T=1 时概率约 [0.665, 0.245, 0.090]；T=0.5 时约 [0.867, 0.117, 0.016]；T=2 时约 [0.506, 0.307, 0.186]。T=1、Top-P=0.8 时保留前两个候选，重新归一化约为 [0.731, 0.269]。这些是数学示例，不是任何模型测试结果。

| 策略 | 机制 | 工程取舍 |
|---|---|---|
| Greedy | 取最高分 token | 低随机性，但不保证全局最优或事实正确 |
| Sampling | 从变换后的概率分布抽样 | 更丰富的答案，也可能增加不稳定性 |
| Beam Search | 保留多个累积分数较高的前缀并扩展 | 增加计算和缓存需求，常用于有明确序列目标的任务，不是聊天默认方案 |
| Constrained decoding | 对不符合语法/Schema 的 token 进行屏蔽或限制 | 改善格式合法性，不保证语义与业务约束正确 |

### 2.2 Agent 场景下如何选参数

工具调用、分类、信息抽取通常优先考虑输出可解析性和一致性；开放创作允许更丰富的采样。但低温不是 JSON 格式的保证，也不能消除幻觉。优先参考模型官方推荐参数和真实任务验证；某些推理模型使用非零温度反而更符合训练分布。`max_tokens`/`max_new_tokens` 是输出上限，`max_model_len` 是服务总序列长度限制，两者不可混淆。提前停止要区分 EOS、长度截断、stop string、客户端取消、工具调用结束和解析失败。不要把 `finish_reason=length` 当成有效业务交付。

结构化输出限制 token 候选，之后仍需执行 schema validator、业务校验、授权检查。seed 只提供有限可复现性；不同硬件、kernel、并发调度与服务版本可能导致数值及采样差异。版本和模板也应记录。

参考：[Transformers 生成策略](https://huggingface.co/docs/transformers/main/en/generation_strategies)。

## 3. KV Cache：把重复计算变成状态复用

### 3.1 为什么只缓存 K 和 V

对于某层注意力，新 token 的 query 与历史 key 做相似度计算，再按注意力权重聚合 value。由于标准因果注意力下，历史位置不能看到未来 token，只要历史输入、模型参数和位置编码语义一致，追加新 token 不需要重算历史位置的 K/V。缓存保留的是**每一层的历史 K、V 投影张量**，不是文本答案、单一 embedding 或 attention score 矩阵。新 query 只服务本轮计算，通常无需为以后生成持久保存。

假设 B 条序列、h_q 个 query heads、h_kv 个 KV heads，head dimension d，已缓存长度 L。单层 K/V 常可概念性表示为 `[B, h_kv, L, d]`，新 query 为 `[B, h_q, 1, d]`；实际内核可能采用 paged、packed 或其他布局。新增 K/V 按本轮有效位置写入，并由 position IDs、attention mask、block table 等元信息保证逻辑顺序。

不使用 KV Cache 时，每个生成步骤可能要重复对整个前缀运行前向；使用后，新 token 只需计算自身 Q/K/V、MLP 等，并访问已有 KV。**它不会让注意力读取历史的成本消失。** 对全注意力，每层单步 attention 计算量仍随 L 线性增长；整个长度 S 的 prefill 的 dense attention 计算量随 S² 增长。固定模型维度和层数时，长度为 P 的 prompt 后生成 M 个 token，缓存后的 decode attention 成本量级约 O(MP+M²)；若每步都重算所有历史位置，则 attention 成本近似 O(Σ(P+t)²)。这些是 attention 部分的量级，不是完整服务墙钟时间；MLP、词表投影、调度及缓存读取另计。

### 3.2 MHA、GQA 和 MQA 的区别

| 机制 | Q heads | KV heads | 特点 |
|---|---:|---:|---|
| MHA | H | H | 每个 query head 对应独立 K/V head |
| GQA | H | G（通常 1<G<H 且 H 可被 G 整除） | 一组 Q heads 共享一套 K/V |
| MQA | H | 1 | 所有 Q heads 共享同一套 K/V |

32 个 Q heads、8 个 KV heads 的 GQA 中，每组 4 个 Q heads 对同一 K/V 进行注意力计算。Q heads 的数量没有减为 8；K/V 投影和缓存规模约为同等 head_dim 的 MHA 的四分之一。改变现有模型 KV heads 通常需要适配或训练，不是任意修改推理启动参数。运行时可能通过广播而非真实复制 K/V，避免重新放大内存占用。

![GQA：三种注意力头共享方式](/media/llm-principles/gqa-fig2.png)

> **多头、分组查询与多查询注意力**。从左到右，多头注意力为每个 Query 头配一对 Key 和 Value 头，分组查询注意力让每组 Query 头共享一对，多查询注意力让所有 Query 头共享同一对。
>
> 据 [GQA 原论文图 2 图注](https://arxiv.org/pdf/2305.13245#page=2) 整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

### 3.3 KV Cache 容量公式与计算

对于各层 KV 结构一致、全注意力、没有前缀共享的 Decoder-only 模型：

`M_KV = 2 × N_layers × H_kv × D_head × bytes_per_element × Σ_i L_i`

2 是 K 和 V 各一份，L_i 是第 i 条活跃序列已经参与计算的 token 数（prompt 和 decode 均包括）。定长近似可将 ΣL_i 写成 B×L。这里不含预分配空闲 blocks、末块空位、scale 等元数据与其他运行状态。

采用 32 层、head_dim=128、BF16 KV（2 bytes）、32 个 Q heads，分别取 MHA 32、GQA 8 和 MQA 1 个 KV heads：

| 结构 | 每 token KV | 2,048 tokens | 32,768 tokens | 16 条各 32K |
|---|---:|---:|---:|---:|
| MHA | 512 KiB | 1 GiB | 16 GiB | 256 GiB |
| GQA | 128 KiB | 0.25 GiB | 4 GiB | 64 GiB |
| MQA | 16 KiB | 0.03125 GiB | 0.5 GiB | 8 GiB |

![不同 KV heads 的容量对比](/media/llm-principles/kv-capacity.svg)

> **不同键值头数量下的缓存容量**。图中的容量按上表的相同序列数、上下文长度和精度计算，仅计入键值缓存。
>
> 原创数据图，按上表假设计算。

这里 1 GiB=2³⁰ bytes，1 GB=10⁹ bytes。KV 使用 FP8 时，纯数据部分相较 BF16 约减半，真实占用还受 scale、布局、对齐和内核实现影响；权重量化和 KV 量化是独立配置。对于不同层采用不同窗口或头数的模型，应逐层求和；MLA、混合注意力/SSM、encoder-decoder 还需按其特殊状态计算。张量并行可能分片 KV heads，也可能在 KV heads 数不足等情况下复制部分状态，不应直接除以 GPU 数。

### 3.4 一轮缓存与跨请求 Prefix Cache

单请求 KV Cache 在一次生成内复用历史状态。跨请求 prefix caching 复用的是多个请求相同的计算前缀，而非语义相近的文本，也不是最终回答缓存。以 block size=4 的示意为例：

| 请求 | 逻辑 token blocks | 可复用部分 |
|---|---|---|
| A | [system] [tools] [history1] [history2] [newA] | 初次填充缓存 |
| B | [system] [tools] [history1] [history2] [newB] | 前四个完全相同且仍驻留的完整块 |
| C | [system] [tools] [edited1] [history2] [newC] | 一般只能复用前两个块 |

每个块的匹配身份需要包含其前缀依赖；可抽象成 `hash(previous_block_hash, block_token_ids, extra_context)`。实际系统还要考虑 adapter、模型版本、multimodal 内容、租户隔离等。C 的 history2 文本没变，但其之前的计算上下文改变，因此不能仅凭该块内容相同就复用其 K/V。具体支持部分块与否、哈希机制和缓存隔离参数看引擎版本。

前缀命中减少新请求 prefill 的重复工作，**不直接减少同等上下文下生成每个新 token 的 attention 计算**。共享物理块也可能节省显存。对 Agent，稳定 system prompt、工具定义及固定历史的顺序有助于命中；历史中段反复重写会使后续前缀失配。压缩可能牺牲一次命中以减少后续序列长度，应比较跨多轮的累计 prefill、decode、任务质量与成本，而不是只看 cache hit rate。不同租户的缓存隔离要防止计时侧信道或不安全共享，不应为了命中牺牲数据权限边界。

参考：[vLLM Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/)、[Transformers Cache strategies](https://huggingface.co/docs/transformers/main/kv_cache)。

## 4. 推理显存、RAM 与硬件选型

### 4.1 推理资源不是只有模型文件

推理只执行前向，通常不保留用于训练反传的梯度、优化器状态与全部激活；仍有当前前向所需激活、临时工作区和框架开销。预算应区分：

`总显存 ≈ 权重 + KV 数据/池 + 峰值临时激活和 workspace + 图捕获及运行时开销 + 余量`

框架可能启动时预分配 KV pool，因此 GPU 监控显示的占用不等于当前请求实际使用的 KV。权重预算 `P × b` 也只是数据下界，混合精度、量化组 scale/zero point、嵌入和输出层、额外模块等会增加或改变大小。

| 7B 模型权重假设 | 理论纯权重 | 说明 |
|---|---:|---|
| FP32 | 28 GB（26.08 GiB） | 4 bytes/参数 |
| FP16/BF16 | 14 GB（13.04 GiB） | 2 bytes/参数 |
| INT8 | 7 GB（6.52 GiB） | 1 byte/参数，不含元数据 |
| 4-bit | 3.5 GB（3.26 GiB） | 0.5 byte/参数，不含额外精度与元数据 |

FP16 与 BF16 同为 16 位，但指数和尾数位不同；BF16 动态范围更大，FP16 有更多尾数位。不能说两种低精度相对 FP32 永远无损，也不能把 BF16、INT8、FP8 混为一种数值格式。

### 4.2 7B 模型推理估算实例

继续使用上述 GQA 32 层、8 KV heads 的 BF16 KV 示例；权重 BF16 时纯权重 13.04 GiB。为演示真实预算，暂假定框架与余量合计 3 GiB（**示意假设，不是实测或固定推荐值**）：

| 活跃序列 | 每序列长度 | KV | 合计估算 |
|---|---:|---:|---:|
| 1 | 2K | 0.25 GiB | 16.29 GiB |
| 1 | 32K | 4 GiB | 20.04 GiB |
| 16 | 2K | 4 GiB | 20.04 GiB |
| 16 | 32K | 64 GiB | 80.04 GiB |

同一个 7B，若改成 32 KV heads，单序列 32K KV 就是 16 GiB，总计约 32.04 GiB。由此可以看出“7B 能不能上 24G 显卡”必须问架构、长度、并发、精度及框架。若服务实际可用预算为 22 GiB、权重 13.04 GiB、非 KV 开销预留 3 GiB，约 5.96 GiB 留给 KV。GQA 理论能存约 48,824 tokens（按 128 KiB/token 算并向下取整），实际可用 block 数更少或因共享而有不同有效容量。不能承诺 4 条各 16K 都同时满长度运行，因为需要 65,536 个 token slots。

```python
# 可复算示例：标准全注意力、均匀结构；返回字节数。
def kv_bytes(lengths, layers, kv_heads, head_dim, element_bytes):
    return 2 * layers * kv_heads * head_dim * element_bytes * sum(lengths)

GiB = 2**30
for lengths in ([2048], [32768], [2048]*16, [32768]*16):
    print(kv_bytes(lengths, 32, 8, 128, 2) / GiB)
# 0.25, 4.0, 4.0, 64.0
```

### 4.3 CPU 能不能跑 7B？

先区分装载能力和运行速度。CPU-only 推理使用系统 RAM，量化模型权重、KV 与工作区都占内存；通过 mmap 读取权重不代表内存不足时不会发生大量 page fault。以 7B 4-bit 文件约 4–5 GB 这一**示意范围**、单请求 2–4K、8 KV heads BF16 KV 0.25–0.5 GiB 为例，还要预留操作系统、其他进程、工作区和文件映射压力。16 GB RAM 可能可以运行，但实际要看模型与剩余内存，不能仅凭内存总容量承诺速度。

速度由 CPU 内存带宽、SIMD 指令集、线程/NUMA 策略、量化内核、prompt 长度等共同决定。低并发 decode 往往每步需要读取大量权重，如果模型实际读取 4.5 GB/步，有效内存带宽为 50 GB/s，则忽略 KV 和其他计算、假设每步完整读一次权重的粗略带宽上界为 `50/4.5 ≈ 11.1 token/s`。并非测量结果；缓存、稀疏/MoE、批处理、内核开销都可能改变假设。不要以固定“回答用 20–30 秒”替代 tok/s、TTFT 与输出长度测量。

GPU 有大量并行单元、高带宽显存及矩阵运算单元，通常更适合高吞吐 LLM 服务；CPU/混合 offload 适合低并发、边缘部署或容量受限场景。GPU offload 把部分层放到 GPU，减少 CPU 计算，但跨设备传输可能抵消收益。GPU 显存容量不是算力指标；PCIe、NVLink、内存带宽、算子支持、功耗与成本都应纳入硬件选型。

## 5. 为什么推理慢：先识别计算、带宽与调度瓶颈

### 5.1 Roofline 思路

一个算子的理想性能上限可用 `min(峰值算力, 有效带宽 × 算术强度)` 理解，算术强度为 FLOPs/bytes。对于一个稠密线性层 W，单序列单 token 的矩阵向量乘法通常每个权重只参与少量运算，而仍要读许多权重。把多个序列组成矩阵批处理，可复用相同权重，提高算术强度。长 prompt 的矩阵乘法往往也具有更好的并行性。

用一个不对应实际 GPU 的简化例子：7B 稠密 BF16 权重 14 GB，若每步读取一次完整权重，有效带宽 700 GB/s，那么仅权重读取约 20 ms，理想上限约 50 步/s。若 batch 中同时有 8 条序列，每步可产生约 8 个 token，整体吞吐理论可更高，但单用户步间延迟并不会自动缩短 8 倍；KV 读取、矩阵计算和调度都会增加成本。量化可能减少读权重的字节数，但也要看低精度内核、反量化和算力瓶颈。

### 5.2 FlashAttention：优化注意力算子的 I/O

标准注意力概念上计算 `S = QK^T / sqrt(d)`、`P = softmax(S)`、`O = PV`。如果将整个 N×N score/probability 张量写到 HBM 再多次读取，长序列的中间显存及数据搬运很大。FlashAttention 将 Q、K、V 分块加载到较快的片上存储，利用在线 softmax 累积每行最大值、归一化分母和加权输出，在不显式落盘完整 attention 矩阵的情况下得到数学等价结果（浮点舍入可不同）。它是 exact dense attention 的 I/O-aware 实现，不是稀疏注意力，也不把全注意力的计算复杂度由 O(N²) 变成 O(N)。

例如处理两个 score 块，维护 running maximum m、分母 l、未归一化分子 u。新块最大值为 m_b，更新 m'=max(m,m_b)，旧统计量乘 exp(m−m') 重新缩放，然后与新块在 m' 基准下的指数和加权 V 相加，最终 O=u/l。这解释了为何无需保存所有 score 就能进行稳定归一化。不同 FlashAttention 版本针对 GPU、head dim、dtype、调度优化有所不同；decode 的 query 很短时可能使用专门的 kernel。

原论文 [Figure 1（第 2 页）](https://arxiv.org/pdf/2205.14135#page=2) 同时展示 HBM/SRAM 分块与当年 GPT-2 attention 实验。原图中的加速比是该实验的结果，不是整套 LLM 服务的普遍加速倍数。

![FlashAttention：内存层级、分块与基准](/media/llm-principles/flash-fig1.png)

> **FlashAttention 的分块计算与算子耗时**。中图的红箭头遍历 K/V 块，蓝箭头遍历 Q 块。分块在片上静态随机存取存储器（SRAM，Static Random-Access Memory）中计算，输出写回高带宽显存（HBM，High Bandwidth Memory），中间的完整注意力矩阵无需写回。右图的 GPT-2 实验报告约 7.6 倍的注意力计算加速。
>
> 据 [FlashAttention 原论文图 1 图注](https://arxiv.org/pdf/2205.14135#page=2) 整理。

### 5.3 CUDA Graph、算子融合和低精度计算

CUDA Graph 捕获可复用的 GPU 操作序列，再重复 replay，减少 CPU 发起 kernel 的开销；动态形状可能需要多套捕获或回退 eager，且图捕获会额外占用资源。算子融合减少 kernel launch、中间张量和往返显存；不同于 CUDA Graph，它可以改变执行内核内部的计算组织。量化可减少权重带宽或利用硬件低精度矩阵单元，但硬件不支持对应 kernel 时不一定更快。权重量化的算法、精度和质量验收见[大模型微调与模型压缩](#/doc/k-llm-finetuning-compression)。

## 6. vLLM 与高并发推理系统

### 6.1 从服务到模型执行

vLLM 是面向大模型服务的推理引擎。以 V1 核心思想为例（具体类名、进程部署和默认参数以所用版本为准）：API 层接收消息并完成输入处理；EngineCore 接收请求、维护等待和运行状态；scheduler 依据 token budget、KV block 可用量及策略选择本轮执行的序列；KV cache manager 分配映射、复用和回收 blocks；model runner 将本轮输入与 block table 转换为模型前向，worker 执行计算，采样结果交回引擎；输出处理器处理 stop、流式返回并结束请求。多个请求共享 GPU 权重与计算资源，但不是把所有对话文本拼成一个 prompt，attention mask、位置与缓存映射仍保持各序列独立。

原始 vLLM 论文 [Figures 4–5（第 5 页）](https://arxiv.org/pdf/2309.06180#page=5) 展示早期系统架构及 PagedAttention；不要把论文中的历史 CPU swap 实现当作所有现代 V1 路径的默认行为。V1 的系统细节可结合 [Inside vLLM（基于 2025-08-09 commit）](https://vllm-project.github.io/2025/09/05/anatomy-of-vllm.html) 理解。

![PagedAttention：早期 vLLM 架构](/media/llm-principles/paged-fig4.png)

> **早期 vLLM 的系统架构**。中央调度器协调各 GPU Worker，键值缓存管理器通过块表记录请求的缓存位置。右侧每个 Worker 持有模型分片与缓存引擎，左下角的 CPU 分配器用于论文中的缓存换出机制。
>
> 据 [PagedAttention 原论文图 4 与 §4](https://arxiv.org/pdf/2309.06180#page=5) 整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

![PagedAttention：查询访问物理 KV 块](/media/llm-principles/paged-fig5.png)

> **查询如何访问分散的键值块**。`forth` 的 Query 访问存放在三个不连续块中的 Key 和 Value。计算按块进行，但经过归一化时仍纳入序列中所有有效位置。
>
> 据 [PagedAttention 原论文图 5 与 §4.1](https://arxiv.org/pdf/2309.06180#page=5) 整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

### 6.2 PagedAttention：优化 KV 的分配与访问

传统连续缓冲区如果按最大长度提前为每个请求预留空间，会浪费尚未生成的部分；如果不断扩容搬迁，又会导致碎片和复制开销。vLLM 将 KV pool 划分为固定 token 容量的物理块，每条请求保存逻辑块到物理块的映射。逻辑连续的 token 可以在非连续物理 blocks 中存储，kernel 按 block table 读取需要的 K/V 并计算全局 attention。

以 block size=4 tokens 的示意为例：

| 事件 | 请求 A 逻辑 block table | 请求 B | 物理块状态 |
|---|---|---|---|
| A prefill 7 tokens | [7,1] | — | P7 满，P1 有 3 个有效位置 |
| B prefill 4 tokens | [7,1] | [3] | P3 满 |
| A 再处理 1 token | [7,1] | [3] | P1 填满 |
| A 再处理 1 token | [7,1,5] | [3] | P5 新分配，仅 1 个有效位置 |
| B 完成 | [7,1,5] | 释放引用 | P3 可回收或留作可驱逐缓存 |

如果 A/B 前缀满足共享条件，完整块可由多个请求共同引用；可变分支共享的部分写入前需要独立化（copy-on-write 或避免共享可变尾块，取决于实现），否则会污染其它请求。实际分配器还维护 free pool、引用计数、哈希与逐出策略。最后一个不满块仍存在内部浪费；block size 较小可以减少尾部浪费，但增加元数据、索引和 kernel 处理开销。

原论文 [Figures 6–7（第 6 页）](https://arxiv.org/pdf/2309.06180#page=6) 直接展示逻辑块映射和多个请求的物理布局，适合与上表对照。现代 vLLM 的 paged KV 访问可由多种 attention backend 支持，不能等同于只有早期独立 PagedAttention kernel。

![PagedAttention：块表映射](/media/llm-principles/paged-fig6.png)

> **块表如何映射逻辑块与物理块**。① 预填充将 7 个输入位置写入物理块 7 和 1。② 第一次解码处理 `fathers`，填满物理块 1 的最后一格。③ 处理 `brought` 时，才为下一个逻辑块分配物理块 3。各块的映射与已填位置数记录在中间的块表中。
>
> 据 [PagedAttention 原论文图 6 与 §4.3 的逐步说明](https://arxiv.org/pdf/2309.06180#page=6) 整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

![PagedAttention：两个请求的 KV 缓存布局](/media/llm-principles/paged-fig7.png)

> **两个请求共用物理键值块池**。请求 A 和 B 各自维护逻辑块序列。A 的逻辑块 0 映射到物理块 7，B 的逻辑块 0 映射到物理块 5。两条序列可以同时缓存于同一块池，从各自的块表找到所属的物理块。
>
> 据 [PagedAttention 原论文图 7 与 §4.3](https://arxiv.org/pdf/2309.06180#page=6) 整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

### 6.3 Continuous Batching：优化请求调度

静态 batch 通常等待组内最慢请求结束后再接纳下一批；continuous batching 在每个调度迭代边界更新活跃请求集合，完成的请求释放资源，新请求可加入。设两个并行槽（只用于解释机制，真实调度是 token budget、KV 资源等共同决定）：

| 迭代 | 槽位 1 | 槽位 2 |
|---|---|---|
| t1 | A prefill | B prefill |
| t2 | A decode | B decode（结束） |
| t3 | A decode | C prefill |
| t4 | A decode（结束） | C decode |
| t5 | D prefill | C decode |

这样避免短请求完成后其槽位长期闲置，提高系统吞吐。新请求仍可能排队，活跃数量增加也可能影响每步时延；不能声称每个用户延迟都一定下降。吞吐与尾延迟往往需要联合调优。

### 6.4 Chunked Prefill：解决长 prompt 干扰 decode

大段 prompt 的 prefill 可能占据一次 GPU 调度较长时间，正在流式输出的请求因此出现停顿。Chunked prefill 将长 prompt 拆为可调度的 token chunks，在迭代预算内与 decode 交错。比如一轮预算 512 tokens，其中 8 条活跃 decode 消耗 8 个 token 的计划预算，剩余预算可用于部分 prefill；下一轮继续余下 prompt。实际引擎还考虑 KV 容量、模型并行、特殊模型规则等。

chunk 越小，长 prompt 对 decode 的单次阻塞通常更短，但 prefill 分块调度及 kernel 效率可能影响 TTFT 和吞吐；chunk 越大则可能偏向 prefill 吞吐。vLLM 的 V1 优化文档说明了 decode 优先和 token budget 调整，具体策略取决于版本。

![连续批处理与分块预填充](/media/llm-principles/chunked.png)

> **连续批处理与分块预填充**。每行代表一个请求，橙线是预填充，蓝点是输出进度。预填充分成多步后，其他请求可在每个分块调度步继续生成一个 Token。客户端测量无法分辨单个预填充分块，但蓝点间距拉大，能看出并行解码变慢。
>
> 据 [TNG 原文 Chunked Prefill 小节与原图说明](https://huggingface.co/blog/tngtech/llm-performance-prefill-decode-concurrent-requests#chunked-prefill) 整理。

### 6.5 缓存不足、Preemption 与故障恢复

当下一轮无法分配足够 KV blocks 时，不能仅增加并发。scheduler 可能根据实现暂停、抢占、驱逐未引用前缀、重算或迁移缓存；频繁 preemption 使重复 prefill、TTFT 与端到端延迟增加。服务层需要限制过长输入、输出上限和活跃序列，实施排队与过载拒绝，处理取消并正确释放引用。KV pool 预分配后 GPU memory usage 看似长期很高，应结合实际 cache usage、free blocks、等待/运行请求数、preemption 与错误率判断。

显存 OOM 排查：先区分启动加载失败（权重、图捕获、模型长度可行性）与运行中峰值（长 prompt、并发、临时 workspace）；检查 dtype、量化方法、模型实际 KV 结构和引擎日志。调整容量、batch、长度、量化或并行后，必须以目标负载验证，不能只看服务启动成功。

| vLLM 参数（示例） | 控制对象 | 容易误解的点 |
|---|---|---|
| `--max-model-len` | 单请求总长度上限（输入+生成，受模型与配置约束） | 不等于所有并发请求可同时达到的长度 |
| `--max-num-seqs` | 单调度迭代最大序列数 | 不是所有 HTTP 连接数，也不是必然满载并发 |
| `--max-num-batched-tokens` | 每次迭代 token 预算 | 影响 prefill/decode 调度与峰值资源 |
| `--gpu-memory-utilization` | 引擎显存预算比例，影响可分配缓存等 | 不是 GPU 算力利用率，也非硬性保证永远不 OOM |
| `--kv-cache-dtype` | KV cache 存储类型 | 与模型权重精度相互独立，需支持对应后端 |
| `--enable-prefix-caching` | 前缀缓存能力开关（默认随版本变化） | 不是语义缓存或响应缓存 |
| `--tensor-parallel-size` | 张量并行规模 | 不等于线性加速，需检查通信和 KV 分片 |

可复现配置模板（不代表用户项目，也未实机运行）：

```bash
# 先用本机安装版本的 vllm serve --help 核对参数。
vllm serve /path/to/model \
  --max-model-len 8192 \
  --max-num-seqs 8 \
  --max-num-batched-tokens 2048 \
  --gpu-memory-utilization 0.85 \
  --enable-prefix-caching
```

这是预算搜索的起点而非推荐所有设备采用的配置。需根据模型加载、KV pool capacity、长请求与峰值负载调参。参考 [vLLM optimization and tuning](https://docs.vllm.ai/en/stable/configuration/optimization/)、[engine arguments](https://docs.vllm.ai/en/stable/configuration/engine_args/)、[Paged Attention design](https://docs.vllm.ai/en/latest/design/paged_attention/)。

## 7. 推测解码与分布式推理

### 7.1 Speculative Decoding：减少目标模型的串行迭代

普通生成的单序列迭代具有串行依赖。Speculative Decoding 用较快的 draft 模型（或同模型附加预测模块、其他候选机制）预测接下来若干 token，再由 target 模型对这些位置做并行验证，尽量一次提交多个正确候选。target 仍是输出分布的裁决者。若验证接受率高，一次昂贵 target 前向可对应多个输出 token；若经常拒绝，draft 计算和验证开销可能使速度变慢。

Greedy 示例：draft 提出 A、B、C；target 在相应前缀下的 greedy 预测为 A、D……；接受 A，拒绝 B 及后续依赖 B 的候选，提交 target 选择的 D，再继续。随机采样不能简单做 argmax 比较。经典 exact speculative sampling 在候选 x 从 draft 分布 q 抽出后，以 `min(1,p(x)/q(x))` 接受；若拒绝，从归一化的 `max(0,p−q)` 残差分布重新采样，并放弃后续依赖错误前缀的候选。全部接受时可额外采样一个 target token。正确实现可以保持目标分布，而非要求每次随机种子逐字一致。工程实现还需回滚未接受 token 的 KV、位置及约束解码状态。

例：若 q(A)=0.8、p(A)=0.6，draft 提出 A，则接受概率为 0.75；拒绝后按残差分布采样，而非直接丢掉 A 并任意随机。MTP（Multi-Token Prediction）训练附加预测能力，可作为候选来源；但训练目标和运行时验证是不同概念，具体模型是否支持、如何验证要看模型和引擎版本。不要把 MTP=2 理解成保证每次生成两个 token。

参考 [Leviathan 等，Fast Inference from Transformers via Speculative Decoding](https://arxiv.org/abs/2211.17192)。

### 7.2 多卡并行与 Prefill/Decode 分离

| 方法 | 如何工作 | 主要取舍 |
|---|---|---|
| Data Parallel | 多副本服务不同请求 | 提升总容量；每副本需权重与 KV，路由影响缓存命中 |
| Tensor Parallel | 单层矩阵按维度分片，多 GPU 协作 | 降低单卡权重负担，产生频繁集体通信 |
| Pipeline Parallel | 不同 GPU 放不同层 | 可扩大模型容量；跨 stage 传输与流水线气泡影响延迟 |
| Expert Parallel | MoE 专家分布到多卡 | 路由与 all-to-all 通信、专家负载不均 |
| P/D Disaggregation | prefill 与 decode 由不同资源池处理，传递 KV | 可独立优化阶段与隔离干扰；KV 传输与网络排队新增成本 |

TP 并不保证比单卡更快，尤其跨较慢互联的 GPU、小 batch、短请求。P/D 分离时必须传递对应模型、位置和布局兼容的 KV；传输延迟可能抵消短请求收益。以 4 GiB KV、实际有效链路 20 GiB/s 举例，仅完整传输下界约 0.2 s，尚不含建立连接、排队和协议开销。分离部署主要适合具备稳定负载、足够网络与可调度资源的服务。

## 8. 常见推理框架与选择依据

框架选择应从模型架构和量化格式兼容性、目标硬件、是否需要高并发 API、性能指标、运维成本等出发，不能把某个历史版本的支持列表当作长期不变结论。

| 框架 | 主要定位 | 典型选择条件 | 约束 |
|---|---|---|---|
| vLLM | 高吞吐在线 LLM 服务 | 多请求、长上下文、缓存调度、API 服务 | 模型/量化/backend 兼容性、资源配置 |
| SGLang | LLM/VLM 服务与结构化生成生态 | 共享前缀、复杂请求与高吞吐 | 版本、模型和硬件匹配 |
| llama.cpp | 轻量本地及边缘推理 | GGUF、CPU 或混合 GPU offload、部署简便 | 真实 CPU 带宽、量化内核、上下文容量 |
| ONNX Runtime GenAI | 基于 ONNX 及执行提供器的生成推理 | 跨平台、既有 ONNX 工程、设备 EP | 模型转换、融合、量化格式及 EP 适配 |
| TensorRT-LLM | NVIDIA GPU 上的 LLM 优化与部署 | 对 GPU 性能有明确要求且有适配资源 | 硬件/软件版本、模型及编译配置 |
| Transformers | 模型开发、算法验证、灵活 Python 生成 | 快速验证模型行为、研究与对照基线 | 默认 generate 不等于高并发调度服务 |
| DeepSpeed-Inference / FasterTransformer | 历史及特定场景的分布式/优化推理方案 | 维护现有系统、明确兼容需求 | 评估当前维护状态与新模型支持，不直接按旧榜单选择 |

### 8.1 llama.cpp 为什么在某些 CPU 场景更快

llama.cpp 以 GGML/GGUF 生态提供针对 LLM 的量化算子与 CPU/GPU backend，支持常见硬件的 SIMD、多线程以及层级 offload。针对具体量化布局的 kernel 可减少读权重字节数和中间反量化开销。线程数量不是越多越好；超出内存带宽饱和点会增加开销，跨 NUMA 访问也可能降低有效带宽。ONNX Runtime 同样具备图优化、融合、量化和 EP；GenAI 提供生成循环和缓存相关能力，因此不能断言其一定慢于 llama.cpp。

若比较 llama.cpp 与 ORT，要固定模型或可比的量化后权重质量、prompt、输出 token 数、上下文、线程、内存配置、预热和硬件，分别测 prompt eval 和 generation。原材料中的 CPU 日历信息抽取案例声称切换框架与量化后加速；其硬件、对照口径、数据真实性未独立核验，且不属于当前用户项目，不作为本专题实测结果。Q4_K_M 属于 GGUF/ggml 生态中的量化类型命名，不能不经核验就写成 `torch.ao.quantization` 的直接产物；转换、量化与运行要使用相应工具链并检查文件格式。

示例：在兼容版本的 llama.cpp 里可以用 `llama-bench` 测 prompt processing、token generation，再通过 `llama-server` 验证 API。具体参数按本机 `--help` 为准；不要把不同量化级别、不同上下文或不同输出长度的端到端秒数直接当作框架速度比较。

## 9. 性能评测与 Agent 部署实践

### 9.1 正确理解推理指标

| 指标 | 定义/口径 | 常见陷阱 |
|---|---|---|
| TTFT | 请求开始到首个 token/可见内容的时间，需注明客户端还是服务器口径 | 仅 prefill 耗时不等于 TTFT；可能含队列、分词、网络 |
| ITL | 相邻输出 token 时间间隔 | 网络 chunk 不一定等于 token；需统计 P95/P99 |
| TPOT | `(最后 token 时间−首 token 时间)/(输出 token 数−1)`，输出数大于 1 | 这是每请求平均，不能掩盖中途卡顿 |
| E2E latency | 请求开始到完成的总时间 | 与输出长度和停止条件强相关 |
| Throughput | 固定测试窗口内完成的请求数/s 或 token/s | 明确输入/输出/总 token；不能只报单用户速度 |
| Goodput | 满足质量、成功与时延 SLO 的请求或 token 速率 | 高吞吐但大量超时不能算有效容量 |
| Prefix hit rate | 按引擎定义统计缓存命中 token/blocks 等 | 需明确分母、冷/热缓存，命中高不等于业务任务正确 |

例：请求在 0 s 发送，首 token 于 0.4 s，最后 token 于 4.4 s，生成 101 tokens，TTFT=400 ms，TPOT=40 ms/token，单请求首末间隔输出速率约 25 token/s，E2E=4.4 s（假定最后 token 即完成）。整体吞吐要在并发负载窗口重新计算。

### 9.2 最小但有效的对照实验

先建立未改动基线，固定模型版本、tokenizer/template、量化格式、采样和硬件/驱动；记录输入/输出 token 长度分布、并发请求或到达速率。覆盖短输入短输出、长输入短输出、多轮共享前缀、并发混合负载。冷启动（模型加载/编译/图捕获）、冷前缀和热前缀分别测。充分预热，每种配置重复数次，报告中位数、均值与尾延迟；请求数少时尾分位数波动较大，明确样本数量，不夸大统计意义。

| 实验 | 变量 | 核心验证 |
|---|---|---|
| 权重精度 | BF16 vs 可支持的量化格式 | 权重大小、延迟、准确率/工具调用成功率 |
| Prefix caching | 相同输入分布下关闭/开启，分别冷暖状态 | 缓存命中、TTFT、累计 prefill 时间 |
| 并发调度 | 改变请求到达率、max-num-seqs 或 token budget | TTFT/ITL P95、吞吐、preemption |
| 长上下文 | 逐步增加真实 prompt tokens | KV 容量、峰值显存、长度限制、完成率 |
| Speculative decoding | 启用/关闭候选生成 | 接受 token 数、target 迭代次数、E2E、质量 |

性能实验应同时验证结构化输出、任务完成、工具调用参数和取消行为。Agent 的端到端时间还包括多次 LLM 请求、外部工具、检索、规划和网络；不能把工具自身变快误计为模型推理优化，也不能将推理 tok/s 增长直接等同于任务完成率增长。

### 9.3 Agent 上下文优化的实际权衡

一次任务可能发起十几次模型调用。固定 system/tool schema 和追加式对话有利于 prefix caching，长工具结果也可能反复进入上下文。压缩策略应在保留任务状态、证据、工具调用关联的前提下减少重复输入；可采用稳定前缀、只追加摘要、分块折叠及原文按需回读。若修改历史导致缓存失配，需考虑未来多轮少读 token 的收益是否超过当前重算成本。上下文窗口可配置到很大，不代表模型能在任意长输入上保持同样准确率，也不代表能容纳同等长度的多个并发请求。

项目面试中可以说明自己的实测硬件、模型 config（num_hidden_layers、num_key_value_heads、head_dim 等）、KV dtype、最大长度、并发、评测样本与指标变化；没有数据时就用上文方法解释如何验证，不借用原材料外部案例的性能数字作为自身结果。

## 10. 原始材料纠错与参考资料

素材依据：用户提供 ZIP 中按文件名时间排序的第 12–16、23–25 张截图（其中训练显存部分已于第二批展开）。保留部署权重、KV 公式、CPU 推理、推理框架及工程案例的讨论；将 GB/GiB 混用、固定显存倍数、固定响应秒数及框架绝对优劣修订为有条件的计算或实验方法。Prefill/Decode、采样、FlashAttention、prefix cache、chunked prefill、speculative decoding 与性能测量是本批基于公开技术资料的补充，不伪称来自原始截图。

核心资料：

- [GQA: Training Generalized Multi-Query Transformer Models from Multi-Head Checkpoints (2023)](https://arxiv.org/abs/2305.13245)
- [FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness (2022)](https://arxiv.org/abs/2205.14135)
- [Efficient Memory Management for Large Language Model Serving with PagedAttention (2023)](https://arxiv.org/abs/2309.06180)
- [Fast Inference from Transformers via Speculative Decoding (2023)](https://arxiv.org/abs/2211.17192)
- [vLLM 官方设计文档](https://docs.vllm.ai/en/latest/design/paged_attention/) / [调优指南](https://docs.vllm.ai/en/stable/configuration/optimization/) / [V1 技术博客](https://vllm-project.github.io/2025/09/05/anatomy-of-vllm.html)
- [Hugging Face Transformers KV Cache](https://huggingface.co/docs/transformers/main/kv_cache)
- [llama.cpp](https://github.com/ggml-org/llama.cpp) / [ONNX Runtime GenAI](https://onnxruntime.ai/docs/genai/) / [SGLang](https://github.com/sgl-project/sglang) / [TensorRT-LLM](https://github.com/NVIDIA/TensorRT-LLM)

配图的原始来源见各图注。
