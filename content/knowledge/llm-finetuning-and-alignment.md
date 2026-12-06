{"id":"llm-finetuning-and-alignment","title":"模型微调与偏好对齐","type":"knowledge","category":"训练与微调","date":"2026-12-06","summary":"从数据和训练目标出发，理解 PEFT、LoRA、QLoRA、SFT 和偏好优化的选型。","tags":["LoRA","QLoRA","SFT","偏好对齐"],"related":["llm-compression-and-inference-optimization","lora","llm-training-decision","training-memory-budget","q-interview-hr09-11","q-llm-sft-adapter-selection","q-llm-sft-preference-learning","q-alignment-why-grpo"],"source":"大模型微调与推理优化专题包_20261206.zip · 01_模型微调与偏好对齐.md"}

## 1. 微调在模型训练中的位置

| 阶段 | 主要目的 | 典型数据 |
|---|---|---|
| 预训练 | 学习通用语言与知识表示 | 大规模文本 |
| 领域继续预训练 | 继续学习特定领域语料 | 领域文本、专业文档 |
| SFT | 学习指令遵循、任务行为和输出格式 | 指令、输入、标准回答 |
| 偏好对齐 | 使输出更符合偏好、安全和质量要求 | 偏好比较、奖励信号 |

SFT 与领域继续预训练不同：继续预训练主要让模型进一步学习领域语料；SFT 主要教模型按照指令完成任务。偏好对齐通常建立在已有指令能力之上。

## 2. 全量微调与参数高效微调

### 2.1 两类方案

- **全量微调（Full Fine-tuning）**：更新模型全部或绝大部分参数，适配能力较强，但训练显存、计算和优化器状态开销较大。
- **参数高效微调（PEFT）**：冻结基础模型的大部分参数，只训练少量新增参数，降低训练成本，并便于保存、切换不同任务适配器。

### 2.2 常见 PEFT 方法

| 方法 | 核心机制 | 特点 |
|---|---|---|
| Adapter Tuning | 在网络层中插入额外模块 | 增加少量模块参数 |
| LoRA | 用低秩矩阵近似权重更新 | 参数少、应用广 |
| QLoRA | 量化基础模型后训练 LoRA | 降低基础模型显存占用 |
| Prompt Tuning | 学习连续向量形式的软提示 | 不直接更新原模型权重 |
| Prefix Tuning | 在 Transformer 层中引入可训练前缀 | 学习内部条件信息 |
| P-Tuning | 使用可训练提示表示引导模型 | 属于提示参数学习方法 |

**Prompt Tuning 不等于 Prompt Engineering。** Prompt Engineering 是人工设计输入文本；Prompt Tuning 是通过训练优化连续向量形式的软提示。

![LoRA 低秩矩阵示意](/media/finetuning-inference/lora-low-rank-matrices.svg)

## 3. LoRA 原理与参数

LoRA 冻结预训练权重，通过低秩矩阵学习权重更新量：

$$
W = W_0 + \Delta W,\qquad
\Delta W = \frac{\alpha}{r}BA
$$

- $W_0$：冻结的原始权重。
- $A$、$B$：需要训练的低秩矩阵。
- $r$：低秩矩阵的秩，影响可训练参数量和表达能力。
- $\alpha$：缩放系数，控制 LoRA 更新幅度。

### 3.1 常见配置

| 参数 | 含义 | 影响 |
|---|---|---|
| `r` | LoRA 秩 | 影响参数量和表达能力 |
| `lora_alpha` | 缩放系数 | 影响更新幅度 |
| `lora_dropout` | LoRA 分支 Dropout | 可用于降低过拟合风险 |
| `target_modules` | 插入 LoRA 的目标模块 | 决定哪些权重参与适配 |

不要把 `r=8/16` 或某个固定 alpha 当成通用最优值。配置应结合模型结构、数据量、任务复杂度和验证集表现确定。

### 3.2 LoRA 的工程特点

- 基础模型参数冻结，训练参数量显著减少。
- 不同任务可以保存不同适配器。
- 在支持的模型结构中，可以将 LoRA 权重合并到基础权重中，减少推理时额外模块开销。
- LoRA 并不自动保证任务效果；数据质量、目标模块和超参数仍然重要。

