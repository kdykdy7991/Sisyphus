{"id":"q-jev-finetune-evaluation","title":"如何发现微调过拟合，以及证明微调真正有效？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-finetune-evaluation.md","summary":"验证、独立评测、错误分析。","tags":["Jev专题","领域决策模型"],"related":["k-jev-model-finetuning","k-jev-decision-model"],"stage":"实验评测","status":"initial"}

## 考察点

验证、独立评测、错误分析。

## 参考回答

我会同时看训练损失、验证损失和业务任务指标。如果训练 loss 一直降低，但验证效果变差，就要考虑过拟合或分布问题。最终用固定的测试数据、输入证据和候选，对比未微调模型及领域微调模型，并分析少数高风险类和难例。对决策模型还要看概率校准、拒判风险和延迟，不只看准确率。

## 深入追问

**追问：验证准确率不变但 负对数似然（NLL，Negative Log-Likelihood）增大呢？** 模型可能对错误结果越来越自信，需要进一步检查校准。

**追问：怎么改善？** 先核查标签和泄漏，再用早停、降低容量、增加代表性数据等方法。不要通过反复看测试集选超参。

## 关联资料

[大模型微调技术](#/doc/k-jev-model-finetuning)
