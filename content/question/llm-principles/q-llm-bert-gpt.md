{"id":"q-llm-bert-gpt","title":"BERT、GPT 和原始 Transformer 的架构区别是什么？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-bert-gpt.md","summary":"掌握三种注意力可见性及训练目标，不机械按任务划分。","tags":["大语言模型"],"stage":"技术对比","status":"initial"}

## 考察点

掌握三种注意力可见性及训练目标，不机械按任务划分。

## 参考回答

BERT 是 encoder-only，通常能同时利用左右上下文，通过掩码语言建模学习表示；GPT 类模型是 decoder-only，使用因果自注意力，根据前缀预测下一 token。原始 Transformer 则同时有 encoder 和 decoder，decoder 除了因果自注意力还需要 cross-attention 读取编码结果。关键区别是信息可见范围与训练目标，不只是 BERT 理解、GPT 生成。

## 深入实现

Encoder 的双向可见矩阵与 Decoder 的下三角可见矩阵不同。cross-attention 的 Query 来自目标侧，Key/Value 来自源序列。Decoder-only 的输入和生成前缀都在同一个因果序列内，一般不需要原始 encoder 的 cross-attention。

## 追问

**Decoder-only 为什么也能做分类？**

分类可以被序列化为生成标签或通过专用分类头完成，架构并不限制模型只能做一种任务。分类场景应对比专用 encoder 与生成模型的准确率、时延、成本和输出约束。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 2.1 节）。