## 4. QLoRA 原理

QLoRA 是量化与 LoRA 的组合：先将基础模型权重量化并冻结，再训练 LoRA 适配器。

核心组成：

1. **NF4**：面向近似正态分布权重设计的 4-bit 数据类型。
2. **Double Quantization**：进一步量化量化常数，降低额外存储。
3. **Paged Optimizers**：帮助缓解训练过程中的显存峰值。

| LoRA | QLoRA |
|---|---|
| 通常在较高精度基础模型上训练适配器 | 先量化基础模型，再训练适配器 |
| 主要减少可训练参数和优化器状态 | 进一步降低基础模型权重的显存占用 |
| 适合资源允许的参数高效微调 | 适合显存资源受限的微调 |

量化训练仍需关注数值稳定性、计算精度和最终任务效果。

## 5. 微调数据集工程

### 5.1 数据来源

1. 内部数据：业务文档、工单、用户使用记录。
2. 公开数据：公开数据集和开源语料。
3. 人工标注：专家编写或审核的高质量样本。
4. 合成数据：大模型生成后，再通过规则或人工审核。

数据量不是唯一标准。任务相关性、标签一致性和样本质量往往更重要。

### 5.2 数据清洗与处理

- 去重：避免重复样本导致模型过度记忆。
- 脱敏：清除个人信息、账号和其他敏感数据。
- 标签纠正：处理错误标签、冲突标签和标准不统一。
- 格式统一：统一消息结构、字段和输出格式。
- 数据划分：建立独立训练集、验证集和测试集，防止数据泄漏。

对同一设备、用户、事件或时间序列产生的关联样本，应避免简单随机拆分造成训练集与测试集高度相似。

### 5.3 常见训练数据格式

| 任务 | 典型数据结构 |
|---|---|
| SFT | Prompt + Completion，或多轮 Messages |
| DPO | Prompt + Chosen + Rejected |
| GRPO | Prompt + 可计算奖励的任务样本 |

具体字段和格式以训练框架及 Trainer 的要求为准。

## 6. 微调训练流程与超参数

### 6.1 完整流程

1. **明确任务目标**：判断是否真的需要微调，先排查 Prompt、RAG 等低成本方案。
2. **准备训练数据**：收集、清洗、标注、格式化并划分数据集。
3. **确定训练方案**：选择基础模型、全量微调或 LoRA/QLoRA。
4. **执行训练**：监控训练损失、验证损失、显存和训练稳定性。
5. **验证评估**：比较微调前后任务表现，检查泛化和回归问题。
6. **部署迭代**：保存适配器、按需合并权重、部署并收集反馈。

### 6.2 训练参数

| 参数 | 作用 | 需要关注的问题 |
|---|---|---|
| Learning Rate | 控制参数更新幅度 | 过大可能不稳定，过小收敛慢 |
| Batch Size | 每次更新使用的样本量 | 影响梯度稳定性和显存 |
| Gradient Accumulation | 梯度累积 | 用小显存模拟较大有效 Batch |
| Epochs | 数据集训练轮数 | 过多可能过拟合 |
| Warmup | 学习率预热 | 缓解训练初期不稳定 |
| Weight Decay | 权重衰减 | 正则化手段之一 |
| Max Sequence Length | 最大序列长度 | 影响显存和样本截断 |

要区分 LoRA 参数（`r`、`alpha`、`target_modules`）与训练参数（学习率、Batch Size、Epochs）。

### 6.3 训练评估

至少检查：

- 训练损失与验证损失的变化趋势。
- 微调前后同一独立测试集上的任务指标。
- 输出格式、拒答边界和边界样本表现。
- 是否出现训练集过拟合、数据泄漏或能力回退。

不能仅凭训练 Loss 下降就认定微调成功。

## 7. RAG 与微调的选型

| 问题类型 | 优先考虑 |
|---|---|
| 外部知识经常更新 | RAG |
| 需要引用具体文档和证据 | RAG |
| 固定任务的输出格式不稳定 | SFT |
| 特定领域表达和任务行为需要适配 | SFT |
| 希望模型学习稳定的领域判断模式 | 评估微调 |
| 既需要领域知识又需要稳定行为 | RAG + 微调 |

