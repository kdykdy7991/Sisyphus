{"id":"q-jev-finetune-workflow","title":"如果让你负责一次领域模型微调，你会怎么做？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-finetune-workflow.md","summary":"端到端工程流程、任务目标、可复现。","tags":["Jev专题","领域决策模型"],"related":["k-jev-model-finetuning","k-jev-decision-model"],"stage":"工程实践","status":"initial"}

## 考察点

端到端工程流程、任务目标、可复现。

## 参考回答

我通常分四步：第一明确任务和基线，确认微调价值；第二构建数据集并独立切分；第三选择模型与适配方式，确认可训练模块、配置训练并通过验证集选模型检查点（checkpoint）；第四在冻结模型后校准、独立测试、保存和部署。我的运维决策项目关注的是候选处置策略而不是生成长答案，所以使用 Kev 的判别式训练路径，而不是直接套通用聊天模型的监督微调（SFT，Supervised Fine-Tuning）。

## 深入追问

**追问：判别式和生成式训练有何区别？** 前者在候选分数上计算标签损失，后者常在目标 token 上计算交叉熵。

**追问：如何保存？** 适配器（adapter）、基础权重版本、分词器（Tokenizer）、特殊词元（token）、指针头（Pointer Head）、校准温度和阈值；加载后验证概率与决策输出。

**项目边界：** 具体训练命令、低秩维度和实际训练耗时以项目日志为准。

## 关联资料

[大模型微调技术](#/doc/k-jev-model-finetuning)
