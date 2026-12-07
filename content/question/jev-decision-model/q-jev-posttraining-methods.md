{"id":"q-jev-posttraining-methods","title":"SFT、RLHF、RLAIF、DPO、PPO 和 GRPO 的关系是什么？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-posttraining-methods.md","summary":"训练目标与优化算法的分类。","tags":["Jev专题","领域决策模型"],"related":["k-jev-model-finetuning","k-jev-decision-model"],"stage":"技术对比","status":"initial"}

## 考察点

训练目标与优化算法的分类。

## 参考回答

监督微调（SFT，Supervised Fine-Tuning）用参考答案或标签监督训练。基于人类反馈的强化学习（RLHF）和基于 AI 反馈的强化学习（RLAIF）主要区别在反馈来源。经典 RLHF 可以先训练奖励模型，再用近端策略优化（PPO，Proximal Policy Optimization）更新策略。直接偏好优化（DPO，Direct Preference Optimization）直接用偏好对训练，省去显式奖励模型和在线 PPO。组相对策略优化（GRPO，Group Relative Policy Optimization）用同一问题的一组结果计算相对优势，减少对独立价值模型（critic）的依赖。

## 深入追问

**追问：RLVR 与 GRPO 是一回事吗？** 不是，RLVR 指基于可验证奖励的强化学习，GRPO 是更新策略的方法。

**追问：低秩适配（LoRA）和 SFT 是互斥的吗？** 不是，一个规定更新方式，一个规定训练目标。

**追问：Kev 用了面向校准决策的强化学习（RLCD）吗？** 不能这样说，开源监督实现与 Jev 私有训练目标不同。

## 关联资料

[大模型微调技术](#/doc/k-jev-model-finetuning)
