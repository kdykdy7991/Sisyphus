{"id":"q-agent-workflow-boundary","title":"如何说明系统为什么用 Agent，以及哪些环节仍用规则？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用真实任务的分支和可观测收益证明自主决策的必要性。","tags":[],"related":["agent-architecture-selection"],"stage":"架构质疑","status":"initial","source":"本地技术与面试问答原稿 Q047–Q049、Q051–Q053；K101–K115","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先画出固定步骤：输入校验、确定性规则和提交可写成流程。只有缺信息时要判断下一步查什么、不同证据触发不同路径时才放入有界 Agent 循环。用一条分支变化的任务证明自主性，并用规则或单 Agent 当基线，比较任务通过、延迟、成本和人工接管。若收益不足则保留更简单路径。具体项目答法需列出已实测的真实链路，不能把设想当已实现。

延伸阅读：[配套资料](#/doc/agent-architecture-selection)。
