{"id":"q-agent-eval-judge","title":"如何验证 LLM-as-a-Judge 的可靠性？何时可以用其评分作为 Agent 发布依据？","type":"question","category":"评测与可观测性","date":"2026-12-02","summary":"用专家盲评与独立留出样本检查评分器。","tags":["Agent 评测"],"related":["agent-eval-dataset-judge"],"stage":"实验评测","source":"本地面试问答与技术知识原稿 Q216、Q222；K301","status":"needs-research","factStatus":"通用原理","updatedAt":"2026-12-03T08:32:55.000Z"}

## 参考回答

先公开分档锚点，把根因、证据和处置分开，确定性事实用规则。再让专家与 Judge 独立盲评，重点比较严重错误漏判、逐项混淆、分场景误差和不可评比例。两两比较时交换顺序，控制来源泄露。

固定量规和裁判版本，改动后在未参与调参的样本复测。只有输出格式正确、平均分接近或相关系数高都不足以支撑门禁。

详见[配套文章](#/doc/agent-eval-dataset-judge)。