这是工程选型原则，不是绝对边界。若问题本质是知识缺失或事实频繁更新，单纯微调通常不是最直接的知识更新机制。

## 8. 偏好对齐与强化学习

![SFT 与偏好对齐流程](/media/finetuning-inference/sft-alignment-flow.svg)

### 8.1 SFT 与 RLHF

SFT 主要教模型模仿高质量示范；偏好对齐则进一步利用反馈优化模型输出。

经典 RLHF 流程：

1. 收集人工编写的高质量回答。
2. 使用示范数据进行 SFT。
3. 对同一问题的多个回答进行人工偏好排序。
4. 使用偏好数据训练 Reward Model。
5. 使用 PPO 优化策略模型，并通过 KL 约束控制策略偏离参考模型的程度。

RLHF 是反馈与训练范式的统称，不等于 PPO；PPO 是经典 RLHF 路径中的一种优化算法。

### 8.2 RLHF、RLAIF、DPO、GRPO

| 方法 | 核心机制 | 主要区别 |
|---|---|---|
| RLHF | 利用人类反馈进行优化 | 反馈来源是人类 |
| RLAIF | 利用 AI 生成的反馈 | 降低部分人工偏好标注成本 |
| DPO | 直接利用偏好数据优化策略 | 不需要单独训练奖励模型并执行 PPO 流程 |
| GRPO | 根据同一问题的一组回答计算相对优势 | 不需要 PPO 中单独训练的 Critic |

**RLAIF**：可通过规则或原则指导 AI 评价回答，Constitutional AI 是代表性案例。

**DPO**：数据通常包含 Prompt、Chosen 和 Rejected。它直接优化偏好关系，不需要单独训练 Reward Model 和执行 PPO 流程，但仍使用参考策略参与优化。

**GRPO**：对同一问题采样一组回答，计算各自奖励，再根据组内相对奖励构造优势信号，优化策略。它不需要单独训练 PPO 中的 Critic/Value Model。

### 8.3 DeepSeek R1 的训练路径

**R1-Zero：**

- 从 DeepSeek-V3-Base 出发。
- 不经过 SFT 冷启动，直接进行强化学习。
- 使用 GRPO 和可验证奖励信号提升推理能力。
- 展现出推理行为的自发涌现，但也存在可读性和语言一致性问题。

**DeepSeek R1：**

1. Cold Start：收集高质量推理示范数据，进行初始 SFT。
2. Reasoning-oriented RL：通过强化学习提高数学、代码和逻辑推理能力。
3. Rejection Sampling + SFT：筛选高质量生成样本，结合通用数据再次 SFT。
4. RL for All Scenarios：通过后续强化学习提升通用场景下的有用性、安全性和偏好对齐。

值得理解的思想：

- 冷启动示范为强化学习提供更稳定的初始行为。
- 模型生成、数据筛选和再次训练形成数据迭代闭环。
- 推理能力与通用对话能力需要兼顾，不能只优化单一奖励指标。

## 9. 参考资料

- [LoRA: Low-Rank Adaptation of Large Language Models](https://arxiv.org/abs/2106.09685)
- [QLoRA: Efficient Finetuning of Quantized LLMs](https://arxiv.org/abs/2305.14314)
- [Hugging Face PEFT 文档](https://huggingface.co/docs/peft)
- [Hugging Face PEFT LoRA 配置](https://huggingface.co/docs/peft/main/en/package_reference/lora)
- [TRL Dataset Formats](https://huggingface.co/docs/trl/dataset_formats)
- [Training language models to follow instructions with human feedback](https://arxiv.org/abs/2203.02155)
- [Direct Preference Optimization](https://arxiv.org/abs/2305.18290)
- [Constitutional AI](https://arxiv.org/abs/2212.08073)
- [DeepSeekMath](https://arxiv.org/abs/2402.03300)
- [DeepSeek-R1](https://arxiv.org/abs/2501.12948)
