{"id":"q-llm-training-vram-estimate","title":"估算 7B 模型做 SFT 或偏好训练的显存时，该如何拆账？","type":"question","category":"训练与微调","date":"2026-12-02","summary":"分别预算权重、梯度、优化器、激活和在线生成。","tags":[],"related":["llm-training-decision"],"stage":"性能影响","status":"initial","source":"本地技术与面试问答原稿 Q080、Q081；K153–K157","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

7B 的半精度裸权重约 14 GB。全参训练还要算梯度、优化器状态、有些实现中的主权重、激活和工作区；LoRA 冻结基座，但基座加载和激活仍占显存。在线强化学习再核对采样模型、参考模型或奖励模型是否同时驻留，生成长度和批量会影响峰值。应明确数值精度、分片和重计算配置，用同长度小批次实际测峰值，不能从参数量直接报一个固定显存值。

延伸阅读：[配套资料](#/doc/llm-training-decision)。
