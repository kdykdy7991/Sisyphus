{"id":"transformer-attention-basics","title":"Transformer 的 Token 表示和注意力计算","type":"knowledge","category":"模型推理与部署","date":"2026-12-02","summary":"从离散 Token 到 Q/K/V，再解释头数变化怎样影响缓存。","tags":["Transformer","Attention","GQA"],"related":["llm-inference-budget","cache"]}

## 从文本输入到位置

Tokenizer 把输入变成离散 Token ID，嵌入层查表得到连续表示。位置机制给模型提供顺序信息；即使词相同，不同上下文和位置上的隐藏状态也会改变。自回归 Decoder 用因果掩码避免看到未来 Token，逐步输出下一个 Token 的分布。Encoder 侧表示通常允许看输入的双向上下文，Encoder–Decoder 可以让 Decoder 交叉注意输入表示。

## Q、K、V 各代表一种计算角色

同一隐藏状态经不同投影得到 Q、K、V。一个位置的 Q 与允许位置的 K 比较，缩放后的分数经 softmax 形成权重，用来汇总 V。掩码确定哪些位置参与。多头提供多个投影视角，再把头输出拼接并投影。常见 GQA 让多个 Q 头共享较少的 K/V 头，MQA 可把共享扩大到一个 K/V 头。较少的 K/V 头通常减小缓存，但实际吞吐还依赖模型、批大小和内核。

## 和 RNN 比较时看训练及生成阶段

RNN 按递归状态处理序列；Transformer 可并行计算训练时已知的输入，但自回归生成仍有逐 Token 依赖。长序列的普通全注意力计算也有代价。实际选型不能从“训练可并行”直接推导任意序列都推理更快。验证时分别比较上下文长度、首 Token 时间、解码速率和准确性。

## 来源与边界

本地技术知识库 K148–K152、K158、K159。描述常见机制，不把任意模型默认等同于某种位置编码或注意力实现。
