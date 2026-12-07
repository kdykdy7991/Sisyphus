{"id":"k-llm-architecture-training","title":"大模型架构与训练机制","type":"knowledge","category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:27:48.156Z","source":"《大语言模型专题_完整接入包》 · k-llm-architecture-training.md","summary":"从分词和嵌入出发，梳理 Transformer、注意力、因果掩码、训练阶段与工具调用。","tags":["大语言模型","专题资料"],"related":["q-llm-attention","q-llm-bert-gpt","q-llm-function-calling","q-llm-position-mask","q-llm-ppo-dpo-grpo","q-llm-tokenizer-embedding","q-llm-training-stages","q-llm-transformer-rnn"]}

## 导读

本篇从文本输入到模型能力形成建立一条完整的知识链路：文本如何进入模型、Transformer 如何计算上下文表示、模型如何学习预测，以及如何通过后训练获得指令遵循与工具调用能力。重点面向 AI 应用与 Agent 工程，而非从零复现大规模训练。

## 1. 大语言模型的基本计算链路

### 1.1 从文本到下一 Token

大语言模型不是直接操作字符串的程序。对于常见的 decoder-only 自回归语言模型，输入先经过分词器，再经嵌入层和多个 Transformer block，最后由语言模型输出头计算词表中各候选 token 的 logits（未归一化分数）。模型据此生成下一个 token，随后将其纳入上下文继续预测。

| 环节 | 主要数据 | 作用 |
|---|---|---|
| Tokenizer | 字符串 → token ID 序列 | 使用固定词表与分词规则编码输入 |
| Embedding | ID → 隐藏向量 | 通过可学习矩阵查找初始表示 |
| Transformer blocks | 序列隐藏状态 → 新隐藏状态 | 利用注意力与前馈网络融合、变换信息 |
| LM head | 隐藏向量 → 词表 logits | 为每个候选 token 计算分数 |
| 解码策略 | logits → token ID | 贪心、采样等策略选择输出 |
| Detokenizer | token ID → 字符串 | 将输出还原为可读文本 |

如果词表大小为 100,000，隐藏维度为 4,096，那么一个普通 token embedding 矩阵就包含约 4.096 亿个参数。LM head 的输出维度仍然是 100,000；有些模型共享输入嵌入和输出头的权重，有些不共享。这是示意参数，而不是某个实际模型配置。

应用层所看到的对话、工具调用和 JSON，最终也需要被转换为模型训练时所熟悉的 token 序列。模型内部只有数值运算，不会直接读取 Python 函数或主动访问操作系统。

### 1.2 Tokenizer：为什么不是按字符或单词直接切分

分词器在词表大小与序列长度之间进行折中。按完整单词建词表容易产生大量罕见词与未登录词；按字符或字节编码虽然覆盖面广，但序列往往更长。现代语言模型常用子词分词方案，如 BPE、WordPiece、Unigram；不同模型的具体预处理与分词规则并不相同。

**BPE 的关键是训练时学习合并规则，使用时复用规则，而不是每次处理用户输入重新统计词频。** 以简化语料 `low`（2 次）、`lower`（1 次）为例，假设预切分后的每个词独立计算，初始符号为字符，忽略特殊标记：

| 训练轮次 | 当前分词 | 相邻符号对及频次 | 选定合并 |
|---|---|---|---|
| 初始 | `l o w` ×2；`l o w e r` ×1 | `l,o`:3；`o,w`:3；`w,e`:1；`e,r`:1 | 假设并列时选 `l,o` |
| 第 1 轮 | `lo w` ×2；`lo w e r` ×1 | `lo,w`:3；`w,e`:1；`e,r`:1 | `lo,w` → `low` |
| 第 2 轮 | `low` ×2；`low e r` ×1 | `low,e`:1；`e,r`:1 | 达到示例预算，停止 |

