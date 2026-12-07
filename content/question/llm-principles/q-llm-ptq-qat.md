{"id":"q-llm-ptq-qat","title":"PTQ、QAT 和 QLoRA 有什么区别？如何选择量化方案？","type":"question","related":["k-llm-finetuning-compression"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-ptq-qat.md","summary":"理解训练/部署转换及 GPTQ、AWQ、SmoothQuant 的主要差别。","tags":["大语言模型"],"stage":"技术对比","status":"initial"}

## 考察点

理解训练/部署转换及 GPTQ、AWQ、SmoothQuant 的主要差别。

## 参考回答

PTQ 在训练后直接做量化，可能通过校准数据和层级优化减少误差，不需要常规的梯度微调。QAT 则在训练时加入 fake quant，让模型学习适应目标量化误差，最后再转换为真实低精度产物。QLoRA 不是以恢复部署量化误差为唯一目标，而是通过冻结的 4-bit 基座降低任务微调显存。工程中我会优先做 PTQ 基线，如果业务质量无法满足再考虑更高精度、细粒度或 QAT。

## 深入实现

QAT prepare 阶段插入模拟量化/反量化节点，前向承受误差，反向常用 STE 等近似，convert 后才生成实际量化权重及算子。GPTQ 利用层级重建和二阶信息近似进行权重量化；AWQ 利用激活统计和通道缩放保护重要信息；SmoothQuant 通过等价缩放平衡权重与激活的量化难度，支持 W8A8。方案与部署后端的支持是一体的。

## 追问

**QAT 必须从零训练吗？**

不必须。可以从已有 checkpoint 做量化感知微调，通常比重新预训练更现实。

**GGUF 是一种量化算法吗？**

不是，它是容器格式，可保存多种量化表示；还要确认推理框架支持对应权重类型。

## 关联专题资料

[大模型微调与模型压缩](#/doc/k-llm-finetuning-compression)（第 6.2–6.4 节）。
