{"id":"q-interview-hr09-11","title":"LoRA 的低秩参数化原理是什么？rank、alpha、目标层、参数量和权重合并如何影响训练与推理？","type":"question","category":"训练与微调","date":"2026-12-01","summary":"用低秩更新、缩放系数、目标层和合并路径解释 LoRA 的容量、成本与推理取舍。","tags":["微调","LoRA","PEFT"],"related":["lora","llm-training-decision","q-llm-sft-adapter-selection","archive-receiver-decision","q-interview-143"],"stage":"核心原理","status":"needs-research","factStatus":"原理与数字依据 LoRA 原论文与 PEFT 文档核查；项目参数引自项目档案，部分待原始日志核实","updatedAt":"2026-12-05T18:32:00.000Z"}

## 题目信息

- 问题类型：核心原理
- 出现频次：1 份面经，1 处原问
- 原问：大概说一下 LoRA 微调的一个原理？

## 考察知识点

- 低秩假设与重参数化：为什么 ΔW 可以写成 BA，以及 B 初始化为 0 的意义。
- 容量与成本：rank、alpha 缩放和目标层如何决定可训练参数量、显存与 checkpoint 大小。
- 训练与推理的差异：合并与不合并两条路径在延迟、任务切换和批处理上的取舍。
- 能力边界：LoRA 适合学什么、不适合学什么，rank 是不是越大越好。
- 事实边界：哪些结论有论文或框架文档依据，哪些只是工程经验。

## 参考回答

LoRA 的核心是：冻结预训练权重 W，把权重更新 ΔW 约束成两个小矩阵的乘积 BA，其中 r 远小于 d、k，训练时只更新 A 和 B。因为 B 初始化为 0、A 随机初始化，训练开始时 ΔW 恰好为 0，模型行为和预训练完全一致，之后逐步学出任务需要的方向。

参数量由 rank 和目标层决定。单个线性层的可训练参数是 r(d+k)：d=k=4096、r=8 时是 65,536，相对 16.7M 的原权重约 0.39%。alpha 是缩放系数，实际更新是 (α/r)·BA，作用是换 rank 时不用重新调学习率。目标层通常选注意力的 q、v，也可以覆盖 k、o 和 MLP，覆盖越多容量越大、参数越多。

推理有两条路。合并是把 (α/r)·BA 加回 W 得到 W'，之后和基座同构，没有额外延迟；不合并则每个目标层多两次小矩阵乘，有额外开销，但适配器可以热插拔、按样本切换。训练省的是优化器状态和梯度存储，基座权重和激活仍然占显存。

## 深入理解

### 为什么可以低秩

论文的假设是：预训练模型适应下游任务时，权重更新具有很低的“内在秩”，所以能用低秩分解表示。GPT-3 上的实验支持这一点：只改 Wq、Wv 时 r=1 就能达到 r=64 的水平（WikiSQL 验证准确率 73.4 对 73.5），而只改 Wq 时 r=1 明显更差（68.8），说明覆盖更多矩阵比加大 rank 更有效。r=8 与 r=64 学到的主奇异方向高度重叠。

另一个证据是放大因子：r=4 时 ΔW 在自己的子空间里把 W 的方向放大约 20 倍，r=64 时只有约 2，也就是大 rank 多出来的方向基本没被利用。所以 rank 不是越大越好。任务与预训练分布差异极大时（例如换一种语言）小 rank 才明显不够。

### 一次前向和一次训练怎么算

![LoRA 重参数化：冻结的预训练权重与可训练的低秩矩阵 A、B](/media/lora-paper-figure1-reparametrization.svg)
*图：LoRA 原论文 Figure 1，只训练 A 和 B，W 保持冻结。*

前向变成 h = W₀x + (α/r)·B·A·x，W₀ 不接收梯度。A 随机初始化（论文用高斯，PEFT 默认 Kaiming-uniform），B 全零，所以初始时 ΔW = 0，LoRA 支路是恒等变换，不会破坏预训练函数。

缩放系数 α/r 的作用是稳定不同 rank 下的更新幅度。论文指出用 Adam 时调 α 近似等价于调学习率，因此他们把 α 设成第一次试的 r 就不再单独调；rsLoRA 改用 α/√r 来稳定更大的 rank。

显存账要分清：省的是冻结参数的优化器状态（GPT-3 175B 训练显存 1.2 TB → 350 GB，约三分之二）和大部分参数的梯度计算（论文报告训练快约 25%），基座权重和激活照旧占用。参数量在 q、v 都是方阵时是 |Θ| = 2·L_LoRA·d_model·r；checkpoint 只需保存适配器，r=4、只改 q/v 时从 350 GB 降到 35 MB。

![可训练参数预算与两条推理路径](/media/lora-param-budget-merge-paths.svg)
*图：参数预算与合并/不合并两条路径自绘；显存与 checkpoint 数字来自 LoRA 原论文，示例参数为说明用计算。*

### rank、alpha、目标层分别影响什么

- **rank**：决定容量、参数量和 checkpoint 大小，是主要成本旋钮。
- **alpha**：只缩放更新幅度，不改变表达空间。改 rank 时保持 α/r 不变可以复用学习率。
- **目标层**：论文实验只改注意力并冻结 MLP；实践里覆盖更多模块（含 MLP）容量更好，QLoRA 风格直接用 `all-linear`。
- **选型顺序**：先固定数据、目标层、随机种子和评测集，用小 rank 跑基线，再按验证误差决定加 rank 还是加目标层，不要同时改多个变量。
- **正则**：`lora_dropout` 只作用在 LoRA 支路；`bias`、`modules_to_save` 决定是否额外训练别的模块。

