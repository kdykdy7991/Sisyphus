{"id":"k-llm-finetuning-compression","title":"大模型微调与模型压缩","type":"knowledge","category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:27:48.156Z","source":"《大语言模型专题_完整接入包》 · k-llm-finetuning-compression.md","summary":"区分参数更新与模型压缩，解释微调、显存估算、蒸馏、量化与剪枝。","tags":["大语言模型","专题资料"],"related":["q-llm-distillation","q-llm-finetuning-choice","q-llm-lora-mechanism","q-llm-pruning","q-llm-ptq-qat","q-llm-qlora-mechanism","q-llm-quantization-mechanism","q-llm-training-memory-budget"]}

## 导读

微调解决的是**模型怎样适应目标任务**，压缩解决的是**怎样以更低的资源代价提供可接受的能力**。两者可以联合使用，但不能简单地把训练参数少、模型文件小和推理速度快等同起来。本篇从参数更新、训练显存、压缩机制一直讲到工程验收。

## 1. 微调解决什么问题

### 1.1 先区分训练目标和参数更新方式

预训练模型已经学会大量语言规律，但未必能够稳定完成特定领域的任务、遵循输出格式或执行工具使用策略。微调利用目标数据调整模型行为。

SFT、DPO、PPO、GRPO 描述的是训练目标及优化过程；Full Fine-Tuning、LoRA、QLoRA 描述的是参与更新的参数及其表示方式。它们不是同一维度的互斥选项。例如 SFT 可以采用全参数微调，也可以只训练 LoRA adapter；偏好优化也可以采用 PEFT（Parameter-Efficient Fine-Tuning）。

| 目标 | 更适合优先尝试的方法 | 原因 |
|---|---|---|
| 新增频繁变化的产品知识、操作手册 | RAG / 工具查询 | 事实可更新、可追溯，不需要重训 |
| 稳定特定业务决策、回答格式、工具使用习惯 | Prompt/约束解码基线，再考虑 SFT | 持久改变模型行为，但格式合法仍应有运行时校验 |
| 模型已有能力但输出偏好不符合要求 | SFT 或偏好优化 | 有示范答案或偏好数据时可直接监督 |
| 大量新的领域语言分布 | 领域继续预训练，再按需 SFT | 学习领域语言与知识模式，成本更高 |
| 模型太大，无法满足部署约束 | 量化、蒸馏、剪枝或更小基座 | 优化部署，而非单纯改变任务行为 |

微调不能保证事实正确，也不是数据库更新机制。尤其是 Agent 的工具参数校验、执行权限、证据引用、拒判规则，应由模型与系统共同承担，不能只依靠训练。

### 1.2 全参数微调的运行过程

一次 SFT 训练迭代的逻辑过程：

1. 将消息按目标模型的 chat template 编码，产生 token ID、attention mask 与 labels。若目标是仅学习 assistant 输出，需对其他 token 和 padding 的 labels 进行屏蔽（常用 `-100`）。
2. 前向计算各位置的 logits，采用因果语言模型的 next-token loss：模型在前缀条件下预测下一个 token。训练阶段通常可以并行计算所有已知序列位置。
3. 根据 loss 反向传播，计算可训练参数的梯度。
4. 梯度累积到设定次数后，按需进行梯度裁剪，优化器更新权重并清理梯度。
5. 周期性验证，保存模型、优化器、调度器和训练状态（取决于 checkpoint 策略）；按验证结果选择 checkpoint，而非盲目选最后一个。

数据中消息边界、assistant mask、EOS、工具调用序列及 tokenizer 必须与目标部署一致。训练 loss 下降只能说明训练目标上的变化，不等于业务可用率上升。应在开始训练前用几条样本打印实际 token 与 labels，检查模型究竟在学习哪些位置。多轮工具调用数据还要区分模型生成的调用与外部工具返回的 observation，不能将后者无意中作为模型需要预测的目标。

全参微调会更新全部或几乎全部基座参数，容量最大，代价是梯度、优化器状态及训练 checkpoint 均随参数量增长。领域数据不足时可能出现过拟合或通用能力退化。它不是必然优于 LoRA；选择以验证集结果和硬件预算为依据。

