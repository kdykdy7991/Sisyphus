{"id":"q-receiver-why-kev","title":"为什么选择 Kev，而不是直接微调 Qwen？","type":"question","category":"领域决策模型","date":"2026-12-22","updatedAt":"2026-12-22T13:37:55.807Z","summary":"从有限候选策略空间内的判别式决策任务，以及推理延迟、本地部署与校准拒判需求，说明选择 Kev 架构而不是直接微调 Qwen 生成式模型的原因。","tags":["地面站接收机","领域决策模型","Kev","Qwen","模型选型"],"related":["archive-receiver-decision","q-receiver-project-intro","q-interview-143","q-kev-pointer-head","q-jev-domain-project","q-pred-jev-model"],"stage":"技术选型","status":"initial","source":"用户提供的面试问答口述稿（2026-12-22）","factStatus":"选型理由来自用户口述；架构细节与项目口径见接收机项目档案。"}

## 考察意图

这道题主要考察你是否理解项目的任务特点，以及模型架构选型背后的原因。

## 参考回答

我主要是从任务形式和业务需求两个方面考虑的。

首先，我们的任务本质上是一个有限候选策略空间内的判别式决策问题。例如，给定接收机当前的供电、网络和设备状态，让模型从候选处置策略中选择最合适的一项。

这种任务不需要模型生成开放式的自然语言答案，更重要的是准确判断候选项之间的差异。

Kev 采用了判别式决策架构，通过 State–Question–Options 组织输入，并结合 Pointer Head 对候选选项进行选择，和我们的业务任务比较匹配。

其次，我们的业务场景对推理延迟和部署成本也比较敏感。Kev 的轻量化架构更适合本地部署，也方便后续结合置信度校准和拒判机制构建可靠的决策流程。

所以最终选择 Kev 作为模型架构，并基于 0.8B 骨干进行领域微调。

## 要点补充

- **State–Question–Options**：State 是某一时点可见的设备状态与多源证据，Question 是当前决策目标，Options 是候选处置策略文本；模型输出各候选的分数与概率，业务侧据此推荐或拒判。
- **Pointer Head**：在决策位置和候选位置取隐向量并比较打分，直接对当前输入中的候选做判别，而不是生成一段自然语言答案。
- **微调方式**：以 Qwen3.5-0.8B 为骨干并冻结原始主干权重，联合微调 LoRA 与 Pointer Head。
- **与直接微调 Qwen 的区别**：直接微调 Qwen 做生成式答案时，模型仍需逐 token 生成，候选项合法性依赖输出约束；Kev 把候选作为输入的一部分直接打分，更适合候选有限且需要稳定概率的判别任务。
- **部署与可靠性**：0.8B 轻量架构适合本地部署；输出的候选概率可进一步做温度校准和低置信度拒判。

## 关联

项目背景与架构细节见 [项目档案](#/doc/archive-receiver-decision)；相关问答见 [q-receiver-project-intro](#/doc/q-receiver-project-intro)、[q-interview-143](#/doc/q-interview-143)、[q-jev-domain-project](#/doc/q-jev-domain-project)、[q-pred-jev-model](#/doc/q-pred-jev-model)。