随后对新输入按照已学习的合并优先级切分，如 `lower` 可以得到 `low`、`e`、`r`。真实 BPE 的初始符号可能是 UTF-8 字节，具体还会涉及预切分、词表 ID、特殊 token 等。此表为独立教学例子；[Hugging Face BPE 课程](https://huggingface.co/learn/llm-course/en/chapter6/5)给出了更完整的训练与编码实现。

![BPE 词频与合并示例](/media/llm-principles/bpe.png)

> **BPE 词频与合并示例**。从单字符词表开始，按语料词频累计相邻符号对的出现次数，合并高频对后重新计数。图中 `learning`、`learner`、`learners` 和 `learn` 经过前两轮合并都以 `lea` 开头，共为 `lea` 与 `r` 贡献 7 次。
>
> 图源 [Jie Yu 原文图 1](https://jieyu11.github.io/posts/2024/04/25/understanding-llama-models/#figure-1)。算法步骤据原文，计数按图中所列语料。

对 Agent 工程的直接影响：

- 上下文预算应按实际 tokenizer 计算，不能按字符数、单词数固定换算。中文、代码、日志、JSON 的 token 密度可能不同。
- 不同模型的词表与特殊 token ID 不一定兼容。不能把 A 模型的 ID 序列直接交给 B 模型。
- 工具 schema、角色标记、历史工具结果都会占用上下文。预算应基于最终序列化结果，而非仅统计用户可见文本。
- 解码输出可能跨 token 边界才组成完整 Unicode 字符。流式应用需使用正确的增量解码方式，不应把每个 token 强行视为完整字符。

### 1.3 Embedding 与位置编码

Tokenizer 负责离散编码；embedding 层是模型的一部分，通常为可学习矩阵 `E∈ℝ^(V× d)`。输入 ID 为 `i` 时取出 `E_i`，而不是直接把数字 ID 当作语义大小。例如 ID 100 与 ID 101 相邻，不意味着对应 token 在语义空间相近。

初始 embedding 也不等于上下文语义。相同 token 在不同句子中初始表示可能相同，但随着各层注意力融合上下文，隐藏状态会变得不同。用于 RAG 的文本向量通常还经过专门训练和池化/归一化，不宜把生成模型的单个输入 embedding 当作成熟的检索向量。

注意力计算本身不天然表达绝对顺序，所以模型需要引入位置信息。原始 Transformer 使用正弦位置编码与输入向量相加；BERT 常见实现采用可学习位置嵌入。许多现代 decoder-only 模型采用 RoPE（Rotary Position Embedding），在 attention 中对 Q、K 的成对维度做位置相关旋转。设二维旋转矩阵为 `R(m\theta)`，位置 `m,n` 的查询与键的点积为：

`(R(mθ)q)ᵀ(R(nθ)k) = qᵀ R((n−m)θ)k`

因此点积显式依赖相对位置差。实际模型通常以不同频率旋转多个维度对，并可能采用特定缩放方案。RoPE 并不是简单给 embedding 增加一个位置向量，也不意味着模型自然具备无限长上下文。超出训练长度时效果仍取决于位置处理、训练分布及长上下文能力。[RoFormer 原论文](https://arxiv.org/abs/2104.09864)。

![RoFormer：旋转位置编码](/media/llm-principles/rope-fig1.png)

> **旋转位置编码**。上方展示二维旋转，位置编号与该分量对的频率共同决定旋转角度。下方把同样的操作应用于 Query 和 Key 的各个二维分量对，每对使用自己的频率。两处位置的相对角度由此进入注意力点积。
>
> 据 [RoFormer 原论文图 1 与 §3.2.2](https://arxiv.org/pdf/2104.09864#page=5) 整理。原图许可 [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/)。

## 2. Transformer 架构

### 2.1 三类架构及其适用任务

2017 年《Attention Is All You Need》提出了基于注意力的 encoder-decoder 架构。原始 Transformer 用于机器翻译，编码器处理源序列，解码器利用已生成的目标前缀与源序列表示生成译文。现代模型并非都完整采用原始架构。

![三类 Transformer 架构与注意力可见性](/media/llm-principles/architecture-mask.svg)

> **三类 Transformer 架构与注意力可见性**。绿色格表示该 Query 可以访问对应的 Key。图中省略了填充掩码（padding mask）等额外约束。
>
> 原创示意，参考 [Transformer 原论文](https://arxiv.org/abs/1706.03762) 与 [PyTorch TensorDict 文档](https://docs.pytorch.org/tensordict/0.4/tutorials/tensordict_module.html)。

| 结构 | 注意力特点 | 代表模型/系列 | 主要训练目标与用途 |
|---|---|---|---|
| Encoder-only | 常见为双向 self-attention | BERT | MLM 等；分类、抽取式问答、编码任务 |
| Decoder-only | 常见为 causal self-attention，不含原始 decoder 的 encoder cross-attention | GPT 类、许多现代 LLM | 预测下一 token；文本与代码生成、对话、Agent |
| Encoder-decoder | Encoder 双向 self-attention；Decoder 因果 self-attention 和 cross-attention | 原始 Transformer、T5 | 条件生成；翻译、摘要等 |

BERT 与 GPT 的区别并不只是“理解与生成”，核心是信息可见范围、训练目标和输出形式。BERT 的 masked language modeling（MLM）让模型根据两侧上下文恢复部分被选中的位置；GPT 类模型用前缀预测下一 token。生成模型也能进行分类和信息抽取，BERT 也可被改造做其他任务；不能按应用场景硬性划界。

### 2.2 Transformer block 内部做什么

一个典型的现代 decoder-only block 可抽象为（示意 Pre-Norm，具体实现以模型配置为准）：

```text
x = token hidden states
h = x + SelfAttention(Norm(x))
y = h + FFN(Norm(h))
```

注意力在 token 之间交换信息；FFN 在每个位置独立进行非线性特征变换（常见实现使用门控，如 SwiGLU）；残差连接保留输入路径并帮助梯度传播；Norm 控制数值尺度。原始 Transformer 是 Post-Norm，与上面的顺序不同。现代模型也常采用 RMSNorm，而非原始 LayerNorm。

多层堆叠使浅层与深层逐步变换表示。模型权重绝大部分分布在各层的投影与 FFN 矩阵及词表相关矩阵中，并非每个 token 单独有一份模型。模型层数、隐藏维度、FFN 中间维度和注意力头等配置会直接影响权重规模与计算成本。

### 2.3 为什么 Transformer 能比传统 RNN 更好地利用 GPU

RNN 的隐藏状态满足 `h_t = f(h_(t-1), x_t)`，即同一层内时刻 t 的状态依赖前一时刻。训练时难以沿序列位置完全并行，远距离信号需要经过许多中间状态。LSTM/GRU 可以缓解长程梯度问题，但不彻底消除序列依赖。

Transformer 在完整输入已知时，使用矩阵乘法一次计算多个位置的 Q、K、V 和注意力结果。同层的任意两个可见位置可以直接建立信息联系，不必经过所有中间 token，因此更适合 GPU 并行计算。但标准稠密注意力的分数矩阵随序列长度平方增长，长上下文会带来显著成本。

**训练或 prompt prefill 的位置并行，不等于推理生成能并行预测任意数量的未知 token。** 自回归 decode 的下一步仍依赖已经采样的前一步结果。后续专题会进一步说明 prefill、decode 与 KV Cache。

## 3. 注意力机制的计算过程

### 3.1 Q、K、V 的来源与计算

以单个 attention head、输入序列长度 `T` 为例，将隐藏状态记为 `X∈ℝ^(T× d)`。通过三个可学习线性投影得到 `Q=XW_Q`、`K=XW_K`、`V=XW_V`。这里 Q/K/V 是当前层隐藏状态经过权重变换后的结果，不是三个预先固定的词向量。

注意力的一般形式为：

`Attention(Q,K,V) = softmax(QKᵀ / √d_k + M) V`

| 张量 | 形状（示例 T=4，单头维度 64） | 含义 |
|---|---|---|
| Q / K / V | 4 × 64（设 d_v=d_k） | 每个位置的查询、键与值 |
| QKᵀ | 4 × 4 | 各 Query 与所有 Key 的点积 |
| M | 4 × 4 或广播形状 | 因果掩码、padding 掩码等 |
| Softmax 权重 | 4 × 4 | 在每个 Query 对应的允许 Key 维度归一化 |
| 输出 | 4 × 64 | 对可见 Value 的加权和 |

除以 `√d_k` 是为了控制点积尺度，避免随着维度增大使 softmax 容易进入饱和区。Q/K 的点积是经训练学习出来的匹配分数，不必是余弦相似度；V 则提供被聚合的信息。对于 cross-attention，Q 来自目标序列隐藏状态，K、V 来自源序列表示。

一个手算例子：某个 Query 对三个可见 Key 的缩放后分数为 `[2, 1, 0]`。softmax 权重约 `[0.665, 0.245, 0.090]`。若 Value 分别是 `[1,0]`、`[0,2]`、`[1,1]`，加权结果约为 `[0.755, 0.580]`。它是上下文融合后的向量，不是选择某个 token 的概率。注意力 softmax 沿 Key 轴计算，最终语言模型头的 softmax 则沿词表轴计算；二者不能混淆。

![Transformer 架构与两级注意力](/media/llm-principles/transformer.png)

> **Transformer 架构与两级注意力**。左侧是编码器—解码器结构。交叉注意力的 Query 来自解码器，Key 和 Value 来自编码器。中间的多头模块并行计算各个头，再拼接并投影。右侧展开单个头，缩放和掩码先作用于分数，Softmax 再产生加权 Value 的权重。
>
> 图源 [PyTorch TensorDict 文档](https://docs.pytorch.org/tensordict/0.4/tutorials/tensordict_module.html#showcase-implementing-a-transformer-using-tensordictmodule)，说明据 [《Attention Is All You Need》图 1、图 2 与 §3.2](https://arxiv.org/html/1706.03762#S3)。

### 3.2 因果掩码：防止训练阶段看到未来

对于序列 `[A, B, C, D]`，用于预测下一 token 的位置 B 不能看到 C、D。可以将未来位置对应的 attention score 在 softmax 之前设置为负无穷（实现可能使用布尔 mask 或适当的数值表示），使其权重为零。当前及之前位置可见。「三类 Transformer 架构与注意力可见性」中的解码器下三角矩阵体现了这个约束。

训练时完整序列已经存在，所以所有位置的预测损失可以在一次前向中并行计算；掩码保证每个位置只能使用其可见前缀。另一个常见概念是 padding mask，它处理批量对齐时的填充 token，与因果限制不同。变长批处理、打包序列时还需避免跨样本不合法的注意力。

### 3.3 多头注意力为什么有效

多头注意力将隐藏状态映射到多个学习到的投影子空间，每个 head 独立完成 attention，之后拼接并经输出投影融合。例如隐藏维度 4,096、32 个头、每头 128 维时，一种标准 MHA 实现中每个头得到 128 维表示，拼接回 4,096 维。多头不是 32 次完整模型推理，也不是简单地把同一权重矩阵复制 32 次。

不同头有机会学习不同依赖关系，提升表达灵活性。但并不能断言一个头永远负责语法、另一个永远负责指代，也不能仅凭 attention 权重证明模型的因果决策过程。MHA、GQA、MQA 的关键区别在 Q head 与 KV head 的对应关系，对 KV Cache 占用有重要影响；第三篇展开。

## 4. 大模型的训练与能力形成

### 4.1 预训练：学习语言分布

自回归模型的预训练通常采用自监督的下一 token 预测：从原始文本构造监督信号，不需要为每个 token 人工标注。模型学习最大化真实序列的条件概率：

`L = −Σ_t log p_θ(x_t | x_<t)`

以示意序列 `A B C D` 为例：

| 输入位置前缀 | 监督目标 |
|---|---|
| A | B |
| A B | C |
| A B C | D |

上述三个预测可以通过一次带因果掩码的前向计算得到。训练过程是 forward → loss → backward → optimizer update，反复调整参数以降低损失。真实语料涉及筛选、去重、混合比例、tokenization、样本切分及大规模分布式训练。

模型会在数据与优化过程中获得语言规律、知识与一定推理能力，但预测目标并不要求输出经过事实核查，也不保证学到每条知识，更不等于拥有可查询的数据库。Base model 通常更偏文本续写，具备某些指令遵循能力也不奇怪；不能绝对说它“不会回答问题”。

### 4.2 SFT：把任务与交互格式变为可学习监督信号

Supervised Fine-Tuning（监督微调）通常使用指令与期望响应的数据，例如 `{messages: [system, user, assistant]}`。对话经 chat template 序列化，模型仍执行自回归预测，但训练数据与损失覆盖范围发生变化。

```text
<user> 请把温度转成摄氏度 <end>
<assistant> 请提供温度及原始单位。 <end>
```

上面为示意模板，不代表任一具体模型。常见实现对 system/user 等输入位置做 loss masking（例如标签设置为 −100），重点训练 assistant 响应位置，也存在对完整序列计算损失的配置。SFT 学习的是示范数据中的行为分布，而非写入硬编码规则；错误、重复、覆盖不足的样本也会带来相应行为问题。

SFT 与“全参数微调”不是一个维度：SFT 描述监督目标与数据形式，全量微调或 LoRA 描述参数如何更新。第二篇将具体介绍参数高效微调。

### 4.3 后训练并非固定的五阶段流水线

用户素材中的生命周期图适合建立预训练、微调、对齐、部署的整体认知，但将奖励模型、PPO/GRPO 视为必经阶段不够准确。实践中可能存在继续预训练、冷启动 SFT、偏好优化、可验证奖励 RL、蒸馏、迭代再训练等不同组合。

![后训练可选路径](/media/llm-principles/post-training-paths.svg)

> **后训练可选路径**。图中列出近端策略优化（PPO）、直接偏好优化（DPO）和组相对策略优化（GRPO）的几条可选路径。
>
> 原创示意，经典三阶段路线见 [OpenAI InstructGPT 官方说明](https://openai.com/index/instruction-following/)。

![InstructGPT：经典三阶段对齐](/media/llm-principles/instructgpt-paper.png)

> **InstructGPT 的三阶段训练**。① 用人工示范做监督微调（SFT，Supervised Fine-Tuning）。② 让标注员排序同一提示下的候选回答 A–D，用排序训练奖励模型（RM，Reward Model）。③ 用奖励模型为策略的新回答打分，以近端策略优化（PPO，Proximal Policy Optimization）更新策略。蓝色箭头标出用于训练模型或更新策略的信号。
>
> 据 [InstructGPT 原论文图 2 图注](https://arxiv.org/html/2203.02155v1#S1.F2) 整理。

RLHF（Reinforcement Learning from Human Feedback）通常指利用人类偏好构建奖励信号并以强化学习优化语言模型的路线。经典 InstructGPT 做法是先收集高质量示范训练 SFT 模型，再收集对同一问题多个回答的偏好排序训练奖励模型，最后用 PPO 优化策略。广义的偏好对齐还包括 DPO 等不显式执行在线 RL 的方法；奖励也可来自自动检查器，而非必须来自人类。

| 方法 | 主要信号 | 更新机制 | 重要限制 |
|---|---|---|---|
| SFT | 指令与示范回答 | 监督 token loss | 容易继承示范偏差 |
| PPO（经典 RLHF） | 奖励模型/规则等 | 采样输出，利用优势估计和受约束的策略更新；常有 critic | rollout 与多组件开销，奖励投机风险 |
| DPO | 同一 prompt 下 chosen/rejected 偏好对 | 基于策略与参考模型的相对对数概率优化偏好损失 | 偏好数据质量与覆盖重要；不显式训练独立奖励模型 |
| GRPO | 一组采样输出的奖励 | 利用组内相对奖励构建优势，通常不需要单独 critic | 多次采样消耗；奖励与样本组质量影响学习 |

PPO 并不等同于奖励模型训练。DPO 中可以把参考模型 log-prob 预先计算；GRPO 不要求独立奖励模型，奖励可来自数学答案核验、执行测试或学习型 reward model；参考策略及 KL 项是否启用取决于具体实现。算法名不能直接推导固定显存倍数。

例如对同一可验证数学问题采样 4 个答案，奖励分别为 `[1,0,1,0]`。组均值为 0.5，按总体标准差 0.5 做教学示意归一化，得到优势 `[1,−1,1,−1]`。实际 GRPO 还涉及概率比、clip、归一化细节及可选 KL 约束。如果所有回答都得到相同分数，则组内相对奖励无法提供区分信号，需靠更有辨别力的任务/奖励或其他设计改善。

原始参考：[InstructGPT](https://arxiv.org/abs/2203.02155)、[DPO](https://arxiv.org/abs/2305.18290)、[DeepSeekMath / GRPO](https://arxiv.org/abs/2402.03300)。

### 4.4 Base、Instruct 与推理模型

| 模型定位 | 工程理解 |
|---|---|
| Base | 主要通过预训练获得通用语言建模能力，适合继续训练或研究 |
| Instruct / Chat | 通过指令、对话与偏好等后训练改善交互表现，适合直接应用 |
| Reasoning | 通过特定训练及推理策略增强复杂问题求解；可能使用更多推理 token 或计算预算 |
| Domain model | 通过领域数据、训练目标与评测优化特定任务；可基于以上任何类型 |

这些是定位，不是互斥架构。一款模型可以同时是 Instruct、Reasoning 和 Domain model。对 Agent 来说，应评估复杂任务完成、工具调用、结构化输出、延迟与成本，不应仅按参数规模或模型名称判断。

## 5. Function Calling 能力如何形成

### 5.1 模型学到的是生成工具调用请求的行为

Function Calling 的能力可以来自预训练获得的语言、代码和结构表示基础，以及专门的工具使用训练数据与优化目标。常见训练样本包含工具定义、用户意图、调用参数、工具结果、后续决策与最终答复。具体模型的训练细节若未公开，不能断言必然经过某一种 RLHF 路线。

| 训练方式 | 能学到什么 | 示例 |
|---|---|---|
| 工具轨迹 SFT | 何时调用、选择工具、参数格式、读取结果 | 用户问实时天气，生成工具请求并基于结果回答 |
| 自动构造或自监督数据 | 在真实语料中识别有助于预测的工具使用 | Toolformer 采样候选 API 调用并筛选有预测增益的样本 |
| 偏好/RL 优化 | 减少错误调用、无效循环，改善任务完成 | 根据执行结果、参数校验、任务目标或偏好给奖励 |
| 运行时约束（非训练） | 限制合法输出空间 | grammar/schema constrained decoding、服务端解析与校验 |

Toolformer 是已公开的具体研究案例，不代表当前闭源模型必然使用同样训练流程。其关键思路是候选调用的执行结果是否能改善后续文本预测；参考 [Toolformer 论文](https://arxiv.org/abs/2302.04761)。

### 5.2 结构化 API 与模型 token 序列之间还有一层

Agent 通常向模型服务发送 `messages` 和 `tools`。模型服务按模型约定将消息和工具定义转成文本/特殊 token，称为 chat template；再对序列编码。模型生成的请求可能是 JSON 或模型专用标记，服务端 parser 将其转换成统一的 API `tool_calls` 字段。不同模型模板、解析器、结束标记、参数表示均可能不同。

![工具调用运行时责任边界](/media/llm-principles/tool-runtime.svg)

> **工具调用中模型与运行时的分工**。图中可沿消息往返跟踪一次工具调用，从模型生成调用请求，到运行时校验和执行，再到把工具结果交给模型。
>
> 原创时序图，参考 [Hugging Face 工具调用文档](https://huggingface.co/docs/transformers/main/chat_extras)。

以只读库存查询为例，以下是 Chat Completions 风格的示意请求与后续消息，ID 和数据均为虚构教学示例：

```json
{
  "tools": [{"type":"function","function":{"name":"get_stock","description":"查询 SKU 库存","parameters":{"type":"object","properties":{"sku":{"type":"string"}},"required":["sku"],"additionalProperties":false}}}],
  "messages": [{"role":"user","content":"查一下 A12 的库存"}]
}
```

模型返回 assistant message（示意）：

```json
{"role":"assistant","tool_calls":[{"id":"call_1","type":"function","function":{"name":"get_stock","arguments":"{\"sku\":\"A12\"}"}}]}
```

应用先检查工具存在、参数合法、权限及执行策略，再调用实际工具，并将响应与原调用 ID 关联：

```json
{"role":"tool","tool_call_id":"call_1","content":"{\"sku\":\"A12\",\"quantity\":17}"}
```

此时应用将原 assistant tool_calls 与 tool result 一起追加回历史，再请求模型继续生成。注意 API 版本可能使用其他字段及消息格式，具体以接口协议为准。

### 5.3 如何诊断 Function Calling 失败

| 表现 | 可能原因 | 工程排查 |
|---|---|---|
| 不调用工具、直接猜答案 | 能力不足、工具描述歧义、模板未传递工具 | 检查最终 prompt/token 序列及工具选择评测 |
| JSON 被截断或标记不闭合 | 输出预算、stop 配置、流式拼接、模型提前结束 | 保存原始生成片段、finish reason、解析日志；区分流式中间态与终态 |
| 格式正确但参数错误 | 任务理解、schema 约束不足、信息缺失 | 类型与业务校验；明确追问与拒绝执行条件 |
| 调用后无法继续 | tool message 格式、call ID 关联、历史模板不匹配 | 比对模型规范，复现完整请求链路 |
| 调用成功但结果错误 | 外部工具、权限、数据时效、业务状态 | 工具侧可观测性、超时与错误回传、独立校验 |

结构化解码能改善格式合法性，但不能确保选择正确工具、参数语义正确或用户授权成立。对具有副作用的工具，应在运行时做独立授权、参数与目标验证、幂等控制及必要的人类确认。遇到执行超时，不应把超时直接理解为操作未发生；需先核对状态，避免重复副作用。模型生成的工具请求不是执行成功的证据；最终答案应依赖实际返回的结果。

## 6. 本篇的知识边界

通过本篇，应能够解释文本到模型 logits 的链路、Transformer 的信息融合与因果约束、模型训练与后训练的不同目标，以及模型工具请求与实际工具执行之间的边界。下一篇深入全量微调、LoRA、QLoRA、蒸馏与量化等；第三篇讨论生成机制、KV Cache、显存与部署。

## 参考资料

- Vaswani et al., 2017：[Attention Is All You Need](https://arxiv.org/abs/1706.03762)；[PyTorch 图示](https://docs.pytorch.org/tensordict/0.4/tutorials/tensordict_module.html)。
- Devlin et al., 2018：[BERT](https://arxiv.org/abs/1810.04805)；[Hugging Face 模型架构课程](https://huggingface.co/learn/llm-course/chapter1/5)。
- Hugging Face：[Tokenizer pipeline](https://huggingface.co/docs/tokenizers/main/guides/pipeline)、[BPE](https://huggingface.co/learn/llm-course/en/chapter6/5)。
- Su et al., 2021：[RoFormer](https://arxiv.org/abs/2104.09864)。
- Ouyang et al., 2022：[InstructGPT](https://arxiv.org/abs/2203.02155)、[官方训练图](https://openai.com/index/instruction-following/)。
- Rafailov et al., 2023：[DPO](https://arxiv.org/abs/2305.18290)；Shao et al., 2024：[DeepSeekMath](https://arxiv.org/abs/2402.03300)。
- Schick et al., 2023：[Toolformer](https://arxiv.org/abs/2302.04761)；Hugging Face：[Tool use](https://huggingface.co/docs/transformers/main/chat_extras)、[Chat template 编写](https://huggingface.co/docs/transformers/main/chat_templating_writing)。
