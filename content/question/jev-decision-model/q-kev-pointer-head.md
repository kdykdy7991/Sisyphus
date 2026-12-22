{"id":"q-kev-pointer-head","title":"Kev 如何实现动态候选决策？Pointer Head 和普通分类头有什么区别？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-22T14:06:10.000Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-kev-pointer-head.md；用户提供的面试问答口述稿（2026-12-22）","summary":"动态选项、隐藏状态、监督训练；Backbone 负责理解、Pointer Head 负责候选选择，结构化概率支撑置信度校准与拒判。","tags":["Jev专题","领域决策模型","Pointer Head","Kev","置信度校准"],"related":["k-jev-decision-model","q-receiver-why-kev","q-receiver-sqo-format","archive-receiver-decision"],"stage":"实现机制","status":"initial"}

## 考察点

动态选项、隐藏状态、监督训练。

## 参考回答

普通分类器最后一层一般输出固定 $C$ 个类别的未归一化分数（logits）。Kev 的候选选项是在请求中定义的，不能简单认为每个候选有一个永久固定的输出神经元。它将 State、问题、候选描述编码成序列，在各选项末尾和问题末尾抽取隐藏状态，再用两组线性投影计算决定向量与候选向量的点积，得到本次 K 个 logits。Softmax 得到 K 项概率。

训练时根据正确选项的交叉熵更新指针头（Pointer Head）以及配置允许更新的主干网络（Backbone）参数。这样不需要生成自然语言标签，也可以支持不同数量和语义的候选。这个是 Kev 公开源码的实现，不代表 Jev 内部一定一样。

### 面试口述版

Pointer Head（指针头，也可以理解为候选项选择头）是 Kev 判别式决策架构中的一个模块，主要负责从 Options（候选项）中选择最合适的策略。

整个模型分为两部分：
- Backbone（骨干网络）： 基于 Kev-0.8B，负责理解 State、Question 和 Options，提取上下文特征。
- Pointer Head（指针头）： 根据 Backbone 提取的特征，计算当前上下文与各个候选项之间的匹配分数，再通过 Softmax（归一化指数函数）转换为概率分布，最终选择得分最高的候选项。

之所以采用这种结构，是因为我们的任务本身就是有限候选空间内的策略判别。通过 Pointer Head，可以直接对候选项进行评分和选择，避免额外的文本生成，同时获得结构化的概率输出，为后续 Temperature Scaling（温度缩放）置信度校准和拒判机制提供基础。

核心记忆：Backbone 负责理解，Pointer Head 负责选择。

## 深入追问

**追问：具体有哪些张量？**

设 $d$ 是主干隐藏维度，$K$ 是候选数，$d_p$ 是投影维度。决策向量和候选矩阵投影到同一空间后，缩放点积给出 $K$ 个分数，再按问题归一化。Kev 的默认投影维度为 256。

**追问：调整选项顺序是否影响预测？**

可能。因果上下文会改变各候选表示。可通过训练时打乱候选、可选一致性约束以及同题不同排列评测降低和量化顺序敏感性。

## 关联知识

[《Jev 与领域决策模型》](#/doc/k-jev-decision-model)，第 2 节。

## 证据边界

「面试口述版」来自用户提供的面试问答口述稿（2026-12-22）；项目实际参数（Kev-0.8B 主干、LoRA 与 Pointer Head 联合微调、Temperature Scaling 与拒判）见[接收机项目档案](#/doc/archive-receiver-decision)。正文关于动态候选与张量计算的说明为 Kev 公开源码口径，不代表 Jev 内部实现一定相同。
