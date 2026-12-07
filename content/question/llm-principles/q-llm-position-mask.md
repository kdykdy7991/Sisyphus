{"id":"q-llm-position-mask","title":"Transformer 如何表达 Token 的顺序？RoPE 和因果掩码有什么区别？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-position-mask.md","summary":"区分位置编码与注意力可见性。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

区分位置编码与注意力可见性。

## 参考回答

注意力的点积本身并不天然知道序列顺序，因此需要引入位置相关的信息。原始 Transformer 把正弦位置编码加到输入 embedding 上，很多现代模型采用 RoPE，在注意力内部对 Q、K 做与位置相关的旋转，让点积依赖相对位置差。因果掩码解决的是另一件事：禁止当前位置看到未来 token，避免训练时信息泄漏。

## 深入实现

RoPE 中 (R(mθ)q)ᵀ(R(nθ)k) = qᵀR((n−m)θ)k；实际有多组频率。因果 mask 的未来分数在 softmax 前被屏蔽。padding mask 则针对填充位置，不等同于 causal mask。

## 追问

**用了 RoPE 就能支持任意长度上下文吗？**

不能。位置扩展方案、训练长度分布、实际长上下文检索/推理效果及推理内存都决定有效长度，必须用真实任务验证。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 1.3、3.2 节）。
