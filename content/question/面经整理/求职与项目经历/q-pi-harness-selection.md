{"id":"q-pi-harness-selection","title":"为什么选择基于 Pi 建设 Agent Harness 平台？如果重新选型，你还会这样选择吗？","type":"question","category":"求职与项目经历","date":"2026-12-22","updatedAt":"2026-12-22T02:18:22.000Z","summary":"从 ReAct Loop 与调查场景契合、轻量化的底层可控性、SDK 与扩展接口三个角度说明 Pi 的选型理由，并给出重新选型时的判断。","tags":["求职与项目经历","Agent Harness","技术选型","Pi"],"related":["record-company-b-1","q-agent-harness-research-comparison","q-agent-project-architecture","q-agent-harness-runtime-architecture","q-pred-role-boundary"],"stage":"技术选型","status":"initial","source":"用户提供的某公司 B 一面参考回答 A02","factStatus":"选型理由与重新选型判断为用户本人事实"}

## 考察意图

考察候选人对技术选型是否有真实判断，而不是只复述框架名称：能否把框架的核心机制与业务场景对应起来，说明自己是否理解底层并能在其上二次开发，以及项目实际验证后是否仍坚持该选择。

## 参考回答

我们基于 pi-coding-agent 及其 SDK 进行二次开发，建设面向公司内部业务的通用 Agent Harness 平台。当时的选型主要考虑三个方面：

- **ReAct Loop。** 故障诊断是一个开放式的调查过程，需要 Agent 根据工具返回的结果和已获取的证据，自主决定下一步调查方向。Pi 以模型自主决策为核心的循环执行机制，与我们的业务场景非常契合。
- **轻量化设计。** Pi 提供了模型交互、Agent Loop、工具执行和会话管理等基础能力，整体架构简洁，抽象层次较少，便于我们理解底层运行机制、定位问题和进行二次开发。
- **可扩展性。** Pi 提供了 SDK、事件机制和扩展接口，使我们能够复用基础运行能力，结合业务需求建设任务调度、Refold、Handoff、异常恢复和执行追踪等平台能力。

如果重新选型，在业务需求不变的情况下，我仍然倾向于选择 Pi。经过实际项目的开发和运行验证，它的架构设计和扩展能力能够满足我们建设通用 Agent Harness 平台的需求。
