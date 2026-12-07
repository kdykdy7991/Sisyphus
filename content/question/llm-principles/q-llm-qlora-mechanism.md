{"id":"q-llm-qlora-mechanism","title":"QLoRA 和 LoRA 有什么区别？4-bit 模型为什么还能反向传播？","type":"question","related":["k-llm-finetuning-compression"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-qlora-mechanism.md","summary":"区分低精度存储、计算精度、梯度对象及 QLoRA 三项技术。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

区分低精度存储、计算精度、梯度对象及 QLoRA 三项技术。

## 参考回答

普通 LoRA 虽然冻结了基座，但通常仍保存一份 BF16 或 FP16 的基座权重。QLoRA 在这个基础上，把冻结权重以 4-bit 形式存储，计算时通过反量化或融合算子使用较高精度参与前向和反向，真正更新的是浮点 adapter，而不是 4-bit 基座。原论文进一步使用 NF4、double quantization 和 paged optimizers 减少权重及训练峰值开销。

## 深入实现

NF4 是针对近似正态权重分布设计的非均匀码本；双重量化压缩分块 scale 等常数；分页优化器缓解 optimizer 状态相关的显存峰值。对冻结 W，反传可以用 W 的反量化表示计算输入梯度，而无需对存储的 4-bit 码计算参数更新。实际训练依赖内核、激活和框架支持，不能仅按 0.5 字节/参数判断能否跑通。

## 追问

**QLoRA 就是 QAT 吗？**

不是。QLoRA 的重点是冻结低位宽基座、更新 adapter；QAT 在可训练参数的前向中模拟部署量化误差，并在训练后转换到目标格式。两者可组合，但不能互换概念。

**65B 能否在任意 48GB 卡上微调？**

论文只证明其具体配置可行。实际模型、上下文、micro batch、checkpointing、内核和状态管理都会改变峰值与速度。

## 关联专题资料

[大模型微调与模型压缩](#/doc/k-llm-finetuning-compression)（第 3 节）。
