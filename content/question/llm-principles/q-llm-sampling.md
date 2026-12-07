{"id":"q-llm-sampling","title":"Temperature、Top-K 和 Top-P 如何影响模型输出？Agent 应该如何选参数？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-sampling.md","summary":"区分 logits、概率变换、停止条件与结构化约束。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

区分 logits、概率变换、停止条件与结构化约束。

## 参考回答

Temperature 调整概率分布的尖锐程度，Top-K 限制候选个数，Top-P 按累计概率动态限制候选。工具调用不是把温度设为零就够了，我会先采用模型推荐参数，然后以解析成功率、业务正确率和任务完成率评测；格式用结构化解码及运行时校验保证。

## 深入实现

对 logits [3,2,1]，T=1 的 softmax 约 [0.665,0.245,0.090]，Top-P=0.8 保留前两项，归一化为 [0.731,0.269]。T 越小，分布越集中。T=0 是许多接口对 greedy 的特殊约定；实际候选过滤顺序取决于引擎。Beam search 维护多个候选前缀，会增加状态和计算。

## 追问

**低温能避免幻觉吗？**

不能。它降低部分采样随机性，不保证最可能的 token 符合事实。

**生成到长度上限时怎么办？**

区分 EOS、length、stop、tool call 与解析失败，按业务状态决定续写、重试或报告不完整，不能把截断当成功。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 2 节）。
