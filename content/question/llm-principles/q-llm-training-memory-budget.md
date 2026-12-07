{"id":"q-llm-training-memory-budget","title":"如何估算大模型微调所需显存？为什么 LoRA 也会 OOM？","type":"question","related":["k-llm-finetuning-compression"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-training-memory-budget.md","summary":"分解权重、梯度、优化器、激活及动态工作区，避免固定倍数口诀。","tags":["大语言模型"],"stage":"性能影响","status":"initial"}

## 考察点

分解权重、梯度、优化器、激活及动态工作区，避免固定倍数口诀。

## 参考回答

我会先区分静态张量和运行过程中的峰值。静态部分包括基座和 adapter 权重、可训练参数梯度、优化器状态以及可能的 FP32 master weights；运行时还要考虑激活、算子工作区和通信缓冲。LoRA 主要减少梯度和优化器状态，基座前向及激活仍然存在，所以长序列下即使可训练参数非常少，也可能 OOM。

## 深入实现

按 7B、BF16 参数 2 字节、FP32 梯度 4 字节、Adam m/v 各 4 字节计算，静态状态为 14+28+56=98 GB，不含额外 master copy。LoRA 若仅训练约 839 万参数，则同口径 adapter 权重、梯度和状态约 0.1174 GB，外加基座 14 GB。QLoRA 的 4-bit 基座理论下限 3.5 GB，仍有量化元数据和非量化模块。实际梯度与 optimizer dtype 依实现而异，不能当成框架通用公式。

## 追问

**gradient checkpointing 能否解决固定状态超过 GPU 容量？**

不能。它以重算换取激活显存，固定参数和状态仍需通过 PEFT、分片、offload 或更低精度等方式解决。

**PPO 和 GRPO 显存差多少？**

GRPO 通常不需要独立 critic，但 rollout、reference、奖励计算与 group size 都影响开销。不是固定四个模型变两个，也不保证减半。

**如何确定 OOM 的瓶颈？**

按加载、forward、backward、optimizer step 定位，记录 allocated/reserved 峰值、序列长度和 micro batch，再针对瓶颈优化。

## 关联专题资料

[大模型微调与模型压缩](#/doc/k-llm-finetuning-compression)（第 4 节）。
