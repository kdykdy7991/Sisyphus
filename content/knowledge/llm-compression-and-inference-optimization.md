{"id":"llm-compression-and-inference-optimization","title":"模型压缩与推理优化","type":"knowledge","category":"模型推理与部署","date":"2026-12-06","summary":"沿 Prefill、Decode、显存、算子与请求调度拆解推理瓶颈，并统一基准口径。","tags":["推理优化","量化","KV Cache","vLLM"],"related":["llm-finetuning-and-alignment","cache","llm-inference-budget","q-cache","q-inference-flash-vs-paged","q-interview-171","q-inference-ttft-tpot","q-interview-138"],"source":"大模型微调与推理优化专题包_20261206.zip · 02_模型压缩与推理优化.md"}

## 1. 推理性能基础

![Prefill 与 Decode 时序](/media/finetuning-inference/prefill-decode-sequence.svg)

一次自回归 LLM 推理通常分为 Prefill 和 Decode 两个阶段。

### 1.1 Prefill

模型一次处理输入 Prompt 中的全部 Token，计算各层 Attention，并建立 KV Cache，随后产生第一个 Token。Prefill 通常具有较高的并行计算需求，容易受到计算能力限制。

### 1.2 Decode

模型基于已有 KV Cache，每次生成一个或一组 Token，并将新产生的 KV 追加到缓存。低并发逐 Token 生成时，Decode 常受到显存带宽和权重读取开销影响。

| 阶段 | 主要工作 | 常见瓶颈 |
|---|---|---|
| Prefill | 并行处理输入 Token | 计算量、Attention 显存读写 |
| Decode | 逐步生成输出 Token | 权重读取、KV Cache、调度 |

## 2. 推理性能指标

| 指标 | 含义 | 主要衡量 |
|---|---|---|
| TTFT | Time To First Token | 首 Token 延迟 |
| TPOT | Time Per Output Token | 后续 Token 平均生成耗时 |
| ITL | Inter-Token Latency | 相邻输出 Token 的间隔 |
| Throughput | 吞吐量 | 单位时间处理的 Token 数 |
| Concurrency | 并发数 | 同时处理的请求数量 |
| E2E Latency | 端到端延迟 | 请求发出至完成的总时间 |

当输出超过一个 token，且端到端计时截至最后一个输出 token、与 TTFT 使用同一开始时间时，可以按下式估算单请求 TPOT。只输出一个 token 时没有后续间隔，应单独处理。

$$
TPOT = \frac{T_{E2E}-TTFT}{N_{output}-1}
$$

逐 token 逐次可见时，单请求 TPOT 是相邻 token 间隔的平均值。ITL 通常看单个间隔及其分布，聚合权重和 TPOT 不同。服务端若将多个 token 打包进同一个流式块，客户端观察到的是块间隔，应说明如何计数和聚合。

## 3. KV Cache 与显存占用

Transformer 自回归生成时，历史 Token 的 Key 和 Value 可以缓存起来，避免每一步重新计算历史 K/V。

常用近似估算：

$$
M_{KV}=2\times L\times H_{KV}\times D\times S\times B\times Bytes
$$

- $L$：Transformer 层数。
- $H_{KV}$：KV Head 数量。
- $D$：每个 Head 的维度。
- $S$：序列长度。
- $B$：并发序列数量。
- `Bytes`：缓存数据类型的字节数。
- 2：分别存储 Key 和 Value。

实际显存还受到张量并行、滑动窗口注意力、MLA、混合架构等影响。

关键结论：模型权重并不是推理显存的全部。上下文越长、并发越高，KV Cache 的显存压力通常越大。

## 4. 模型压缩

![模型压缩三条路径](/media/finetuning-inference/model-compression-paths.svg)

### 4.1 量化

量化通过降低权重或激活值的数值精度，减少模型存储和计算开销。

| 类型 | 每个数值位数 | 特点 |
|---|---:|---|
| FP32 | 32 bit | 高精度，存储开销大 |
| FP16 | 16 bit | 常见半精度格式 |
| BF16 | 16 bit | 动态范围较大 |
| INT8 | 8 bit | 整数低精度表示 |
| INT4 | 4 bit | 显著降低权重存储 |
| FP8 | 8 bit | 适合支持 FP8 运算的硬件 |
| FP4 | 4 bit | 更激进的低精度表示 |

注意：位数降低不代表推理速度必然提升，实际取决于硬件指令、量化算子和模型瓶颈。

**PTQ 与 QAT**

- PTQ（Post-Training Quantization）：模型训练完成后再量化，不需要完整重新训练。
- QAT（Quantization-Aware Training）：训练或微调期间模拟量化误差，使模型适应低精度计算。

