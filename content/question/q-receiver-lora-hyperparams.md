{"id":"q-receiver-lora-hyperparams","title":"第 9 题：LoRA 的 R、Alpha 分别是多少？有什么作用？","type":"question","category":"领域决策模型","date":"2026-12-22","updatedAt":"2026-12-22T14:41:44.000Z","summary":"回答接收机项目 LoRA 的 r=16、alpha=32、缩放系数 2，解释 Rank 与 Alpha 的作用及与冻结主干、Pointer Head 联合训练的关系。","tags":["地面站接收机","领域决策模型","LoRA","Rank","Alpha","微调"],"related":["q-jev-lora-hyperparameters","q-receiver-why-kev","q-kev-pointer-head","q-pred-jev-model","archive-receiver-decision"],"stage":"工程实践","status":"initial","source":"用户提供的面试问答口述稿（2026-12-22）","factStatus":"数值与作用说明来自用户口述，与接收机项目档案 v3 训练配置一致。"}

## 考察意图

这道题考察你是否记得项目实际使用的 LoRA 配置，能否说清 Rank 与 Alpha 各自控制什么、缩放比例怎么算，以及它与冻结主干、Pointer Head 联合训练的关系。

## 参考回答

我们项目中 LoRA 的 Rank（秩）设置为 16，Alpha（缩放系数）设置为 32。

Rank 决定低秩矩阵的维度，也就是 LoRA 引入多少可训练参数。Rank 越大，模型的适配能力通常越强，但训练参数量和显存开销也会增加。

Alpha 是 LoRA 的缩放系数，用于控制低秩更新对原始权重的影响程度。通常缩放比例为 Alpha 除以 Rank。

我们这里 Alpha / Rank = 32 / 16 = 2。

这种配置在保持较少可训练参数的同时，为模型提供了足够的领域适配能力。

核心记忆：

- R = 16：决定低秩矩阵维度，影响可训练参数量。
- Alpha = 32：控制 LoRA 更新的缩放程度。
- Alpha / R = 2：LoRA 更新的缩放比例。

### 进一步理解

LoRA 的核心公式：

$$
W'=W+\frac{\alpha}{r}BA
$$

其中：

- $W$：原始权重。
- $A$、$B$：两个低秩可训练矩阵。
- $r$：Rank，秩。
- $\alpha$：Alpha，缩放系数。

补充一个与你项目相关的细节：你的 Backbone 原始参数冻结，通过 LoRA 适配领域任务，同时 Pointer Head 参与训练。

## 要点补充

- **v3 实际训练配置**：Qwen3.5-0.8B 主干冻结原权重；LoRA $r=16$、$\alpha=32$、dropout=0.05，缩放系数 $\alpha/r=2$，覆盖 Attention（`q_proj`、`k_proj`、`v_proj`、`o_proj`）、MLP（`gate_proj`、`up_proj`、`down_proj`）与 Gated DeltaNet（`in_proj_qkv`、`in_proj_z`、`in_proj_a`、`in_proj_b`、`out_proj`）共 12 类目标投影模块；Pointer Head（256 维投影）全程参与训练，微批量 1、累积 8 步更新，训练 8 个 epoch，OneCycleLR 峰值学习率 2e-5。见[接收机项目档案第 4 节](#/doc/archive-receiver-decision)。
- **缩放系数的语义**：标准 LoRA 的缩放为 $\alpha/r$（本项目为 2），rsLoRA 为 $\alpha/\sqrt r$；$\alpha$ 是增量缩放参数，不是学习率。通用调参与验证驱动思路见[LoRA 超参数怎么设置？](#/doc/q-jev-lora-hyperparameters)。
- **归因边界**：LoRA 与 Pointer Head 联合微调带来领域适配能力，不要把收益归到单个模块或单个超参数上；架构选择理由见[为什么选择 Kev 而不是直接微调 Qwen？](#/doc/q-receiver-why-kev)。

## 证据边界

R、Alpha 数值、作用说明与核心记忆来自用户提供的面试问答口述稿；完整训练配置与投影模块清单以[接收机项目档案](#/doc/archive-receiver-decision)为准。
