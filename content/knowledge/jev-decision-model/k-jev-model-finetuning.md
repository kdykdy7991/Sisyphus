{"id":"k-jev-model-finetuning","title":"大模型微调技术","type":"knowledge","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:28:44.421Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 专题资料/02_大模型微调技术.md","summary":"从领域任务出发，解释微调选型、数据划分、低秩适配、训练交付和后训练方法。","tags":["微调","LoRA","QLoRA","领域决策模型","DeepSeek-R1"],"related":["k-jev-decision-model","q-jev-when-finetune","q-jev-finetune-dataset","q-jev-lora-mechanism","q-jev-qlora-peft","q-jev-lora-hyperparameters","q-jev-finetune-workflow","q-jev-finetune-evaluation","q-jev-posttraining-methods","q-jev-deepseek-r1-training","q-jev-domain-project"],"factStatus":"论文、开源框架和项目方案分别标明出处。教学配置不作为项目实测。"}

## 导读

微调不是让模型记住所有业务资料，而是通过训练改变模型在特定任务上的行为分布。对于 Jev-like 决策模型，最重要的是学习证据、问题和候选策略之间的映射；对于生成式大语言模型（LLM，Large Language Model），则通常希望改善指令遵循、结构化输出、领域表达或推理行为。两者都需要先定义任务和评测，再选择训练方法。

## 1. 微调的目的与技术选型

### 1.1 预训练、后训练与微调

预训练通过大规模自监督目标学习语言、知识及通用表示，例如 仅解码器（Decoder-only）模型预测下一个 Token。后训练在已有模型基础上进一步优化指令遵循、偏好、推理或任务行为，常见手段包括监督微调（SFT，Supervised Fine-Tuning）、偏好优化和强化学习。微调强调从已有权重出发适配任务；它既可能用于通用后训练，也可能用于领域适配。继续预训练（CPT，Continued Pre-Training）中的领域适应预训练（DAPT，Domain-Adaptive Pre-Training）通常利用领域无标签文本延续语言建模目标，与用带标签任务样本做监督微调不同。

必须区分两个正交维度：**训练目标决定学什么；参数更新方式决定改哪些权重。** SFT 是监督目标，低秩适配（LoRA，Low-Rank Adaptation）是参数化更新方式，因此可以组合成 SFT + LoRA；直接偏好优化（DPO，Direct Preference Optimization）、组相对策略优化（GRPO，Group Relative Policy Optimization）也可采用 LoRA 更新策略。不是“SFT、LoRA、基于人类反馈的强化学习（RLHF，Reinforcement Learning from Human Feedback）三选一”。

### 1.2 什么时候值得微调

| 需求 | 优先选择 | 原因 |
|---|---|---|
| 指令不清、输出格式不稳定但模型本来会做 | Prompt、结构化输出约束 | 低成本、可快速迭代 |
| 缺乏最新事实、内部文档或业务证据 | 检索增强生成（RAG，Retrieval-Augmented Generation）、工具查询 | 知识更新不必重新训练，证据可追溯 |
| 高频任务中反复出现稳定的决策或行为错误 | 监督微调 | 将具有代表性的行为规律学习进参数 |
| 规则可精确表达，例如权限、金额、数值比较 | 代码或规则 | 确定性逻辑比概率模型更可靠 |

微调值得做需要同时满足：任务真实且高价值；存在稳定、可学习的模式；数据标注可信；现有模型在合理 Prompt/RAG 基线下仍有明显缺口；有独立评测验证增量收益。对于接收机运维，实时状态和操作记录仍通过 State 提供，微调学习的是从证据推断候选处置策略的规律，而不是背下每台设备的最新状态。

## 2. 微调方法与底层原理

### 2.1 全量微调与 PEFT

全量微调允许更新全部模型权重，适应空间大，但训练时要存储更多梯度和优化器状态，每个任务也可能需要独立保存整套权重。参数高效微调（PEFT，Parameter-Efficient Fine-Tuning）通常冻结大部分基础参数，仅训练新增模块或少量原参数。它降低训练与存储开销，并方便多个任务共用同一基础模型，但低容量适配可能限制效果，且并不意味着不会过拟合。

