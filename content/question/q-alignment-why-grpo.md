{"id":"q-alignment-why-grpo","title":"DeepSeek R1 为什么采用组相对策略优化（GRPO）？","type":"question","category":"训练与微调","date":"2026-12-06","summary":"组内相对奖励如何替代可训练价值模型，以及采样成本与奖励边界。","tags":["GRPO","DeepSeek-R1","强化学习"],"related":["k-jev-model-finetuning","q-llm-sft-preference-learning"],"source":"大模型微调与推理优化专题包_20261206.zip · 模型微调与推理优化面试问答.md · Q4","stage":"核心原理","updatedAt":"2026-12-07T06:18:21.542Z"}

## 参考回答

组相对策略优化（GRPO）根据同一问题下多个回答的相对奖励计算优势，不需要额外训练 近端策略优化（PPO）中的价值模型（Critic），减少了强化学习训练中的模型和显存开销，适合结合可验证奖励优化推理能力。

### 实现层理解

模型针对同一 Prompt 采样一组回答，奖励函数分别打分，再根据组内奖励的相对关系构造优势信号，参与策略更新。对于数学、代码等具有可验证结果的任务，可以用规则或程序计算奖励，但奖励设计本身仍然需要防止投机行为。

### 深入追问
- GRPO 与 PPO 的主要结构差异是什么？
- 为什么同一问题需要采样多个回答？
- 可验证奖励适合哪些任务？不适合哪些任务？
- 奖励函数设计不合理会产生什么风险？

- [DeepSeek-R1 论文](https://arxiv.org/abs/2501.12948) · [DeepSeekMath 论文](https://arxiv.org/abs/2402.03300)

### 关联专题资料

- [大模型微调技术](#/doc/k-jev-model-finetuning)