### 合并与不合并

- **合并**：W' = W + (α/r)·BA，推理与基座同构、零额外延迟；切换任务只需减掉 BA 再加 B'A'。代价是合并后不同任务难以在同一个批次里前向，论文把它列为局限。
- **不合并**：h = Wx + (α/r)·B(Ax)，适配器可热插拔、可按样本选择。PEFT 文档指出 MoE 专家层用 `target_parameters` 时未合并会明显拖慢推理，建议 `merge_and_unload`。
- **量化基座**：把 ΔW 合并进 4-bit 权重要先反量化再量化，会重新引入量化误差；QLoRA 场景常用 LoftQ 这类初始化把量化误差压低。

### 容易答错的边界

| 常见说法 | 实际边界 |
|---|---|
| LoRA 省显存所以激活也省了 | 省的是优化器状态和梯度；基座权重与激活照占 |
| rank 越大效果越好 | 论文里 r=1 到 r=64 差异很小，大 rank 多出的方向放大因子很低 |
| alpha 越大越好 | α/r 只缩放更新幅度，效果近似于改学习率 |
| LoRA 不增加推理延迟 | 只有合并后成立；不合并时每个目标层多两次小矩阵乘 |
| 合并是无损操作 | 形状与 dtype 必须兼容；合并进量化基座会重新引入量化误差 |
| LoRA 适合灌新知识 | 更适合行为、输出格式和领域判别；事实性知识仍要靠检索 |

延伸阅读：[配套资料](#/doc/lora)、[配套资料](#/doc/llm-training-decision)、[配套资料](#/doc/q-llm-sft-adapter-selection)。

## 项目实践

项目档案记载的接收机决策项目（[Jev 项目详解](#/doc/archive-receiver-decision)）：Kev-0.8B 以 Qwen3.5-0.8B 为主干并冻结原权重，LoRA r=16、alpha=32（缩放系数 2）、dropout=0.05，目标覆盖注意力、MLP 与 Gated DeltaNet 共 12 类投影模块；Pointer Head 256 维全程参与训练。优化器 AdamW（weight decay 0.01、grad clip 1.0），OneCycleLR 峰值 2e-5，8 epoch，micro-batch 1、梯度累积 8；FP32 权重 + BF16 autocast，框架为 PyTorch、Transformers、PEFT/LoRA，未使用 DeepSpeed；训练集 700 题、188 个独立事件。

事实边界：待修复清单仍标注 LoRA 完整目标模块清单与逐阶段学习率、seed 待原始日志核实；档案没有记录推理时是否把适配器合并进基座，因此不能声称已合并，也不能给出合并前后的延迟对比。项目超参数与排障细节见 [q-interview-143](#/doc/q-interview-143)。

## 可能追问

**Q1：为什么 B 初始化为 0？**

让训练起点上 ΔW = 0，LoRA 支路是恒等变换，预训练模型的行为完全不变，训练只在这个基础上逐步偏离。如果 A、B 都随机初始化，一开始就会破坏预训练函数。

**Q2：alpha 和 rank 是什么关系？改 rank 要不要改 alpha？**

实际更新是 (α/r)·BA，α/r 只缩放幅度。论文的做法是把 α 设成第一次试的 r 就不再调，换 rank 时保持 α/r 不变，可以复用学习率；rsLoRA 用 α/√r 进一步稳定大 rank。

**Q3：rank 怎么选？**

先固定数据、目标层、种子和评测集，用小 rank 跑基线，再按验证误差决定加大 rank 还是增加目标层。论文里 r=1 到 r=64 在 GPT-3 上差异很小，说明更新的内在秩很低；覆盖更多矩阵通常比加大 rank 更有效。

**Q4：合并和不合并怎么选？**

单任务、追求延迟就合并；多任务切换、要在同一批次里混用不同适配器就不合并。量化基座上合并会重新引入量化误差，要先验证。

**Q5：LoRA 相比全参数微调省了什么，没省什么？**

省了可训练参数、优化器状态和大部分梯度计算，checkpoint 也只存适配器；没省基座权重、激活和前向计算量，前向反而多出 LoRA 支路。

## 来源

- `09_京东零售平台算法开发.md:258`，原条目 `hr09-11`。

  > 11.大概说一下LoRA微调的一个原理？

- [LoRA: Low-Rank Adaptation of Large Language Models（arXiv 2106.09685）](https://arxiv.org/abs/2106.09685)
- [Hugging Face PEFT — LoRA 文档](https://huggingface.co/docs/peft/en/package_reference/lora)
- 项目档案：[Jev 项目详解](#/doc/archive-receiver-decision)

图示来源：`lora-paper-figure1-reparametrization.svg` 取自 LoRA 原论文 Figure 1；`lora-param-budget-merge-paths.svg` 为自绘，显存与 checkpoint 数字引自原论文。

> 公开资料核查日期：2026-12-06，核查对象为 LoRA 原论文（arXiv HTML v2）与 PEFT v0.22.0 LoRA 文档。项目参数引自项目档案，未重新核验原始训练日志。