| 方法 | 训练参数 | 主要权衡 |
|---|---|---|
| Full fine-tuning | 全部模型参数 | 自由度高，资源与维护成本高 |
| LoRA | 线性层低秩增量矩阵 | 工程成熟、可合并，表达受秩与注入层限制 |
| 量化低秩适配（QLoRA，Quantized Low-Rank Adaptation） | 低秩增量，冻结量化底座 | 进一步省显存，有量化和反量化开销 |
| Adapter | 插入的可训练瓶颈模块 | 独立任务模块，可能增加推理层与时延 |
| Prompt Tuning | 输入侧可学习软提示向量 | 参数很少，额外占用上下文位置 |
| Prefix Tuning | 各层注意力的可学习前缀表示 | 不等同于手写提示；依赖具体模型架构 |

P-Tuning 属于软提示一类的技术路线，具体版本的注入位置及参数化不同，不必将每种变体都当作独立工程方案学习。参见 [1][3]。

### 2.2 LoRA：低秩更新，不是分解原始权重

设线性层的原权重 $W_0\in\mathbb{R}^{d_{out}\times d_{in}}$，省略偏置时，输出为

$$
y=W_0x
$$

LoRA 冻结 $W_0$，将待学习的更新量限制为两个小矩阵的乘积：

$$
\Delta W=\frac{\alpha}{r}BA,\quad A\in\mathbb{R}^{r\times d_{in}},\quad B\in\mathbb{R}^{d_{out}\times r}
$$

$$
y=W_0x+\frac{\alpha}{r}B(Ax)
$$

其中 $r$ 是低秩维度，远小于输入和输出维度，$\alpha$ 控制增量的缩放。原权重没有被近似分解，也没有丢弃原模型知识；低秩约束施加在任务适配的更新量上。标准 LoRA 常随机初始化 A、将 B 初始化为零，使训练开始时增量为零；梯度通过计算图更新 A、B，而冻结的 $W_0$ 不保存自己的参数梯度及优化器状态。

![LoRA 重参数化，左侧为冻结的预训练权重，右侧为可训练的低秩矩阵 A 和 B](/media/lora-paper-figure1-reparametrization.svg)