**常见方法**

| 方法 | 核心思路 |
|---|---|
| GPTQ | 基于近似二阶信息逐步优化权重量化 |
| AWQ | 利用激活信息保护重要权重 |
| bitsandbytes | 提供常见 INT8、4-bit 量化加载和训练能力 |
| FP8 | 利用硬件支持的低精度浮点运算 |

**权重与激活精度**

- W4A16：权重 4-bit，激活 16-bit。
- W8A8：权重和激活均为 8-bit。

权重量化主要节省模型存储和权重读取带宽；权重与激活共同量化，则可能进一步提高矩阵计算效率。

量化选型要同时看精度损失、显存占用、推理速度和硬件支持。

### 4.2 知识蒸馏

蒸馏将教师模型的知识迁移给学生模型：

1. 教师模型对训练样本生成预测分布。
2. 学生模型学习教师模型的输出。
3. 通过蒸馏损失和任务损失优化学生模型。
4. 部署更小的学生模型。

关键概念：

- Teacher Model：教师模型。
- Student Model：学生模型。
- Soft Labels：包含类别概率信息的软标签。
- Temperature：调节输出概率分布的平滑程度。

软标签包含教师模型对其他候选类别的相对判断信息，不只是标准答案。蒸馏不保证学生模型一定达到教师模型的能力，效果取决于教师质量、数据、学生容量和任务。

### 4.3 剪枝

剪枝删除模型中的部分权重或结构，以降低模型规模和计算量。

| 类型 | 机制 | 特点 |
|---|---|---|
| 非结构化剪枝 | 将单个权重置零 | 稀疏度高，但需要稀疏算子支持 |
| 结构化剪枝 | 删除通道、神经元或模块 | 更容易获得实际计算加速 |

代表性研究：

- Wanda：根据权重大小与输入激活信息评估剪枝重要性。
- SparseGPT：通过近似重构方法，对大规模语言模型进行一次性剪枝。

**关键点：** 参数减少不等于实际推理速度必然提高。硬件和推理内核必须能够利用对应稀疏结构。

## 5. 推理系统优化

### 5.1 FlashAttention

FlashAttention 是 IO-Aware Attention 算法。

传统 Attention 在计算过程中需要频繁读写 GPU 高带宽显存（HBM），中间结果的读写开销较大。FlashAttention 通过分块计算（Tiling），利用 GPU 片上 SRAM，减少 HBM 与片上存储之间的数据传输。

特点：

- 保持精确 Attention 计算，不是简单近似注意力。
- 降低显存读写开销。
- 改善长序列 Attention 的计算效率。

### 5.2 PagedAttention

PagedAttention 借鉴操作系统虚拟内存分页思想，将 KV Cache 切分为固定大小的 Block。

基本机制：

1. 将 KV Cache 切分为固定大小的物理 Block。
2. 每个请求维护逻辑 Block 到物理 Block 的映射。
3. 请求生成新 Token 时按需分配 Block。
4. 请求结束后释放 Block，供其他请求复用。

收益：

- 降低显存碎片和预留浪费。
- 支持灵活的 KV Cache 管理。
- 支持多个请求之间共享 KV Cache Block。

PagedAttention 是 vLLM 高吞吐服务架构的重要基础。

![推理系统优化分层](/media/finetuning-inference/inference-optimization-layers.svg)

### 5.3 三种容易混淆的技术

| 技术 | 主要解决的问题 |
|---|---|
| FlashAttention | Attention 计算过程中的显存读写效率 |
| PagedAttention | KV Cache 的分页存储与管理 |
| Continuous Batching | 多请求的动态调度与批处理 |

**Continuous Batching（连续批处理）**：允许已完成请求退出、新请求动态加入，未完成请求继续生成，并在推理步骤间重新调度。它可以提高 GPU 利用率，避免长请求拖住整批短请求。

三者可以协同工作，但不是同一种技术。

### 5.4 Prefix Caching

Prefix Caching 复用已经计算过的相同 Prompt 前缀的 KV Cache。

例如：

- 请求 A：系统提示词 + 用户问题 A。
- 请求 B：相同系统提示词 + 用户问题 B。

如果前缀满足缓存匹配条件，第二个请求可以复用已缓存的前缀计算结果，减少重复 Prefill。

适用场景：

- Agent 使用较长且固定的 System Prompt。
- 多轮对话持续追加内容。
- 多个请求共享相同的知识库说明或任务指令。

注意：

- 前缀必须满足缓存匹配条件。
- 不能简单认为语义相同就能命中。
- 主要优化 Prefill，不直接加速 Decode。
- 测试性能时要区分冷缓存与热缓存。

### 5.5 Speculative Decoding

