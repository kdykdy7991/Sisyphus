{"id":"q-llm-attention","title":"Self-Attention 与 Multi-Head Attention 的计算过程是什么？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-attention.md","summary":"从输入张量讲清 QKV、mask、softmax、加权与多头输出。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

从输入张量讲清 QKV、mask、softmax、加权与多头输出。

## 参考回答

我会从单头注意力开始。每个位置的隐藏状态经过三个线性投影形成 Q、K、V，Q 与 K 的点积得到匹配分数，除以根号头维度并应用 mask，再沿 Key 维度做 softmax，最后按权重对 V 求和。多头注意力就是在多个学习到的投影空间并行完成这一过程，拼接各头结果后再通过输出投影融合。

## 深入实现

例如 T=4、单头维度=64 时，Q/K/V 是 4×64，QKᵀ 是 4×4，softmax 沿最后一维得到每个 Query 对所有允许 Key 的权重，乘 V 得到 4×64。decoder 因果 mask 在 softmax 前屏蔽未来位置。Q/K 点积并非必然为余弦相似度。

## 追问

**为什么要缩放？注意力权重能直接证明模型如何推理吗？**

缩放控制点积尺度，降低 softmax 饱和风险；权重能辅助观察信息路由，但不能单凭其解释多层网络的因果决策。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 3.1–3.3 节）。