> **LoRA 的冻结权重与低秩更新**。论文图注强调只训练 A 和 B。输入分别经过冻结的原权重和由 A、B 组成的低秩支路，两路输出相加。
>
> 据 [Hu 等，LoRA 原论文图 1](https://arxiv.org/pdf/2106.09685#page=1)和 [§4.1](https://arxiv.org/pdf/2106.09685#page=4)整理。

以输入、输出维度均为 4,096 的线性层为例。低秩维度取 16，LoRA 的新增参数约占原权重的 0.78%。

$$
\begin{aligned}N_{\mathrm{full}}&=4096\times4096=16{,}777{,}216\\N_{\mathrm{LoRA}}&=16\times(4096+4096)=131{,}072\end{aligned}
$$

这个比例是单层参数量示例，不是整模型显存降幅；冻结底座仍需要前向计算，反向也要传播到前面的可训练模块，激活、长序列、临时张量仍消耗显存。

### 2.3 LoRA 的关键参数

| 参数 | 机制与选型 |
|---|---|
| `r` | 低秩更新的容量；增大通常增加训练参数和计算量。可从 8、16 等小规模候选开始，用验证集判断是否需要更大 rank。 |
| `lora_alpha` | 控制标准 LoRA 的增量缩放。调整低秩维度时要同时考虑缩放。秩稳定低秩适配（rsLoRA，Rank-Stabilized LoRA）使用不同的缩放方式，见[超参数问答](#/doc/q-jev-lora-hyperparameters)。 |
| `target_modules` | 决定哪些线性层接受更新，例如注意力投影或多层感知机（MLP，Multilayer Perceptron）的投影。先查看模型的真实模块名称；混合架构不能直接照搬另一模型配置。 |
| `lora_dropout` | 在训练支路使用 dropout，适度正则化；不是越大越好。 |
| `modules_to_save` | 需要另外训练并随适配器保存的模块，例如新任务输出头；对于 Kev 应遵循其 checkpoint 实现，而非强套通用 PEFT 配置。 |

参数没有跨模型通用最优值。尤其是决策模型，先确认 Pointer Head、特殊 token、输出维度以及模型实际冻结策略；仅训练 Backbone 的 LoRA 而漏存新 head 可能导致加载后决策失效。[3]

### 2.4 QLoRA：量化冻结底座而非训练 4-bit 权重

QLoRA 将冻结的基础权重以低精度存储，前向计算时按实现反量化到计算精度（如脑浮点半精度 BF16，BFloat16），梯度沿计算图传播到浮点 LoRA 参数。原论文还提出 4 位 NormalFloat（NF4，4-bit NormalFloat）、双重量化（Double Quantization）和分页优化器（Paged Optimizers）。NF4 为近似正态分布的权重设计 4-bit 码本；双重量化压缩量化常数；分页优化器处理训练中显存峰值。[2]

![全量微调、LoRA、QLoRA 原论文对照图](/media/jev-decision-model/qlora-paper.png)

> **全参数微调、LoRA 与 QLoRA 的显存开销**。论文图注指出，QLoRA 把冻结的 Transformer 基座量化为 4 bit，并用分页优化器应对显存峰值。蓝色箭头表示参数更新，绿色表示梯度流，粉色表示分页。
>
> 据 [Dettmers 等，QLoRA 原论文图 1](https://arxiv.org/html/2305.14314v1#S1.F1)图注与图例整理。原图许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

现代 PEFT/Transformers 常通过 bitsandbytes 配置 4-bit NF4、计算 dtype、双重量化，再执行 `prepare_model_for_kbit_training` 和 adapter 注入；具体支持取决于版本、硬件、模型类型。若普通 LoRA 已适配显存预算，QLoRA 不是必选项；需要比较任务质量、训练时间、显存峰值及部署量化兼容性。原论文的模型规模和 GPU 实验不是所有训练任务的资源保证。[2][4]

## 3. 微调数据集建设

### 3.1 从任务定义反推数据格式

先确定输入中有哪些预测时真实可用的证据、输出允许哪些结果、正确答案如何确定。不同任务不能机械共用问答模板。生成式 SFT 使用 prompt/response 或 messages 格式；分类可使用 text/label；Kev 则将 State、Question、Options、Label 转换为其训练器支持的决策结构，目标是候选标签而非生成自然语言答案。

数据来源可分为业务历史事件与人工标注、公开许可数据、模型辅助合成和错误案例回流。实际业务数据价值通常最高，但要控制隐私、访问权限、脱敏和标签时间；公开数据不一定符合领域任务；合成数据用于补覆盖，不能默认当作真实独立测试数据。对于工单，最终解决方案可作为专家标注证据，但不能直接作为预测时输入。

### 3.2 清洗、标注和难例设计

文本清洗应保持任务语义：去掉无用 HTML、脱敏身份标识、统一字段单位与时区、处理重复和无效记录。命令、设备编号、大小写、负号、日志换行可能具有关键意义，不应一律清除。保留原始事件 ID、采集时间、标签依据和样本来源，便于追踪。

先定义候选策略边界与标注规范，再由领域人员标注并处理分歧。对于不能确定结论的样本，明确其缺失证据/多解属性，不能强制随机选择一个标签。对易混淆策略、少数高风险类别、历史误判和候选顺序变化构造难例；负例要具有业务合理性。类别平衡可通过采样或加权损失调整训练分布，但验证和测试需保留真实分布或另设压力集，不能用人为平衡后的准确率代表线上效果。

### 3.3 集合划分：不仅是随机切分

对于同一故障事件衍生多个 State/Question 的情况，应在原始事件或适当的时间/设备分组层级切分，避免近重复问题跨集合。增强和合成优先在切分后的训练集上进行；验证集用于模型和超参选择；校准集用于拟合温度与选择拒判策略；独立测试集只在模型及策略冻结后使用。不能反复看测试集再调整参数。

在本项目已确定的 1000 Questions 方案中，700/100/100/100 分别对应训练、验证、校准与测试。此处是方案口径，不代表具体训练轮次或验收已经完成。具体决策概率和风险指标见[《Jev 与领域决策模型》](#/doc/k-jev-decision-model)。

### 3.4 如何判断数据值得训练

可从六个方面判断数据是否值得训练，包括真实高价值问题、明确可学习模式、标签一致、覆盖失败案例、与现有能力存在增量空间、能够通过评测验证。实施时先建立未微调模型基线，按失败类型分析，再用小规模高质量数据做试训；验证改善是否来自真实泛化而非重复样本或更换 Prompt。若多数问题是知识缺失或规则不明确，应先修复检索/规则/标注，而不是追加训练量。

## 4. 微调训练与工程实践

### 4.1 从基线到可部署模型

一个可复现的流程是：定义任务与验收指标 → 固定数据版本和切分 → 运行基线 → 加载指定模型/Tokenizer/决策头 → 注入适配器并确认可训练参数 → 训练和验证 → 选择 checkpoint → 校准与冻结策略 → 独立测试 → 保存部署制品并做加载回归。领域微调不是只运行一次 `trainer.train()`。

对于生成式任务，使用正确的 Chat Template，将目标回答对应 token 的标签保留用于训练（是否仅对 assistant 部分计算 loss 依具体模板和任务决定），padding 等不参与 loss 的位置设置为 ignore index。语言模型通常使用下一个 Token 的交叉熵；而 Kev 的监督目标通常是当前候选集合上的交叉熵。分类正确性和生成文本相似度是不同评测对象。

下列配置是 **普通生成式模型 LoRA 教学示例**，不是接收机项目实测参数或 Kev 可直接运行的命令：

```python
from peft import LoraConfig, get_peft_model
config = LoraConfig(
    r=16, lora_alpha=32, lora_dropout=0.05,
    target_modules="all-linear", task_type="CAUSAL_LM"
)
model = get_peft_model(base_model, config)
model.print_trainable_parameters()
```

加载模型与 tokenizer、构建数据集、配置 SFTTrainer/自定义训练器并验证损失 mask 后再训练。具体接口以实际锁定的 PEFT 与 Transformer 强化学习工具库（TRL，Transformer Reinforcement Learning）版本为准。决策模型应使用 Kev 自己的训练入口、数据适配与 head 保存逻辑，不能以 `CAUSAL_LM` 示例替代其监督分类训练。[3–5]

### 4.2 训练超参数与显存

| 参数 | 工程含义与检查方法 |
|---|---|
| Learning rate | 控制优化步长；过大可能震荡/破坏适配，过小收敛慢。以如 5e-5、1e-4 等少量候选试训，不视为通用推荐。 |
| Batch size | 每步或每卡处理的样本数；变长样本还要观察总 token 与 padding。 |
| Gradient accumulation | 累积多次 micro-batch 梯度后更新一次；有效全局批量的计算见下式。按有效样本数或词元数做正确的归一化。 |
| Epoch / max steps | 全量遍历次数或更新次数；结合验证曲线和 early stopping，不能规定每次都训练 3–5 轮。 |
| Sequence length | 影响训练激活开销及实际证据可见性；检查截断是否丢掉关键 State 或候选。 |
| Warmup / scheduler | 避免早期更新过猛并控制后续学习率变化，按总训练步数设置。 |

当每卡每个微批次样本数固定时，有效全局批量可写为

$$
B_{\mathrm{global}}=B_{\mathrm{micro}}\times N_{\mathrm{accum}}\times N_{\mathrm{data}}
$$

其中 $B_{\mathrm{micro}}$ 是每卡微批次的样本数，$N_{\mathrm{accum}}$ 是梯度累积步数，$N_{\mathrm{data}}$ 是参与数据并行的设备数。

混合精度、梯度检查点、动态 padding、减少 micro-batch 等可以降低显存峰值；梯度检查点以重算换内存。LoRA 主要节省参数梯度及优化器状态，不必然使总训练显存按可训练参数比例下降。训练显存也不同于服务推理时的键值缓存（KV Cache）显存。

### 4.3 监控、评估和模型交付

同时监控 train loss、validation loss、验证任务指标与典型 bad case。如果训练 loss 下降而验证 loss 上升、验证准确率/F1 恶化，可能过拟合；如果验证准确率不变而 负对数似然（NLL）变差，模型可能只变得更加自信。优先选验证表现好的 checkpoint，而非最后一轮；检查标签错误、样本分布和数据泄漏，再考虑更小 rank、正则化或早停。

分类评测可用 Accuracy、Macro-F1、混淆矩阵与高风险类别召回；信息抽取使用字段级 exact match/F1 及 JSON 合法率；开放生成需要任务相关 Rubric 与人工/模型辅助评审，而不能仅用 BLEU/ROUGE 代表质量。Kev 类任务还应报告 NLL、期望校准误差（ECE）、Brier 分数、风险–覆盖率曲线、缺失证据和推理延迟。保持同一测试集合、候选、证据与运行条件，报告基线、微调模型及失败切片。

LoRA 可以单独保存 adapter 并绑定基础模型版本，方便多个任务共享底座；在兼容的浮点线性层上，可以先合并 LoRA 增量，再部署合并权重，避免额外支路计算。

$$
W_{\mathrm{merged}}=W_0+\frac{\alpha}{r}BA
$$

量化模型合并可能需要先反量化再重新量化，不能假定所有 backend 都支持无损合并。保存 tokenizer、特殊 token、决策头、模型配置、校准温度、拒判阈值与版本清单；加载后用固定样本验证 logits/概率、排序及阈值结果。对于个人项目，不补造实际 rank、epoch、学习率或 GPU 训练时长。

## 5. 大模型后训练技术

### 5.1 SFT、RLHF、RLAIF、DPO 与 RLVR

| 技术 | 数据/奖励 | 如何优化 |
|---|---|---|
| SFT | 参考答案或任务标签 | 监督学习，拟合目标 |
| RLHF | 人类偏好（可训练奖励模型） | 经典 InstructGPT 用近端策略优化（PPO，Proximal Policy Optimization）更新策略，并限制相对参考策略漂移 |
| 基于 AI 反馈的强化学习（RLAIF，Reinforcement Learning from AI Feedback） | AI 反馈或 AI 生成偏好 | 反馈来源不同；可训练奖励模型并进行 RL，也可用 AI 偏好数据做其他偏好优化 |
| DPO | 同一 prompt 的 chosen/rejected | 直接优化相对于参考策略的偏好，不必显式训练奖励模型或进行在线 PPO rollout |
| 基于可验证奖励的强化学习（RLVR，Reinforcement Learning with Verifiable Rewards） | 可验证任务结果（如数学答案、代码测试） | 使用可自动计算的奖励信号进行强化学习 |

PPO 和 GRPO 是策略优化算法；RLHF、RLAIF、RLVR 描述反馈或奖励来源，DPO 是直接偏好优化目标，分类维度不完全相同。PPO 通常引入价值模型/critic 估计优势；GRPO 对同一问题采样一组输出，以组内相对奖励形成优势估计，减少单独 critic 的需要，但仍需 rollout、奖励计算和策略约束。无可靠奖励时，不应为了使用 RL 而使用 RL。[6–8]

![InstructGPT 三阶段训练原图](/media/jev-decision-model/instructgpt-paper.png)

> **InstructGPT 的三阶段训练**。作者先用人工示范进行监督微调，再用标注员对候选回答 A–D 的排序训练奖励模型，最后用奖励模型的评分指导近端策略优化。蓝色箭头标出用于训练模型的信号。
>
> 据 [Ouyang 等，InstructGPT 原论文图 2](https://arxiv.org/html/2203.02155v1#S1.F2)图注整理。

面向校准决策的强化学习（RLCD，Reinforcement Learning for Calibrated Decisions）是 Jev 对该训练目标的公开命名，不能从名称推断其采用 PPO、GRPO 或 DPO，也不能将 Kev 的监督训练直接称为 RLCD。

### 5.2 DeepSeek-R1：从可验证奖励到多阶段数据迭代

DeepSeek-R1-Zero 从 DeepSeek-V3 Base 出发直接开展强化学习（RL，Reinforcement Learning），采用正确性和格式等可验证奖励，展示推理策略可通过探索改善；但可读性、语言混杂和非推理任务仍有不足。正式 DeepSeek-R1 采用多阶段流程，而不是单纯将 R1-Zero 继续训练到完成。2025 年 Nature 正式论文 Fig. 2 给出了更清晰的模型、数据和训练阶段关系。[9]

![DeepSeek-R1 多阶段训练原图](/media/jev-decision-model/deepseek-r1-paper.png)

> **DeepSeek-R1 的多阶段训练**。论文图注说明，Dev1、Dev2、Dev3 是中间检查点。左侧的 R1-Zero 提供用于冷启动的数据来源之一。顺着 Dev2 的采样箭头往右看，筛选后的推理样本与非推理数据一起用于对 V3 Base 做监督微调，得到 Dev3。
>
> 据 [Guo 等，Nature 论文图 2 及相邻正文](https://pmc.ncbi.nlm.nih.gov/articles/PMC12443585/#Fig2)整理。[原图与授权记录](https://commons.wikimedia.org/wiki/File:The_multistage_pipeline_of_DeepSeek-R1.png) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

1. 冷启动：构建数千条可读的长推理数据，对 V3 Base 做 SFT，获得 Dev1。
2. 推理 RL：在 Dev1 上优化可验证推理与语言一致性，获得 Dev2。
3. 拒绝采样与 SFT：用 Dev2 采样多个候选，验证答案并过滤不可读或不合格轨迹；约 60 万推理样本与约 20 万非推理样本共同用于对 V3 Base 进行 SFT，得到 Dev3。DeepSeek-V3 在部分判断及非推理数据建设中参与，并不是所有推理样本都由 V3 生成。
4. 全场景 RL：在 Dev3 上使用可验证奖励及偏好奖励，进一步改善推理、有用性及安全性，得到 R1。

论文展示了一个重要工程思想：先定义可验证的目标，通过模型生成和筛选高质量数据，再用训练改善模型，形成迭代闭环。对于领域决策项目，可以借鉴候选生成、专家纠错、难例筛选和独立验证，但不意味着小规模决策模型也需要复刻 R1 的大规模强化学习流程。拒绝采样是训练数据生成与过滤方式；决策模型的拒判是运行时选择不接受低置信输出，两者不要混淆。

## 参考资料

1. Hu et al., [LoRA (2021)](https://arxiv.org/abs/2106.09685)，§4 及 Figure 1。
2. Dettmers et al., [QLoRA (2023)](https://arxiv.org/abs/2305.14314)，§3 及 Figure 1。
3. Hugging Face，[PEFT LoRA 文档](https://huggingface.co/docs/peft/en/package_reference/lora)，标准缩放、rsLoRA、模块、合并。
4. Hugging Face，[PEFT Quantization](https://huggingface.co/docs/peft/en/developer_guides/quantization)。
5. Hugging Face，[TRL PEFT integration](https://huggingface.co/docs/trl/peft_integration)，SFT/DPO/GRPO 等训练器与 PEFT 组合。
6. Ouyang et al., [InstructGPT (2022)](https://arxiv.org/abs/2203.02155)；[OpenAI 官方文章](https://openai.com/index/instruction-following/)。
7. Bai et al., [Constitutional AI (2022)](https://arxiv.org/abs/2212.08073)。
8. Rafailov et al., [DPO (2023)](https://arxiv.org/abs/2305.18290)；Shao et al., [DeepSeekMath / GRPO (2024)](https://arxiv.org/abs/2402.03300)。
9. DeepSeek-AI, [DeepSeek-R1 正式论文（Nature 2025）](https://doi.org/10.1038/s41586-025-09422-z)，[扩展论文](https://arxiv.org/html/2501.12948v2)，§3、附录 B.3。
