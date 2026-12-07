{"id":"q-jev-rlcd","title":"RLCD 与 RLHF 有什么区别？Kev 是否使用了 RLCD？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-rlcd.md","summary":"训练目标、证据边界。","tags":["Jev专题","领域决策模型"],"related":["k-jev-decision-model"],"stage":"技术对比","status":"initial"}

## 考察点

训练目标、证据边界。

## 参考回答

基于人类反馈的强化学习（RLHF，Reinforcement Learning from Human Feedback）通常利用人类偏好等反馈，让模型输出更符合人的要求。TypeSafe 提出的面向校准决策的强化学习（RLCD，Reinforcement Learning for Calibrated Decisions）关注概率决策，不只关注是否选对，还强调概率是否能够反映实际正确频率和不确定性，以便程序制定策略。二者侧重点不同，并不是说 RLCD 一定不使用人的标签或反馈。

Jev 的完整 RLCD 奖励函数和训练流程未公开。Kev 的公开实现主要采用监督交叉熵训练指针头（Pointer Head）和主干网络（Backbone）中设为可训练的参数，再做后处理温度校准。所以我不会说 Kev 已经复现了 Jev 的 RLCD。

## 深入追问

**追问：RLCD 是否就是 Brier Score 奖励？**

没有足够公开证据确认。Brier 分数和负对数似然（NLL） 都是常用概率评分，但不能从它们的适用性反推商业模型实际奖励函数。

## 关联知识

[《Jev 与领域决策模型》](#/doc/k-jev-decision-model)，第 2.4 节。
