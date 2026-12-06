{"id":"q-pred-jev-model","title":"【简历预测·重点深挖】你简历写「LoRA + Pointer Head 联合微调、State–Question–Options 范式」，为什么不用生成式微调？", "type":"question","category":"求职与项目经历","date":"2026-12-06","updatedAt":"2026-12-06T12:00:00.000Z","summary":"从简历第二个项目反推的深挖题：讲清判别式决策、Pointer Head 打分、LoRA 联合训练与为何不用生成式。","tags":["简历预测","重点深挖","Jev","Pointer Head","LoRA","判别式决策"],"related":["archive-receiver-decision","q-receiver-baselines","q-interview-139","q-interview-143","q-pred-role-boundary"],"stage":"实现机制","status":"initial","source":"用户真实简历项目二「PPP-RTK 站网运维决策模型（Jev-like）」；前辈经验 3.3.4.1.3（重点项目深挖）；事实口径核对 archive-receiver-decision","factStatus":"架构与数值来自项目档案；数据集与准确率已与 v3 业务实验对齐，性能与校准涉及不同历史记录"}

## 简历线索

> 基于 Kev-0.8B 冻结骨干，采用 LoRA 与 Pointer Head 联合微调；以 State–Question–Options 范式完成运维场景适配。策略推荐准确率 84% → 93%（高于 Qwen3.8-27B 的 83%）。

这是你简历第二个项目的核心技术，面试官会顺着「Jev-like 到底是什么」连续深挖。

## 面试官视角与考察意图

- 你是否理解判别式决策和生成式的区别，还是只会报模型名；
- Pointer Head 相比普通分类头到底特殊在哪；
- 0.8B 小模型凭什么超过 27B 通用模型。

## 参考回答

选判别式架构，是因为运维处置是个目标明确、候选可限定的任务——给定设备当前状态，从一组候选策略里选一个。这种场景不需要逐 token 生成一段答案，让模型对候选直接打分更准、更快、更省资源。Jev 是借鉴的判别式决策思路，Kev 是具体实现，Kev-0.8B 基于 Qwen3.5-0.8B 主干加了一个 Pointer Head。

范式是 State–Question–Options：把设备状态、要问的问题和候选策略一起编码。普通分类头把输入映射到固定类别空间，而 Pointer Head 的输出指向**当前输入里的候选位置**——候选文本参与编码，模型是对着这批具体候选比较打分。主干前向一次，在决策位置和各候选位置取隐向量，投影后算出每个候选的分数。

训练时冻结主干，用 LoRA 加 Pointer Head 联合微调。LoRA 更新低秩参数，不碰全部主干权重，省显存和优化器状态;Pointer Head 全程参与训练，不是冻结的。这样 0.8B 模型在限定任务上能超过通用大模型——Qwen3.8-27B 是 83%，我们领域微调后是 93%，原版 Kev 是 84%。优势来自小主干加专用决策路径，不是 Pointer Head 单独贡献。

代价也要说清：它只能在给定的候选里选，候选覆盖不够时，模型不会自己创造一个更优方案。

## 深入展开：几个关键点

| 问题 | 要点 |
| --- | --- |
| 为什么不用生成式 | 候选可限定，打分比生成更准更快；见 [q-receiver-baselines](#/doc/q-receiver-baselines) |
| Pointer Head vs 分类头 | 指向输入中的候选位置，候选参与编码；原理见 [项目档案](#/doc/archive-receiver-decision) |
| LoRA 配置 | 档案记录 r=16、α=32、缩放系数 2；微批量 1、累积 8 步更新 |
| 为什么小模型赢大模型 | 领域数据 + 专用决策路径，不是参数量对比 |

对比实验的严谨口径：三个模型用**同一套独立测试题、同一批可见证据、四候选和专家标签**，Qwen3.8-27B 通过本地 vLLM 的首 token logprobs 打分，Kev 用 Pointer Head 直接打分。这一口径见 [q-interview-143](#/doc/q-interview-143) 与档案第 5 节。

## 最可能被追问的三句话

1. 「Pointer Head 怎么算分？」→ 决策位置与候选位置隐向量投影后比较，见档案第 3.3 节；
2. 「LoRA 秩和 alpha 多少？」→ 档案记录 r=16、α=32；
3. 「候选不全怎么办？」→ 不会自动创造方案，需保证候选覆盖。

## 事实边界

数据集与准确率已与 v3 业务实验对齐；性能（延迟、显存）与 ECE、保留比例涉及不同历史记录，不合并为一次实验。简历写「Qwen3.5-0.8B、Kev」，回答时按档案区分 Jev（思路）与 Kev（模型）的关系，不要混称。
