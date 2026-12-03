{"id":"q-interview-083","title":"BERT 与 GPT 在架构、训练目标和推理方式上有什么区别？","type":"question","category":"模型推理与部署","date":"2026-12-01","summary":"第十一批面经整理：BERT 与 GPT 在架构、训练目标和推理方式上有什么区别？","tags":["模型推理与部署"],"related":[],"stage":"个人项目","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第十一批面经审核稿"}

## 参考回答
经典 BERT 使用 Transformer Encoder，双向 self-attention 允许一个位置结合左右两侧上下文，原始预训练主要包含 MLM（Masked Language Modeling）和 NSP（Next Sentence Prediction）。GPT 类模型通常使用 decoder-only causal self-attention，每个位置只能看到自己和此前 token，以预测下一个 token 为主要训练目标。训练时可以利用已知真实前缀并行计算各位置的损失；生成时未来 token 尚未知，因此通常逐 token 自回归推理。

BERT 类模型适合分类、序列标注、抽取、Embedding 或 Cross-Encoder 重排（需要对应训练），GPT 类模型适合生成、工具调用和复杂开放式任务。但两者能力并非互斥；decoder 也能做分类、Embedding，BERT 原生 MLM 也可以填空，具体要看目标和训练。

## 深入理解
### 3.1 Attention Mask 才是关键
![双向与因果注意力可见性](/media/batch11-attention-mask.svg)
在长度 4 的序列中，双向 mask（忽略 padding）允许所有 token 互相可见；causal mask 只允许 j≤i。实现一般在 softmax 之前给不可见位置加 -∞。原始 Transformer 的 decoder 还有 encoder-decoder cross-attention；GPT 的 decoder-only block 不需要这个 cross-attention。不要把所有 Transformer 都说成 encoder+decoder 结构。

### 3.2 训练目标
BERT 原始 MLM：遮盖部分 token 并预测原词，例如“接收机 [MASK] 断开”，可以同时使用两侧信息；损失主要在被选中的预测位置。经典 BERT 还训练句对 NSP，许多后续 encoder 模型改变或删除 NSP。GPT 自回归语言模型目标：

$$\mathcal L=-\sum_{t=1}^T\log p_\theta(x_t\mid x_{<t})$$

训练时 teacher forcing 提供真实历史 token，所以并行得到各位置 logits；推理时必须把已生成 token 作为下一步输入。两个模型可以用类似的 attention/FFN/残差/归一化组件，但 mask、训练目标、输出头与推理路径不同。

### 3.3 工程例子
| 任务 | 可选模型与处理方式 |
|---|---|
| 工单类别固定 | Encoder + 分类头，或小型领域判别模型；一次前向得到类别分布 |
| RAG 检索 | 专门训练的 Bi-Encoder 分别编码 query/doc，归一化并相似度搜索 |
| 重排 | Cross-Encoder 输入 query 与 doc，通过分类/相关性头评分 |
| 生成告警报告 | Causal decoder 结合工具结果，逐步生成报告或结构化工具调用 |

原始 BERT 的 CLS 向量不能天然当作高质量语义 Embedding；需要对比学习等任务适配。Encoder 做全双向 attention，追加新词可能影响旧位置表示，因此不能直接复用 causal decoder 式的历史 KV 机制来做任意追加。

## 项目实践
RAG 的 Embedding 采用 Qwen 系列；不能因本题讲 BERT 就说项目使用 BERT。领域决策项目采用 Kev-0.8B checkpoint、基于 Qwen3.5-0.8B 架构，判别式任务目标不等于 Encoder-only 架构；这是区别“模型结构”和“任务范式”的好例子。

## 可能追问
- GPT 为什么也能分类？可生成类别或增加分类头/比较候选得分；需要设计可靠验收。
- BERT 能做自回归生成吗？原生模型并非按 causal next-token 方式训练，改 mask/训练目标或迭代填空是不同方案。
- Transformer 训练并行为什么生成串行？训练序列已知而生成未知，见 [q-interview-091](#/doc/q-interview-091)。

## 参考来源
- [BERT 原论文](https://aclanthology.org/N19-1423/)
- [Attention Is All You Need](https://arxiv.org/abs/1706.03762)
