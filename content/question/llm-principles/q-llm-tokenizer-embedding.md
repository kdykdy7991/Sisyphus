{"id":"q-llm-tokenizer-embedding","title":"Tokenizer 和 Embedding 有什么区别？它们对 Agent 的上下文管理有什么影响？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-tokenizer-embedding.md","summary":"区分离散编码与连续表示，理解实际上下文预算。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

区分离散编码与连续表示，理解实际上下文预算。

## 参考回答

我会把它们分成两个阶段。Tokenizer 负责将文本按照模型的词表和分词规则转换为 token ID，Embedding 则通过模型的可学习矩阵把 ID 映射成连续向量。前者决定序列如何编码，后者给 Transformer 提供数值输入。对 Agent 来说，最直接的影响就是上下文预算要根据最终模型 tokenizer 计算，不能只统计字符，也要把角色标记、工具定义和工具结果算进去。

## 深入实现

BPE 训练阶段学习相邻子词合并规则，推理阶段复用固定规则。设词表 V、隐藏维度 d，embedding 矩阵是 V×d，ID 只是索引。同一 token 的初始向量可以相同，但经过多层注意力后会形成依赖上下文的表示。不同模型的词表和模板不能任意混用。

## 追问

**能否用生成模型的 embedding 直接做 RAG？**

可以构建实验基线，但单个输入 token embedding 并非经过检索目标训练的文本向量。检索通常需要合适的池化、对比学习或专用 embedding 模型，并按业务召回与排序指标验证。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 1.2–1.3 节）。
