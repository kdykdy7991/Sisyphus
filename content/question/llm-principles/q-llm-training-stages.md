{"id":"q-llm-training-stages","title":"大语言模型是如何训练出来的？预训练、SFT 与对齐分别解决什么问题？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-training-stages.md","summary":"理解目标函数、数据变化与后训练非固定流水线。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

理解目标函数、数据变化与后训练非固定流水线。

## 参考回答

我会把它分成能力形成与行为优化两部分。预训练通常通过自监督下一 token 预测学习通用语言分布。SFT 利用指令、回答及任务轨迹让模型更好地遵循指令和交互格式。之后可以通过偏好优化或强化学习进一步调整行为。并不是所有模型都必须经历独立奖励模型和 PPO；DPO、GRPO 等是不同的实现路线。

## 深入实现

预训练与 SFT 往往仍使用 token-level 交叉熵，但语料与监督位置不同。SFT 可以只在 assistant token 上算 loss。偏好或 RL 的目标不只是复现示范，更关注相对偏好或奖励。Base 已可能具备一定指令能力，不能绝对说只会续写。

## 追问

**SFT 是不是全量微调？**

不是。SFT 描述监督数据与优化目标；全量微调或 LoRA 描述更新哪些参数。这两个维度可以组合。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 4.1–4.4 节）。