参考：[Hugging Face TRL SFT Trainer](https://huggingface.co/docs/trl/main/en/sft_trainer)。

## 2. LoRA：低秩参数更新

### 2.1 低秩分解不是压缩整个原始权重

设一个线性层基座权重 W₀ 的形状为 d_out × d_in，输入为列向量 x。全参微调直接更新 W₀；LoRA 冻结它，学习一个低秩增量：

```text
ΔW = (α / r) · B A
A: r × d_in
B: d_out × r
h = W₀ x + (α / r) · B(Ax)
```

r 远小于 d_in、d_out 时，新增参数为 r(d_in+d_out)，而不是 d_in×d_out。LoRA 假设目标任务所需的权重变化可以用低秩更新近似，并不假设 W₀ 本身低秩。标准 LoRA 常采用 α/r 缩放；其他变体可采用不同缩放规则。

初始化常使 A 随机、B 为零，从而 ΔW=0，训练开始时不改变基座的输出。随后 B 先获得梯度，A 的梯度在 B 不再为零后开始变化。实际框架也支持其他初始化方法。

![LoRA：冻结权重与低秩增量](/media/llm-principles/lora-fig1.png)

> **LoRA 的冻结权重与低秩增量**。原图图注强调「只训练 A 和 B」。同一输入沿两条路径计算，冻结权重提供基座输出，A 和 B 依次投影得到增量，在顶部与基座输出相加。
>
> 据 [LoRA 原论文图 1 图注](https://arxiv.org/pdf/2106.09685#page=1) 和 [§4.1](https://arxiv.org/pdf/2106.09685#page=4) 整理。

### 2.2 参数量计算：从实际张量出发

假设每层 Q、V 权重都为 4096×4096，共 32 层，仅注入这两个模块，r=16，不训练 bias 或其他模块：

| 计算对象 | 公式 | 参数量 |
|---|---|---:|
| 一个原始矩阵 | 4096×4096 | 16,777,216 |
| 一个 LoRA adapter | 16×(4096+4096) | 131,072 |
| 每层 Q、V 两个 adapter | 2×131,072 | 262,144 |
| 32 层合计 | 32×262,144 | 8,388,608 |
| 相对 7B 基座 | 8,388,608 / 7,000,000,000 | 约 0.12% |

原始素材给出约 4000 万，这与上述 Q/V 假设不一致。若改为更多投影或 MLP 模块、增大 r，才可能得到更大的参数量。GQA 的 K/V 输出维度可能比 Q 小，计算应以实际 `weight.shape` 为准。MoE、融合 QKV、非标准线性层也需要检查模块实现。

| 配置 | 实际影响 | 工程注意点 |
|---|---|---|
| r | 更新容量和参数量近似线性增长 | 从小规模对照开始，不把 rank 当作越大越好 |
| lora_alpha | 更新的缩放 | 与 rank、学习率共同影响优化 |
| target_modules | 决定哪些权重适应任务 | Q/V 是常见示例；全线性层通常拥有更大适配容量 |
| lora_dropout | 训练时对 adapter 输入做 dropout（常见实现） | 小数据可对照是否缓解过拟合 |
| learning_rate | 更新步幅 | 观察验证指标、梯度与 loss，不照搬其他模型超参 |

### 2.3 为什么冻结权重还能反向传播

冻结 W₀ 只表示不需要为它保存参数梯度或优化器状态，不等于从计算图删除该层。令 g=∂L/∂h，则输入梯度含 W₀ᵀg 和 LoRA 分支的贡献。梯度必须穿过冻结层到达更早位置的 adapter。

因此，LoRA 仍然要执行基座的前向，并在训练中保存或重算必要激活；参数减少 99% 并不等于训练显存或计算时间减少 99%。显存瓶颈可能从优化器状态转移到长序列激活值。

一个简化的 PyTorch 形状示意（不包含 dropout、量化和完整训练器）：

```python
# x: [batch, seq, d_in], W0: [d_out, d_in]
W0.requires_grad_(False)
A = torch.nn.Parameter(torch.randn(r, d_in) * 0.01)
B = torch.nn.Parameter(torch.zeros(d_out, r))
y = F.linear(x, W0) + (alpha / r) * F.linear(F.linear(x, A), B)
# optimizer 仅持有 A、B；其余模型模块是否训练另行配置
```

### 2.4 Adapter 的部署与管理

LoRA checkpoint 通常保存 A/B 与配置，不包含基座模型。部署时有两条常用路径：

- **动态挂载**：共享一份基座，按请求选择 adapter；方便多业务切换、回滚与版本管理，但需要服务端支持，额外计算及批处理调度可能产生开销。
- **合并权重**：在兼容的精度和框架下计算 W'=W₀+ΔW，导出普通模型。标准 LoRA 合并后没有额外低秩分支计算，但每个合并模型需要自己的完整权重，且不能假定所有量化格式都支持无损合并。

保存基座模型的精确版本、tokenizer、chat template、adapter 配置、训练数据版本和评测结果。不要把同名但不同 revision 的模型当作兼容基座。量化基座合并时经常涉及反量化/重建与再量化，必须评估最终 artifact，而不是只测训练期 adapter。

参考：[LoRA 原论文](https://arxiv.org/abs/2106.09685)、[Microsoft 实现](https://github.com/microsoft/LoRA)、[HF PEFT LoRA](https://huggingface.co/docs/peft/main/conceptual_guides/lora)。

## 3. QLoRA：冻结的低精度基座与高精度适配器

### 3.1 QLoRA 具体改变了什么

LoRA 解决可训练参数状态过多的问题，但普通 LoRA 仍需以 BF16/FP16 等精度保存大部分基座权重。QLoRA 将冻结基座的线性层权重以 4-bit 方式存储，通过反量化或融合内核参与较高精度计算，训练低秩 adapter。

| 对象 | 普通 LoRA（示例） | QLoRA（示例） |
|---|---|---|
| 基座权重存储 | BF16 | 4-bit NF4 + 量化元数据 |
| 基座参数更新 | 否 | 否 |
| Adapter 存储/训练 | 浮点 | 浮点，不要求为 4-bit |
| 线性层计算 | BF16 等 | 反量化后 BF16 等，取决于内核 |
| 激活与反传 | 仍有 | 仍有 |

QLoRA 原论文提出三项主要机制：

- **NF4（4-bit NormalFloat）**：用适合近似正态分布权重的非均匀码本表示数值，通常按块缩放；与均匀 INT4 不是同一种数值格式。
- **Double Quantization**：进一步量化每块的量化常数，降低 scale 等元数据占用，仍需保存必要的反量化信息。
- **Paged Optimizers**：借助统一内存与分页处理显存峰值；不是把整个训练过程无成本地放到 CPU，也不消除所有 OOM。

QLoRA 论文报告在其特定配置下实现单张 48GB GPU 微调 65B 模型。这是论文实验结果，不是所有模型、序列长度、batch size、后端组合都能复现的硬件承诺。

参考：[QLoRA 原论文](https://arxiv.org/abs/2305.14314)、[HF PEFT Quantization](https://huggingface.co/docs/peft/developer_guides/quantization)。

![QLoRA：全参微调、LoRA 与 QLoRA](/media/llm-principles/qlora-paper.png)

> **全参数微调、LoRA 与 QLoRA 的内存开销**。QLoRA 在 LoRA 基础上把冻结的 Transformer 基座量化为 4 bit，并用分页优化器应对内存峰值。图中蓝色箭头表示参数更新，绿色箭头表示梯度流，紫色箭头表示优化器状态的分页搬移。
>
> 据 [QLoRA 原论文图 1 图注](https://arxiv.org/html/2305.14314v1#S1.F1) 和图例整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

### 3.2 工程配置示例

下面使用 Transformers + PEFT + bitsandbytes 描述模型准备流程。它是示例代码，未在本批实际加载模型或运行 GPU 训练；模型路径、模块名称及库版本须结合环境验证。

```python
import torch
from transformers import AutoModelForCausalLM, BitsAndBytesConfig
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

quant = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=torch.bfloat16,
)
model = AutoModelForCausalLM.from_pretrained(
    "<local-base-model>", quantization_config=quant,
)
model = prepare_model_for_kbit_training(model)
model.config.use_cache = False  # 训练中通常关闭推理 KV cache
cfg = LoraConfig(
    r=16, lora_alpha=32, lora_dropout=0.05,
    target_modules=["q_proj", "v_proj"],
    task_type="CAUSAL_LM", bias="none",
)
model = get_peft_model(model, cfg)
model.print_trainable_parameters()
# 然后构建训练数据、collator、Trainer 与 optimizer。
# 确认设备支持 BF16，目标模块真实存在，训练只更新预期参数。
```

训练过程中遇到 OOM，先确认发生在模型加载、forward、backward 还是 optimizer step；不同阶段的瓶颈不同。若激活占主导，应先缩短 sequence length、减小 micro batch、启用 gradient checkpointing 或更节省内存的 attention 实现；若 optimizer state 占主导，可考虑 PEFT、低精度优化器、分片或 offload。分页有数据传输代价；梯度累积可以保持较大的有效 batch，但不减少模型权重的常驻显存。

## 4. 微调显存如何估算

### 4.1 用统一假设分解静态开销

设基座 P=7×10⁹，adapter 参数 L=8,388,608（第 2.2 节假设），统一用十进制 GB（1 GB=10⁹ 字节）。选择 BF16 参数存储（2 B）、FP32 参数梯度（4 B）、Adam 一阶和二阶状态（各 4 B，共 8 B），不计可选 FP32 master copy，不计激活和临时缓冲。这是为了与原始素材进行同口径比较，并不表示 PyTorch 所有配置都以 FP32 保存梯度或 Adam 状态。

| 项目 | 全参数微调 | LoRA | QLoRA（理论下限） |
|---|---:|---:|---:|
| 基座权重 | 14.00 GB | 14.00 GB | 3.50 GB |
| Adapter 权重 | — | 0.0168 GB | 0.0168 GB |
| 参数梯度 | 28.00 GB | 0.0336 GB | 0.0336 GB |
| Adam 状态 | 56.00 GB | 0.0671 GB | 0.0671 GB |
| 合计 | 98.00 GB | 14.1174 GB | 3.6174 GB |

![统一假设下的静态张量开销对比](/media/llm-principles/memory-budget.svg)

> **统一假设下的静态张量开销**。柱状图对应上表的静态显存估算。4-bit 理论值尚未计入量化比例因子（scale）、非量化层和对齐开销，训练峰值还需计入激活等运行时开销。
>
> 原创数据图，按上表假设计算。

如果保存额外 FP32 master weights，全参再加 28 GB，LoRA/QLoRA 对可训练 adapter 再加约 0.0336 GB。若实际梯度采用 BF16、优化器采用其他数据类型、参数或状态被 ZeRO/FSDP 分片，数字会不同。

原始材料把梯度检查点列为让固定 98 GB 放入单张 80GB 卡的方式，这不准确：**checkpointing 针对激活，而不是这部分固定状态。** 在假设成立时，必须改变静态状态的布局或大小，例如分片、offload、PEFT 或不同精度方案。

### 4.2 为什么实际显存通常更高

实际训练峰值 = 常驻权重 + 梯度 + 优化器状态 + 激活/重算工作区 + 算子临时缓冲 + 通信/分片缓冲 + allocator 开销等，且各对象生命周期不完全重合。

常见隐藏状态张量规模与 B×T×H 有关，其中 B 是 micro batch，T 是实际参与计算的序列长度，H 是隐藏维度。普通显式 attention score 还可能产生与 B×heads×T² 相关的开销；FlashAttention 等算法避免完整物化 attention 矩阵，不能用固定系数覆盖所有模型。Padding、packing、checkpointing 策略、层数、计算精度都会影响峰值。

| 措施 | 主要节省什么 | 主要代价或限制 |
|---|---|---|
| LoRA | 基座梯度、优化器状态 | 适配容量受限制，仍计算基座 |
| QLoRA | 进一步压缩基座权重存储 | 反量化、内核兼容性与量化误差 |
| Gradient checkpointing | 保存的激活 | 反向时额外重算 |
| 减少 micro batch + 梯度累积 | 单次 forward/backward 峰值激活 | 更多 micro step；可能降低吞吐 |
| ZeRO/FSDP | 分片状态、梯度、参数（视策略） | 多卡通信、all-gather 峰值 |
| CPU offload | GPU 上的部分常驻状态 | PCIe/CPU 内存与传输代价 |

PPO 可能包含 actor、critic、reference、reward 模型；GRPO 使用组内相对奖励估计优势，可不维护独立 critic，奖励也可由可验证规则给出。但这不是固定 4 份与 2 份同尺寸完整模型的硬件公式：冻结模型可共享/卸载，reference 的实现取决于算法配置，rollout 需要生成和 KV cache，组内采样数会影响推理及训练负载。不能仅按参数总数推出最低 GPU 数或断言 GRPO 显存必定减半。

### 4.3 如何实测

先记录 GPU 总显存、框架版本、基座/adapter 参数量、数据类型、序列长度分布、micro batch、梯度累积、是否 checkpointing、分布式策略。训练一个覆盖 optimizer step 的完整迭代并预热，再测多步峰值和吞吐。PyTorch 的 `max_memory_allocated()` 表示张量分配峰值，`max_memory_reserved()` 还包含缓存分配器保留空间；它们与 `nvidia-smi` 进程占用并不等价，其他 CUDA 库分配也未必计入。对比须保持相同有效 batch、数据和上下文策略。

## 5. 知识蒸馏：从教师输出学习更小的学生

### 5.1 Logits 蒸馏

知识蒸馏通过教师模型提供训练监督，让学生模型学习目标分布，而不只是唯一正确标签。教师通常冻结，学生参与训练。学生可以采用更小的网络，但蒸馏本身也可发生在相同大小的模型之间。

经典分类蒸馏使用温度 T 调整分布：

```text
p_T = softmax(z_teacher / T)
q_T = softmax(z_student / T)
L = (1 - λ) CE(y, softmax(z_student)) + λ T² KL(p_T || q_T)
```

CE 是硬标签监督，KL 是教师分布与学生分布之间的差异。T>1 通常让分布更平缓，暴露非最高类别之间的相对关系；T² 是经典组合中用于补偿温度对梯度尺度的影响。λ、T 需要实验选择，公式不是所有蒸馏方法的统一定义。

例如一个三分类任务：

| 监督信息 | A | B | C |
|---|---:|---:|---:|
| 硬标签 | 1.00 | 0.00 | 0.00 |
| 教师软标签（示意） | 0.75 | 0.23 | 0.02 |
| 学生当前输出（示意） | 0.75 | 0.02 | 0.23 |

两者 top-1 都是 A，但学生把 B 与 C 的相对可能性弄反；分布监督能够提供硬标签缺少的信息。并不是说教师的概率必然可信，教师错误也可能被学生学到。

参考：[Hinton et al., Distilling the Knowledge in a Neural Network](https://arxiv.org/abs/1503.02531)。[Qualcomm 官方教师/学生图](https://www.qualcomm.com/news/onq/2023/11/accelerating-generative-ai-at-the-edge) 是分类蒸馏的可视参考，不能直接等同于 LLM 序列蒸馏。

![分类蒸馏的教师与学生](/media/llm-principles/distillation.jpg)

> **分类蒸馏中的教师与学生**。较小的学生模型通过匹配教师模型的 logits（归一化前的类别分数）学习教师的输出分布。图中学生还可以用真实类别标签计算分类损失。
>
> 据 [Qualcomm 官方图注与知识蒸馏小节](https://www.qualcomm.com/news/onq/2023/11/accelerating-generative-ai-at-the-edge) 整理。

### 5.2 LLM 生成场景中的蒸馏

| 方式 | 教师提供什么 | 学生如何学习 | 主要限制 |
|---|---|---|---|
| Token-level logits distillation | 每个前缀的词表概率或 logits | 分布损失，例如 KL | 需要教师输出分布；词表、token 对齐及存储成本 |
| Sequence-level distillation | 教师生成的完整答案、解释或工具调用轨迹 | 将生成结果作为 SFT 样本 | 缺少完整概率信息；可能传播错误 |
| Feature distillation | 隐藏层、注意力等中间信息 | 对齐经过映射的内部表示 | 需要访问模型内部，层和维度可能不匹配 |

调用闭源教师 API 通常只能稳定得到生成文本，某些接口有有限 top logprobs，也不等于完整词表分布。实际工程更常把生成结果作为示范数据，进行去重、过滤与独立验证后训练学生。不同 tokenizer 的逐 token KL 不能直接逐元素比较；需要对齐策略，或采用序列级监督。

针对领域 Agent 的一个**设计示例**：用专家核验的高质量教师轨迹训练一个轻量策略模型，让它学习从设备状态、已知证据到候选处置建议的映射；不让教师生成的未经验证答案直接成为真值。按故障事件、设备或时间分割训练/验证/测试集，防止同源工单泄漏；对高风险动作、缺失信息、分布外样本独立评估，并保留人工复核或拒判机制。此处是示例方案，不表示已有项目使用了蒸馏。

## 6. 量化：改变数值表示与计算方式

### 6.1 量化和反量化的基本计算

以均匀仿射整数表示为例，浮点 x 映射到整数 q：

```text
q = clip(round(x / s) + z, qmin, qmax)
x_hat = s × (q - z)
```

s 是 scale，z 是 zero point。对称量化常令 z=0，非对称量化允许零点偏移。具体范围、舍入方式取决于量化方案。NF4、FP8、FP4 等数值格式并非全部遵循这套均匀整数公式。

取有符号对称 4-bit 示例，使用 [-7,7] 的量化范围，某组绝对最大值 1.4，s=1.4/7=0.2，z=0。

| 浮点 x | 量化 q | 反量化 x_hat | x_hat−x |
|---:|---:|---:|---:|
| -1.40 | -7 | -1.40 | 0.00 |
| -0.73 | -4 | -0.80 | -0.07 |
| -0.18 | -1 | -0.20 | -0.02 |
| 0.33 | 2 | 0.40 | 0.07 |
| 1.40 | 7 | 1.40 | 0.00 |

![4-bit 对称均匀量化的数值网格与舍入误差](/media/llm-principles/quantization-grid.svg)

> **4-bit 均匀量化的数值网格**。圆点是原值，箭头指向舍入后的网格点。未触发裁剪时，最近邻舍入的绝对误差至多约为半个量化步长。超出表示范围时，裁剪可带来更大误差。
>
> 原创数值示意，使用上表的对称量化参数。

离群值会拉大 scale，使多数小值的表示精度下降。Per-tensor、per-channel、per-group、per-token 等粒度描述 scale 共享范围，粒度更细通常更有利于表达局部范围，却需要更多元数据并限制内核实现。权重量化通常按 channel/group 等，动态激活量化可按 token 等粒度，具体取决于算法。

### 6.2 PTQ、QAT 与量化感知微调

| 技术 | 训练时的行为 | 部署产物 | 适用场景 |
|---|---|---|---|
| PTQ（训练后量化） | 无常规梯度训练，部分算法需校准样本或层级优化 | 真实低位宽权重/激活方案 | 已有模型快速压缩 |
| QAT（量化感知训练） | 前向引入 fake quant，优化模型对量化误差的适应性 | 训练完成后转换为目标低精度格式 | PTQ 质量不足且有训练资源 |
| 量化感知微调 | 从预训练/微调 checkpoint 开始做 QAT | 同 QAT，按目标后端转换 | 以更低训练成本恢复量化后能力 |
| QLoRA | 冻结 4-bit 基座，更新浮点 adapter | 量化基座+adapter 或经处理的导出模型 | 低显存任务适配 |

QAT 的典型流程：prepare 插入 fake quant，前向模拟量化/反量化误差，保留可优化的浮点参数，反向通常使用 STE（Straight-Through Estimator）等近似梯度；训练后 convert 生成实际可用于推理的量化权重及算子表示。Fake quant 训练并不一定节省显存或训练时间。QAT 不必须从零预训练；原素材所称 QAF 更适合视为 QAT 在微调阶段的应用，不是所有框架都有独立的 QAF 类别。

![torchao：QAT 准备与转换](/media/llm-principles/qat.png)

> **量化感知训练（QAT）的准备与转换**。左侧 Prepare 在线性层前插入伪量化，模拟低精度舍入，同时保留可训练的浮点参数。训练结束后，右侧 Convert 将伪量化换成实际的量化和反量化操作。部署时，反量化可由后端与线性运算融合。
>
> 据 [torchao 官方文档图示与相邻正文](https://docs.pytorch.org/ao/stable/workflows/qat.html) 整理。

参考：[PyTorch QAT 文档](https://docs.pytorch.org/ao/stable/workflows/qat.html)。

### 6.3 LLM 量化方案与部署格式

W4A16 表示权重 4-bit、激活 16-bit；W8A8 表示权重和激活均采用 8-bit 表示（具体累加和输出精度另定）。FP8 是低精度浮点格式，不等同于 INT8。KV cache 的数据类型通常可单独选择；模型权重 4-bit 不代表 cache 也为 4-bit。

| 技术/格式 | 核心机制 | 边界 |
|---|---|---|
| GPTQ | 基于层级重建和二阶信息近似，逐步量化并补偿误差 | 常用权重量化；依赖校准与支持的内核 |
| AWQ | 利用激活统计识别敏感权重，通过通道缩放保护重要信息 | 常用低比特权重量化；不是单纯把敏感 1% 权重保持 FP16 |
| SmoothQuant | 将激活量化难度通过等价缩放转移到权重，支持 W8A8 | 需要合适校准、激活统计与后端 |
| NF4 / bitsandbytes | 块级 NF4 码本及缩放，常用于 QLoRA | 训练友好，不代表最快的服务量化格式 |
| GGUF | 模型权重、配置等信息的容器格式，支持多种量化类型 | GGUF 不是单一量化算法；需对应运行时支持 |
| FP8 / FP4 家族 | 使用低精度浮点及相关缩放方案 | 具体格式、scale 粒度、硬件和内核支持不同 |

参考：[GPTQ](https://arxiv.org/abs/2210.17323)、[AWQ](https://arxiv.org/abs/2306.00978)、[SmoothQuant](https://arxiv.org/abs/2211.10438)、[bitsandbytes](https://huggingface.co/docs/transformers/main/quantization/bitsandbytes)。

### 6.4 为什么量化不一定加速

7B 参数以 16-bit 存储的纯权重约 14 GB；INT8 约 7 GB；4-bit 理论为 3.5 GB。真实文件还包括未量化的 embedding/归一化等层（视配置）、scale、zero point、分组对齐和格式元数据。理论位宽比例不是实测显存比例，更不是速度比例。

量化减少权重读取的带宽压力，在低 batch、memory-bound decode 过程中往往有帮助。若缺少融合低精度 kernel，先反量化再调用浮点计算可能产生额外开销；高并发或长输入的计算瓶颈也可能不同。必须在目标 GPU/CPU、框架和实际请求形态上测 TTFT、TPOT、端到端延迟、吞吐量、显存和任务质量。原始材料中“普遍提升 2–4 倍”“4-bit 只有很小损失”等不能作为通用保证。

低比特量化可能影响复杂推理、数学计算、小概率 token 排序、工具名称选择与参数生成。通用 benchmark 接近，并不意味着领域错误率、格式遵循和高风险决策表现接近。量化后要重新做业务评测和必要的置信度校准。

## 7. 剪枝与极低比特表示

### 7.1 剪枝不仅仅是把权重置零

剪枝通过减少模型中不重要的连接或结构降低有效计算与存储需求。选择哪些连接可删除，可以依据权重幅值、激活统计、重建误差等。原素材把非结构化剪枝描述为随机删除，这不准确；随机只能作为一种基线，实际算法通常根据重要性选择。

| 方式 | 例子 | 实际部署收益 |
|---|---|---|
| 非结构化 | 任意位置权重置零 | 普通 dense GEMM 仍计算零，若不压缩格式，文件也不会自动变小 |
| 半结构化 | 2:4：每组 4 个权重保留 2 个位置 | 兼容硬件、布局及 kernel 时可减少计算和存储，元数据仍有开销 |
| 结构化 | 删除完整 attention head、FFN channel 或层 | 可产生更小 dense 矩阵，但需同步调整相连张量和结构 |

例如同一行权重 `[0.8, 0.1, -0.9, 0.02]`，按幅值做 2:4 剪枝后可以得到 `[0.8, 0, -0.9, 0]`。若仍用四个浮点值存储，物理大小不变；使用专用压缩表示时则保存两个非零位置上的权重及位置编码。

![2:4 稀疏矩阵与压缩存储](/media/llm-principles/sparsity.png)

> **2:4 稀疏矩阵与压缩存储**。左侧每组四个位置保留两个权重。右侧绿格存放保留值，紫格记录它们在原组中的位置，供稀疏矩阵乘法读取。
>
> 据 [PyTorch 图注及正文](https://pytorch.org/blog/accelerating-neural-network-training/) 整理。图源 [NVIDIA 技术文章](https://developer.nvidia.com/blog/structured-sparsity-in-the-nvidia-ampere-architecture-and-applications-in-search-engines/)。

SparseGPT 使用层级重建思想进行一次性剪枝；Wanda 结合权重幅值与输入激活范数评估重要性。结构化删 head 时需考虑 Q/K/V 与输出投影的关系，GQA 分组、残差维度等结构不一定允许直接删除。剪枝后可视需要恢复训练，但并非所有剪枝算法都要求重新训练。

参考：[SparseGPT](https://arxiv.org/abs/2301.00774)、[Wanda](https://arxiv.org/abs/2306.11695)、[PyTorch 2:4 sparsity](https://pytorch.org/blog/accelerating-neural-network-training/)。

### 7.2 二值化与其他极低比特模型

二值权重只使用两个取值或符号，常见示意为 ±1；三值权重还包含 0。是否同时量化激活由具体架构决定。极低比特模型往往需要专门训练配方、scale 与专用 kernel；不能认为把成熟 BF16 LLM 直接转换成 1-bit 就可保留原能力，也不能因位数少推断实际速度。

## 8. 如何进行工程决策与验收

### 8.1 先明确瓶颈，再选择技术

| 目标/现象 | 优先对照 | 不要误判 |
|---|---|---|
| 模型具备能力但业务格式或策略不稳定 | Prompt + schema 基线 → SFT/LoRA | 不要用量化解决语义能力问题 |
| 单卡微调装不下权重或状态 | LoRA/QLoRA、分片、checkpointing | 不要把所有 OOM 都归因于权重 |
| 已训练模型部署显存不够 | PTQ 与更小基座 | 不要只看文件大小，KV cache 等另算 |
| PTQ 后业务指标下滑 | 更高精度/更细粒度、混合精度、QAT | 不要只看平均准确率 |
| 极低延迟的窄任务 | 小模型基线、领域微调、蒸馏 | 不要假定蒸馏学生一定优于直接微调的小模型 |
| 有专用稀疏硬件与内核 | 结构化或半结构化剪枝 | 稀疏率不等于端到端加速率 |

推荐先建立 BF16（或可行的高精度）参考模型和未微调基线，然后只改变一个关键变量。对于 Agent 场景，至少覆盖普通问答、工具选择、参数合法性、端到端任务成功率、证据一致性、异常场景和高风险错误。资源指标按真实输入长度和并发分布记录，而不是只测一条短 prompt。

### 8.2 示例实验矩阵

以下是可执行的实验设计，不是实测结果；不要求为了矩阵完整而运行所有组合。按实际瓶颈选必要组别。

| 组别 | 基座 | 适配 | 部署精度 | 用于回答的问题 |
|---|---|---|---|---|
| A | 目标模型 | 无 | BF16 | 模型本身能否满足任务 |
| B | 同基座 | LoRA | BF16/合并 | 微调的独立增益 |
| C | 同基座 | QLoRA | 目标低精度 + adapter | 低显存适配能否保留任务能力 |
| D | B 的模型 | 同 B | 目标 PTQ | 量化带来的质量及性能变化 |
| E（按需） | 小模型 | 直接 SFT 或蒸馏 | 目标精度 | 小模型能否满足成本与延迟约束 |

各组使用相同测试样本、输入模板、工具 schema、解码策略与硬件，并记录 adapter 是否合并、量化格式、服务框架版本。评测中保留错误类型分布、拒判与高风险错误，不仅报告总体平均值；同一测试集不得用于反复挑参数。对于小样本，标明分母而不是夸大百分点变化。部署后保留原版本作为回滚路径。

## 9. 关联阅读与来源

- [第一篇：大模型架构与训练机制](#/doc/k-llm-architecture-training)，理解预训练、SFT、偏好对齐及工具调用训练。
- [Hu et al., LoRA (2021)](https://arxiv.org/abs/2106.09685)，低秩更新与 adapter 部署基础。
- [Dettmers et al., QLoRA (2023)](https://arxiv.org/abs/2305.14314)，NF4、Double Quantization 与分页优化器。
- [Hinton et al., Knowledge Distillation (2015)](https://arxiv.org/abs/1503.02531)，温度与软目标。
- [HF TRL SFT Trainer](https://huggingface.co/docs/trl/main/en/sft_trainer)、[PEFT LoRA](https://huggingface.co/docs/peft/main/conceptual_guides/lora)、[PEFT Quantization](https://huggingface.co/docs/peft/developer_guides/quantization)。
- [PyTorch torchao QAT](https://docs.pytorch.org/ao/stable/workflows/qat.html)，真实量化部署转换过程。
- [GPTQ](https://arxiv.org/abs/2210.17323)、[AWQ](https://arxiv.org/abs/2306.00978)、[SmoothQuant](https://arxiv.org/abs/2211.10438)、[SparseGPT](https://arxiv.org/abs/2301.00774)、[Wanda](https://arxiv.org/abs/2306.11695)。

原始素材中的固定显存倍数、LoRA 参数量、量化速度承诺及剪枝方式描述已按明确假设修正。
