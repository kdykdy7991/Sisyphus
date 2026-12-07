{"id":"q-llm-transformer-rnn","title":"介绍一下 Transformer 架构，为什么它比 RNN 更适合大模型训练？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-transformer-rnn.md","summary":"理解模块职责、序列并行与长程依赖的边界。","tags":["大语言模型"],"stage":"技术对比","status":"initial"}

## 考察点

理解模块职责、序列并行与长程依赖的边界。

## 参考回答

Transformer 最核心的是注意力机制。它通过 Q、K、V 计算不同 token 之间的关联，再通过前馈网络对每个位置的表示进行变换，残差和归一化帮助训练稳定。相比 RNN，完整输入已知时，Transformer 可以在同一层并行计算各位置，且可见位置之间能够直接建立联系。不过标准注意力对序列长度有平方级成本，而且自回归生成依然要逐步进行。

## 深入实现

原 Transformer 是 encoder-decoder；现代 decoder-only 通常移除 encoder 和对应 cross-attention。RNN 依赖 h_(t−1)，Transformer 的 token 间依赖由 attention 建模。典型 Pre-Norm block 是 x + Attention(Norm(x))，再残差叠加 FFN；原始模型采用 Post-Norm。

## 追问

**训练能并行，为什么推理不能一次生成整段？**

训练时目标序列已知，利用 causal mask 并行计算多个位置的损失。生成时未来 token 未知，下一步输入依赖上一步实际选中的 token；推测解码等能加速验证，但不改变自回归分布的基本依赖。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 2.1–2.3 节）。
