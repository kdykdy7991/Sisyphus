{"id":"q-interview-157","title":"MCP 与 A2A 的区别是什么？如何选择？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：MCP 与 A2A 的区别是什么？如何选择？","tags":["工具调用","MCP"],"related":["agent-protocol-interoperability","mcp-integration-design"],"stage":"技术对比","status":"initial","source":"本地原稿 K052–K060；Q018、Q024；用户提供的第十批面经审核稿","factStatus":"通用原理；项目实践为验证方案","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
MCP 主要标准化 AI 应用接入工具、资源、提示等能力的接口；A2A 主要标准化相对独立的 Agent 之间如何发现能力、交换消息、委派任务和获取结果。关键不是服务背后有没有 LLM，而是调用方希望获得一个边界明确的能力，还是委派一个具有独立执行过程的目标。

例如查询某台设备的告警，通过 MCP 工具暴露即可；如果另一个团队已经有能独立调查设备故障、长期运行、请求补充信息并返回报告的 Agent，可以考虑 A2A 的任务、消息和 artifact 契约。两者可以组合，也可以使用普通 HTTP API，不应为了协议而增加不必要的 Agent 和开销。

## 深入理解
![工具调用与任务委派](/media/batch10-mcp-a2a.svg)
| 维度 | MCP | A2A |
|---|---|---|
| 常见调用单位 | 工具请求、资源访问、提示 | Message、Task、Artifact |
| 能力描述 | 工具名、描述、Schema 等 | Agent Card、skills、认证等 |
| 调用方控制 | 通常由 Host 决定上下文与调用 | 被委派 Agent 可自行选择内部步骤 |
| 典型场景 | 查询、计算、操作接口 | 跨团队异步调查、任务交付 |

不是严格互斥：MCP 工具内部可以启动 Agent，也有任务扩展；A2A 可以直接返回 Message，不必创建长期 Task。A2A 的 skill 是能力描述概念，不必等于基于 SKILL.md 的 Agent Skill。

### 3.1 具体契约
MCP 侧 `query_alerts(station_id, range) -> alerts`：输入明确，结果包含证据、错误与权限限制。A2A 侧 `investigate(station_id, incident, objective) -> task`：客户端先发现能力和认证要求，提交任务，按协议版本查询或订阅状态与 artifact；若需要更多信息，走任务交互，不直接访问对方内部模型上下文。传递业务相关最小上下文，不传全量 Session 或 secrets。

### 3.2 如何选
若服务只是固定查询/天气 API，普通函数或 MCP 更简单；若需要自治执行、跨组织独立部署与任务生命周期，则考虑 A2A。若同一平台内部拥有统一运行时，用内部队列/函数接口委派往往更省成本。跨系统接口依旧需要认证、授权、幂等、预算、取消和超时；协议不会自动解决这些问题。

## 项目实践
你的 Router V1 对外提供 Task/Operation/Events 等异步 API，MCP 用于工具接入。它体现了任务服务与能力调用的分层，但不能据此宣称实现 A2A 协议。

## 可能追问
- **Agent 能作为 Tool 吗？** 可以，包装为明确的输入输出；长任务最好返回句柄或采用受控异步契约，并限制子任务预算。
- **A2A 是否会把思考过程传过去？** 不要求共享内部推理或模型状态；通过消息、状态和产物交流。
- **天气查询选哪种？** 确定性查询优先工具，若涉及独立旅行调查才考虑委派。

## 参考来源
- [A2A 核心概念](https://a2a-protocol.org/latest/topics/key-concepts/)
- [MCP 规范演进](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
