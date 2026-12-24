{"id":"q-ptuning-vs-lora","title":"P-tuning 和 LoRA 差在哪？","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"整理 P-tuning 与 LoRA 两种 2021 年 PEFT 方法的区别：训练对象（连续提示向量 vs 低秩矩阵）、作用方式（增加提示信息 vs 调整内部计算）、部署与权重合并能力，并从矩阵分配律与 Attention 非线性解释为何 LoRA 可合并而 P-tuning 通常不可。","tags":["P-tuning","LoRA","PEFT","Soft Prompt","权重合并","参数高效微调"],"related":["q-jev-lora-mechanism","q-jev-qlora-peft","q-llm-sft-adapter-selection","q-lora-zero-init-gradients","q-coding-lora-linear-layer","q-jev-lora-hyperparameters"],"stage":"核心原理","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；机制对比、权重合并条件与常见追问答复为通用技术口径，图 1 为参数注入方式示意（左图为输入层 P-tuning 简化示意，右图省略缩放系数）。","updatedAt":"2026-12-24T09:33:47.000Z"}

## 考察意图

这是 PEFT 的对比型高频题。面试官想看候选人能否一句话点出「训什么、改哪里」的本质差异：P-tuning 训的是输入侧的连续提示向量，LoRA 训的是线性层内的低秩权重增量；进而能否把「能否权重合并」追到数学根因——前者要经过依赖输入且含 Softmax 非线性的 Attention 交互，后者只是满足分配律的固定增量。这道题也常用来检验候选人是否真正做过部署，而非只背过概念。

## 参考回答

P-tuning 和 LoRA 都是 2021 年提出的参数高效微调（PEFT）方法，通过冻结原始模型权重，只训练少量新增参数来适配下游任务。

两者的核心区别在于训练对象和作用方式。

- P-tuning： 学习一组连续的提示向量（Soft Prompt），作为额外的输入信息引导模型完成特定任务。P-tuning v2 进一步在 Transformer 多层中引入可训练的前缀表示。
- LoRA： 在线性层中引入两个可训练的低秩矩阵，通过学习权重增量，调整模型内部的特征变换。

部署时，两者的微调产物都可以独立保存、加载和切换。但 LoRA 可以将学习到的权重增量直接合并到原始模型权重中，消除额外的低秩计算。P-tuning 学习的是提示向量，需要参与推理过程中的 Attention 计算，通常无法进行权重合并。

目前 LoRA 在大模型领域微调中的应用更加广泛，具有较成熟的训练和部署生态。

### 核心机制对比

P-tuning 增加可训练的提示信息，LoRA 增加可训练的权重增量（蓝色为原始输入与冻结部分，橙色为可训练参数）。

![P-tuning 与 LoRA 的参数注入方式对比](/media/q-ptuning-vs-lora.svg)

| 对比维度 | P-tuning | LoRA |
| --- | --- | --- |
| 训练对象 | 连续提示向量 | 低秩矩阵 A、B |
| 作用方式 | 增加提示信息 | 调整模型内部计算 |
| 原始权重 | 冻结 | 冻结 |
| 独立保存与加载 | 支持 | 支持 |
| 权重合并 | 通常不支持 | 支持 |
| 额外推理开销 | 提示向量参与 Attention | 低秩矩阵计算，合并后可消除 |
| 额外上下文占用 | 存在 | 无 |
| 工程生态 | 相对有限 | 成熟 |

### 常见追问

1. **为什么 LoRA 可以进行权重合并，而 P-tuning 不行？**

LoRA 学习的是固定的权重增量，利用矩阵乘法分配律：

$$
y=Wx+\frac{\alpha}{r}BAx
$$
$$
y=\left(W+\frac{\alpha}{r}BA\right)x=W'x
$$
因此可以在推理前提前计算合并后的权重 $W'$，后续直接使用新权重进行推理。

P-tuning 学习的是额外的提示向量。这些向量需要与用户输入进行 Attention 交互，不同输入会产生不同的注意力权重，并且涉及 Softmax 等非线性运算，因此通常无法等价转换为固定的权重增量。

## 深入理解

### 一个改「输入」，一个改「权重」

两者都冻结原始权重，但注入位置不同，带来一系列工程差异：

| 影响面 | P-tuning（输入侧） | LoRA（权重侧） |
| --- | --- | --- |
| 参数形态 | 与 Token embedding 同维的连续向量，拼接在输入前（v2 扩展到多层前缀） | 线性层旁的低秩矩阵 $A\in\mathbb R^{r\times d}$、$B\in\mathbb R^{d\times r}$ |
| 显存与延迟 | 提示向量占输入长度，挤占可用上下文、增加 Attention 长度 | 未合并时有低秩矩阵乘法；合并后零额外延迟 |
| 多任务切换 | 需为每个任务维护并拼接对应提示向量 | 每个任务一套 A、B，可热插拔或合并后独立部署 |
| 合并性 | 通常不可合并 | 可直接合并 |

P-tuning 的额外上下文占用在长上下文 Agent 场景尤其 costly：提示词本就长，再叠加 Soft Prompt 会进一步消耗 KV 容量与 Attention 开销；LoRA 合并后与原模型结构完全一致，因此更易接入 vLLM 等推理引擎。选型全景见 [如何在全参数微调、LoRA、Prompt Tuning 和其他参数高效适配方法之间选型？](#/doc/q-llm-sft-adapter-selection)。

### 权重合并成立的条件

LoRA 能合并，关键在于增量是**与输入无关的固定线性变换**：$y=Wx+\frac{\alpha}{r}BAx$ 对任意 $x$ 都等于 $(W+\frac{\alpha}{r}BA)x$，所以 $W'=W+\frac{\alpha}{r}BA$ 可以离线算出一次、反复复用。

P-tuning 的提示向量并非对 $x$ 做固定线性变换，而是作为额外的 K、V 进入 Attention：注意力权重 $a=\operatorname{softmax}(qk^T/\sqrt d)$ 随输入 $x$ 变化，且 Softmax 是非线性的，不存在一个与 $x$ 无关的 $W'$ 能对任意输入复现同样输出。因此「能否合并」并非工程实现差异，而是「是否为输入的固定线性映射」这一数学性质决定的。LoRA 机制与低秩分解见 [LoRA 是如何实现参数高效微调的？为什么可以节省显存？](#/doc/q-jev-lora-mechanism)，QLoRA 等 PEFT 方法对比见 [LoRA、QLoRA 和其他 PEFT 方法有什么区别？](#/doc/q-jev-qlora-peft)，初始化与梯度传播见 [LoRA 的 A 和 B 为什么不能同时初始化成零？](#/doc/q-lora-zero-init-gradients)。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。机制对比、权重合并推导与常见追问答复为通用技术口径；图 1 为参数注入方式示意（左图为输入层 P-tuning 简化示意，右图省略缩放系数 $\alpha/r$）。「P-tuning 通常无法权重合并」指标准加减前缀式实现，特定变体或近似方法可能不同；「LoRA 生态更成熟」为定性判断，具体选型仍需结合任务与部署约束评估。
