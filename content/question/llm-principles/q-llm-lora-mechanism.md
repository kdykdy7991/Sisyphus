{"id":"q-llm-lora-mechanism","title":"LoRA 为什么只训练少量参数就能微调模型？具体是怎么实现的？","type":"question","related":["k-llm-finetuning-compression"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-lora-mechanism.md","summary":"从矩阵形状、梯度传播、部署合并解释 PEFT。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

从矩阵形状、梯度传播、部署合并解释 PEFT。

## 参考回答

LoRA 的核心不是把原模型做低秩分解，而是假设适配新任务所需的权重变化可以用低秩矩阵近似。它冻结原来的 W，在选定的线性层旁边增加 A、B 两个小矩阵，前向输出等于原线性层输出加上缩放后的 BAx。训练只更新 A 和 B，因此不需要为基座权重保存梯度和优化器状态。

## 深入实现

W 的形状是 d_out×d_in，A 为 r×d_in，B 为 d_out×r，因此新增 r(d_in+d_out) 个参数。以一个 4096×4096 矩阵、r=16 为例，新增 131,072 个参数；32 层每层 Q、V 各一份是 8,388,608 个，约占 7B 的 0.12%。不能用这个值套所有架构：GQA 下 K/V 维度可能不同。标准初始化常使 B=0、A 随机，所以初始输出不变；冻结 W 不阻断输入梯度，前向、反向及激活开销仍存在。

## 追问

**r、alpha 和 target_modules 怎么选？**

r 控制低秩更新容量；alpha/r 控制标准 LoRA 更新缩放；target_modules 决定适配位置。用验证集对照适配范围、学习率和 rank，检查实际权重形状。

**LoRA 会增加推理开销吗？**

动态 adapter 可能增加分支计算与调度开销；标准 LoRA 在兼容浮点基座合并后可以消除额外分支，但量化合并可能需要反量化与再量化。

## 关联专题资料

[大模型微调与模型压缩](#/doc/k-llm-finetuning-compression)（第 2 节）。
