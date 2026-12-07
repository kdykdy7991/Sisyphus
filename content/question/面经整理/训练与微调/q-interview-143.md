{"id":"q-interview-143","title":"你的接收机决策模型是怎么做微调的？","type":"question","category":"训练与微调","date":"2026-12-01","summary":"用接收机项目解释基座、LoRA、候选打分头与监督损失的分工。","tags":["微调","LoRA","模型选型"],"related":["archive-receiver-decision","q-interview-hr09-11","k-jev-model-finetuning"],"stage":"个人项目","status":"needs-research","updatedAt":"2026-12-07T02:23:21.501Z","followups":["q-interview-074","q-interview-075","q-interview-288","q-interview-310-1","q-interview-337","q-interview-349","q-interview-hr09-8"],"factStatus":"训练结构与目标引自站内接收机项目档案。"}

## 题目信息

- 问题类型：个人项目
- 出现频次：1 份面经，1 处原问

## 考察意图

考查是否能按候选输入、候选输出和参数更新边界说明项目里的微调。

## 参考回答

这个任务给定当前状态、决策问题和候选处置方案，要从候选里选出专家标注的首选方案。我们用 Kev-0.8B 主干提取状态和候选的表示。训练时冻结主干原始权重，联合更新低秩适配器（LoRA）和候选打分头（Pointer Head）。打分头对当前候选逐一打分，再对专家首选候选计算交叉熵。

LoRA 负责调整主干表示，打分头负责把表示转成候选之间的相对分数。训练后的温度缩放和拒判阈值分别处理概率校准和转人工策略。输入格式、实际训练配置及评测口径见[接收机项目档案](#/doc/archive-receiver-decision)。

## 来源

- `11_平安证券.md:35`，原条目 `143`。

  > 可以详细介绍一下微调相关的事吗？对哪个模型做个微调？然后LoRA是怎么调的？你设置哪些参数呢，比如rank这些值，你是怎么设置的？学习率啊、步长啊、这些都是怎么设置的？然后你的语料是怎么来的？ 怎么做标注的？
