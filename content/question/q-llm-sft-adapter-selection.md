{"id":"q-llm-sft-adapter-selection","title":"如何在全参数微调、LoRA、Prompt Tuning 和其他参数高效适配方法之间选型？","type":"question","category":"训练与微调","date":"2026-12-02","summary":"从需要学习的行为、参数预算和上线复杂度选适配方式。","tags":[],"related":["llm-training-decision","lora"],"stage":"技术选型","status":"needs-research","source":"本地技术与面试问答原稿 Q088–Q091；K169–K173","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:32:55.000Z"}

## 参考回答

全参更新范围最大，显存与存储成本也高。LoRA 冻结主体，在目标层加入低秩更新，秩、缩放和目标层决定容量与成本。Prompt Tuning 学的是连续提示向量，区别于手工改写文本指令。先固定训练数据和未训练基线，按目标任务比较质量、开销和是否损害通用能力。项目回答要给出题集划分、训练版本和实测结果；没有证据就只说明拟采用的方案。

延伸阅读：[配套资料](#/doc/llm-training-decision)、[配套资料](#/doc/lora)。
