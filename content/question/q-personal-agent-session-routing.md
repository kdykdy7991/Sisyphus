{"id":"q-personal-agent-session-routing","title":"做过类似 Personal Agent 或持续聊天的客服 Agent 吗？过程中有什么问题？","type":"question","category":"Agent 工程","date":"2026-12-23","updatedAt":"2026-12-23T07:27:49.000Z","summary":"从早期未上线的客服 Agent 实践出发，引出服务化 Agent 的请求路由与 Session 管理问题，以及平台统一接口路由层引入 Task/Operation 两层抽象的设计。","tags":["Agent Harness","Personal Agent","客服 Agent","请求路由","Session 管理"],"related":["record-company-a-1","q-task-session-decoupling","q-agent-project-architecture","q-agent-harness-runtime-architecture","q-ctx-handoff"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答","factStatus":"早期客服 Agent 实践与接口路由层设计均为用户本人项目事实"}

## 考察意图

按实际经历 → 共性问题 → 具体场景 → 架构设计组织回答：从早期客服 Agent 的实践出发，引出服务型 Agent 普遍需要解决的请求路由与 Session 管理问题，再介绍平台接口路由层的设计。

## 参考回答

我们早期尝试过公司内部的客服 Agent，但最终没有正式上线。

当时遇到的一个比较典型的问题是 Agent 服务化之后的请求路由和 Session 管理，这也是服务型 Agent 普遍需要考虑的问题。

例如，业务方通过 API 发来一个请求，平台需要判断：

- 这是一个新任务，还是已有任务的后续请求？
- 应该创建新的 Session，还是复用已有的 Session？
- 如果创建新的 Session，如何继承之前的任务状态和上下文？

如果直接将底层 Session 暴露给业务方，这些管理逻辑就需要由各业务方自行承担，也会增加业务系统与 Agent Runtime 的耦合。

因此，在后续 Agent 平台的设计中，我们增加了统一的接口路由层，引入 Task 和 Operation 两层抽象，将业务任务、单次请求与底层 Session 解耦。

业务方只需要通过 Task ID 标识业务任务，Session 的创建、复用以及上下文衔接由平台统一管理。
