{"id":"q-decoder-only-dominance","title":"为什么现在很多模型都选 Decoder-only？","type":"question","category":"大语言模型原理","date":"2026-12-24","summary":"从训练目标统一（Next Token Prediction）、任务形式统一（上下文续写）、工程架构统一（共享 Transformer 层与成熟自回归推理生态）三方面解释 Decoder-only 成为主流的原因，并说明 Encoder-only 与 Encoder-Decoder 仍有优势的场景边界。","tags":["Decoder-only","Encoder-only","Encoder-Decoder","Next Token Prediction","KV Cache","架构选型"],"related":["q-llm-bert-gpt","q-llm-transformer-rnn","q-llm-attention","k-llm-architecture-training","k-llm-inference-deployment","q-coding-kv-cache-autoregressive"],"stage":"技术选型","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿的归纳框架，不是本人面试记录；三种架构的代表模型与适用任务为通用技术口径，回答本人项目时须以实际使用的模型架构为准。","updatedAt":"2026-12-24T08:58:29.000Z"}

## 考察意图

这是一道大模型架构选型题。面试官想看候选人能否把「为什么主流是 Decoder-only」讲成可迁移的因果链，而不是罗列 GPT、Qwen、Llama 的名字：是否能从训练目标、任务形式、工程架构三个层面说明它如何降低规模化成本，能否意识到推理生态与架构之间的相互强化，以及能否诚实指出另外两种架构仍然适用的边界，避免把主流说成「全面最优」。

## 参考回答

主要有三个原因：

- **训练目标统一**：Decoder-only 采用 Next Token Prediction，可以直接利用大规模无标注文本进行自监督学习，数据组织和训练目标都比较简单。
- **任务形式统一**：问答、翻译、代码生成、文本分类等任务，都可以统一为根据已有上下文生成后续 Token。
- **工程架构统一**：输入和输出共享同一套 Transformer 层，架构相对简单，便于规模化训练和推理优化。目前 KV Cache、PagedAttention、连续批处理、投机解码等推理技术也已经形成成熟的生态。

三种架构对比：

| 架构 | 代表模型 | 典型任务 |
| --- | --- | --- |
| Encoder-only | BERT | 理解、分类、Embedding |
| Decoder-only | GPT、Qwen、Llama | 通用生成任务 |
| Encoder-Decoder | T5、BART | 翻译、序列转换 |

![Decoder-only 成为主流的三个原因、三种架构对比与适用边界](/media/q-decoder-only-dominance.svg)

当然，Decoder-only 并非在所有任务上都有优势。例如 Embedding、文本分类等任务，Encoder-only 仍然具有很好的效率和效果；Encoder-Decoder 在一些输入输出边界明确的序列转换任务中也有优势。

Decoder-only 成为通用大语言模型的主流架构，主要得益于训练目标统一、任务形式统一，以及良好的规模化训练和推理工程生态。

## 深入理解

### 三个「统一」各自省掉了什么

| 层面 | 统一之后 | 省掉的复杂度 |
| --- | --- | --- |
| 训练目标 | 所有语料都按「预测下一个 Token」组织 | 无需为掩码语言模型、序列到序列对齐分别设计目标和采样策略 |
| 任务形式 | 问答、翻译、分类等都化为「给定上下文续写 Token」 | 无需按任务维护不同的输入/输出头与微调范式 |
| 工程架构 | 输入输出共用同一套因果 Transformer 层 | 无需分别维护编码器栈与交叉注意力，参数与计算路径单一 |

这三点不是彼此独立的优点，而是同一条主线：把尽可能多的需求收敛到「自回归续写」这一种计算模式上，从而让数据、训练与推理三条流水线都只需要优化同一套形态。三种架构在注意力可见性与训练目标上的具体区别见 [BERT、GPT 和原始 Transformer 的架构区别是什么？](#/doc/q-llm-bert-gpt)，知识库对照表见 [大模型架构与训练机制](#/doc/k-llm-architecture-training)。

### 推理生态与架构选择如何相互强化

KV Cache 复用已生成 Token 的 Key/Value、PagedAttention 按块管理显存、连续批处理动态拼装请求、投机解码用小模型起草再由大模型验证——这些优化都围绕「因果掩码下的自回归逐 Token 生成」展开。架构统一让这些技术可以跨模型复用并持续迭代，反过来又进一步降低了 Decoder-only 的部署与 serving 成本，形成正反馈。相关机制见 [大模型推理机制与部署优化](#/doc/k-llm-inference-deployment) 与 [如何手写带 KV Cache 的自回归推理？](#/doc/q-coding-kv-cache-autoregressive)。

### 边界为什么依然存在

- **Encoder-only**：双向 self-attention 可一次前向看到整句，对句向量表示、分类、抽取式任务更直接，不必逐 Token 自回归解码，效率与效果在 Embedding、文本分类等场景依然出色。
- **Encoder-Decoder**：源序列编码一次、目标序列通过交叉注意力对齐，在输入输出边界清晰且长度关系明确的序列转换（翻译、摘要）中仍有结构优势。
- **Decoder-only**：代价是因果掩码限制了对「未来」信息的利用，且分类或表示任务往往需要把答案拼成续写形式并通过提示或输出约束来对齐。

因此「主流」是通用大模型在规模化数据与工程生态下的选择，不代表其他架构被淘汰；具体选型仍应回到任务形态、延迟预算与质量要求，这与站内的架构取舍口径一致，见 [介绍一下 Transformer 架构，为什么它比 RNN 更适合大模型训练？](#/doc/q-llm-transformer-rnn)。

## 证据边界

以上为他人面经问答的归纳框架，不是本人面试记录。三个「统一」与三类架构的代表模型、典型任务属于通用技术口径，不构成对某一具体模型内部实现的断言；回答本人项目时应依据实际采用的模型架构与任务形态说明。
