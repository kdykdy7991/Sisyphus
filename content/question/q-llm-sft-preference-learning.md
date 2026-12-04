{"id":"q-llm-sft-preference-learning","title":"SFT、RLHF（含 PPO）与 DPO 分别优化什么？训练数据、目标函数与适用条件有何差异？","type":"question","category":"训练与微调","date":"2026-12-02","summary":"比较示范拟合、偏好对比与在线奖励的条件和风险。","tags":[],"related":["llm-training-decision"],"stage":"技术对比","status":"needs-research","source":"本地技术与面试问答原稿 Q092、Q093；K146、K157、K169、K175","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:32:55.000Z","followups":["q-interview-310-2","q-interview-310-3"]}

## 参考回答

SFT 用示范学习期望输出形式和行为。偏好训练用回答间的优劣信号，部分方法直接使用离线偏好对，在线方法需要生成候选、可用奖励与更多算力。先看问题是不是明确示范不足，还是好坏答案边界需要对比；若奖励与生产目标偏离，模型可能提高奖励但降低实际质量。用独立样本比较业务正确、风险切片和回归。

延伸阅读：[配套资料](#/doc/llm-training-decision)。
