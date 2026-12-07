{"id":"q-llm-sft-preference-learning","title":"监督微调（SFT）、基于人类反馈的强化学习（RLHF）和直接偏好优化（DPO）有什么区别？","type":"question","category":"训练与微调","date":"2026-12-02","summary":"比较示范拟合、偏好对比与在线奖励的条件和风险。","tags":[],"related":["k-jev-model-finetuning"],"stage":"技术对比","status":"needs-research","source":"本地技术与面试问答原稿 Q092、Q093；K146、K157、K169、K175","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-07T06:18:21.542Z","followups":["q-interview-310-2"]}

## 参考回答

监督微调（SFT，Supervised Fine-Tuning）让模型根据示范学习预期的行为和输出格式。经典的基于人类反馈的强化学习（RLHF）用人类对候选回答的排序训练奖励模型，再用近端策略优化（PPO）根据在线生成的回答及其奖励更新策略。直接偏好优化（DPO）则用同一输入下的离线偏好对更新模型，让它相对于参考模型更倾向于人类选中的回答。先看问题是不是明确示范不足，还是好坏答案边界需要对比；若奖励与生产目标偏离，模型可能提高奖励但降低实际质量。用独立样本比较业务正确、风险切片和回归。

延伸阅读：[大模型微调技术](#/doc/k-jev-model-finetuning)。