推测解码使用草稿模型或其他草稿生成机制先提出多个候选 Token，再让目标模型并行验证。

流程：

1. Draft Model 生成一段候选 Token。
2. Target Model 并行计算并验证候选结果。
3. 接受符合验证规则的 Token。
4. 遇到不符合条件的 Token 时，根据采样算法修正并继续生成。

优势：

- 减少大模型逐 Token 串行执行次数。
- 在适合的场景下提高 Decode 速度。
- 正确的推测采样算法可以保持目标模型原有输出概率分布。

局限：

- 草稿与目标模型预测一致性影响加速效果。
- 草稿生成本身存在计算成本。
- 任务、硬件和接受率不同，实际收益也不同。

推测解码不一定需要额外训练一个小模型，也可以使用其他草稿生成机制。

## 6. 推理框架与选型

| 框架 | 核心定位 | 典型场景 |
|---|---|---|
| vLLM | 高吞吐 LLM 推理服务 | GPU 在线推理、多请求并发 |
| llama.cpp | 轻量跨平台推理 | CPU、GPU、本地离线部署 |
| TensorRT-LLM | NVIDIA GPU 推理优化 | NVIDIA GPU 高性能部署 |
| ONNX Runtime | 通用模型执行与图优化 | 跨平台推理、量化部署 |

**vLLM**：重点关注 PagedAttention、连续批处理、KV Cache 管理、Prefix Caching 等服务端机制。

**llama.cpp**：重点关注 GGUF 模型格式、低比特量化、CPU/GPU 混合推理及多种硬件后端。

**TensorRT-LLM**：重点关注 NVIDIA GPU 上的算子优化、低精度计算、调度和推理运行时优化。

**ONNX Runtime**：重点关注 ONNX 计算图执行、算子优化、Execution Provider 和量化。它与专门的 LLM 服务引擎并非完全相同的产品类别。

最终选型取决于模型架构、硬件、部署方式、并发要求和维护成本。

## 7. 推理优化评测

| 维度 | 测试内容 |
|---|---|
| 模型质量 | 准确率、任务成功率、输出格式 |
| 模型加载 | 加载耗时、权重显存 |
| 首包体验 | TTFT（含排队和首包相关耗时，依测量边界而定） |
| Decode | TPOT、ITL |
| 服务能力 | 并发数、输出 Token 吞吐量 |
| 资源消耗 | GPU 显存、GPU 利用率 |

实验原则：

1. 固定模型、硬件、输入和输出长度。
2. 每种配置先预热，再重复测量数次，统计平均值和波动。
3. 至少比较低并发和目标并发两个场景。
4. 同时记录质量损失和性能收益。
5. 观察 P50、P95，不能只看平均延迟。
6. 区分冷缓存和热缓存，避免 Prefix Cache 命中造成结果虚高。

## 8. 参考资料

- [Hugging Face Quantization: Choose a method](https://huggingface.co/docs/transformers/en/quantization/selecting)
- [Hugging Face Quantization Concepts](https://huggingface.co/docs/transformers/quantization/concept_guide)
- [PyTorch AO Quantization-Aware Training](https://github.com/pytorch/ao/blob/main/docs/source/workflows/qat.md)
- [Distilling the Knowledge in a Neural Network](https://research.google/pubs/distilling-the-knowledge-in-a-neural-network/)
- [Wanda: A Simple and Effective Pruning Approach for LLMs](https://proceedings.iclr.cc/paper_files/paper/2024/hash/14c856c7a41297804de4c4890e846b25-Abstract-Conference.html)
- [SparseGPT](https://proceedings.mlr.press/v202/frantar23a.html)
- [FlashAttention](https://proceedings.neurips.cc/paper_files/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract-Conference.html)
- [PagedAttention / vLLM paper](https://doi.org/10.1145/3600006.3613165)
- [Hugging Face: How caching works](https://huggingface.co/docs/transformers/en/cache_explanation)
- [vLLM Automatic Prefix Caching](https://docs.vllm.ai/en/stable/features/automatic_prefix_caching/)
- [Speculative Decoding](https://proceedings.mlr.press/v202/leviathan23a.html)
- [vLLM Architecture Overview](https://docs.vllm.ai/en/latest/design/arch_overview/)
- [vLLM Optimization and Tuning](https://docs.vllm.ai/en/stable/configuration/optimization/)
- [vLLM Metrics](https://docs.vllm.ai/en/latest/design/metrics/)
- [llama.cpp](https://github.com/ggml-org/llama.cpp)
- [TensorRT-LLM Overview](https://nvidia.github.io/TensorRT-LLM/latest/overview.html)
- [ONNX Runtime Quantization](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html)
