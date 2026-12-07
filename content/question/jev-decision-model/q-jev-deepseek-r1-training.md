{"id":"q-jev-deepseek-r1-training","title":"DeepSeek-R1 的训练流程是什么？对领域数据建设有什么启发？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-deepseek-r1-training.md","summary":"经典案例、数据迭代、可验证奖励。","tags":["Jev专题","微调"],"related":["k-jev-model-finetuning"],"stage":"实现机制","status":"initial"}

## 考察点

经典案例、数据迭代、可验证奖励。

## 参考回答

R1-Zero 从 V3 Base 直接通过强化学习探索推理，但存在可读性和通用能力问题。正式 R1 先用冷启动数据做监督微调（SFT，Supervised Fine-Tuning），再做推理强化学习，然后从模型采样并筛选约 60 万推理样本，加入约 20 万非推理数据，再对 V3 Base 做 SFT，最后进行多场景强化学习（RL，Reinforcement Learning）。对我来说最有价值的是数据和模型的闭环迭代，而不是直接复刻大规模 RL。

## 深入追问

**追问：拒绝采样怎么做？** 多次生成候选，按正确性和质量过滤后作为训练数据。

**追问：与决策模型拒判有何区别？** 前者发生在数据建设，后者发生在推理决策。

**追问：为什么加入非推理数据？** 保持写作、问答等通用能力，避免只优化可验证推理任务。

## 关联资料

[大模型微调技术](#/doc/k-jev-model-finetuning)
