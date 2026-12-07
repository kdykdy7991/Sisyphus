{"id":"q-jev-qlora-peft","title":"LoRA、QLoRA 和其他 PEFT 方法有什么区别？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-qlora-peft.md","summary":"量化训练、软提示与参数化。","tags":["Jev专题","微调"],"related":["k-jev-model-finetuning"],"stage":"技术对比","status":"initial"}

## 考察点

量化训练、软提示与参数化。

## 参考回答

两者都属于参数高效微调（PEFT，Parameter-Efficient Fine-Tuning）。低秩适配（LoRA，Low-Rank Adaptation）冻结原权重并训练低秩增量。量化低秩适配（QLoRA，Quantized Low-Rank Adaptation）将冻结底座以低比特存储，计算时反量化，训练仍更新浮点适配器。Adapter Tuning 插入额外模块，Prompt Tuning 学习输入侧软提示向量，Prefix Tuning 学习各层注意力前缀。选择时看显存、适配能力、训练成本和部署方式。

## 深入追问

**追问：QLoRA 是否更新 4-bit 权重？** 不，冻结量化底座，梯度流向 adapter。4 位 NormalFloat（NF4）、双重量化及分页优化器是原论文的重要机制。

**追问：是否一定要 QLoRA？** 小模型和充足显存时普通 LoRA 更简单，量化还需要验证性能及部署兼容性。

## 关联资料

[大模型微调技术](#/doc/k-jev-model-finetuning)
