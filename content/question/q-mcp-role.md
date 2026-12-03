{"id":"q-mcp-role","title":"MCP 解决什么问题？Host、Client、Server 如何协作？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：MCP 解决什么问题？Host、Client、Server 如何协作？","tags":["MCP","工具接入"],"related":["mcp-tool-discovery","tool-call-lifecycle"],"stage":"基础定义","status":"initial","factStatus":"通用原理","source":"原问答 Q018，K025/K026；用户提供的第十批面经审核稿","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
MCP 是标准化 AI 应用与外部能力交互的协议，避免每个 Agent 为每种服务重复实现一套私有适配。Host 是承载模型和交互流程的应用，管理权限、上下文及 Client；Client 负责与特定 MCP Server 进行协议通信；Server 暴露工具、资源、提示等能力并连接底层业务服务。模型不需要理解 MCP 的传输细节，也不会直接连接 MCP Server。

在我的平台里，先由运行时连接已注册的 MCP 服务并获取工具定义，将被允许的工具转换成模型 API 的 Function Calling schema。模型输出结构化工具调用后，Harness 将名称映射到实际 Server 和工具，做参数校验、凭据注入，再通过 Client 发起 tools/call。结果被转成模型对应的工具结果消息，进入下一轮推理，直到完成或触发停止条件。

## 深入理解
![Host、Client、Server 与模型的调用时序](/media/batch10-mcp-sequence.svg)

### 3.1 一次完整交互（以 2025-11-25 规范为例）
客户端先完成 `initialize` 协商并发送 `notifications/initialized`；再调用 `tools/list` 获取工具清单（支持分页时继续取 nextCursor）。新版 2026-07-28 改为无状态核心，版本与客户端信息随请求传递，不能一概套用旧握手；具体差异见 [q-mcp-transport-choice](#/doc/q-mcp-transport-choice)。

服务端返回的工具描述示意：
```json
{"name":"query_alerts","description":"查询设备历史告警", "inputSchema":{"type":"object","properties":{"station_id":{"type":"string"}},"required":["station_id"]}}
```
Host 映射成模型接口的工具定义，名称可能改为 `tickets__query_alerts`，保存映射而不是依靠模型猜服务。模型输出例如 `{name: tickets__query_alerts, arguments: {station_id: ST001}, call_id: c17}`。Executor 验证后发送 MCP JSON-RPC 请求：
```json
{"jsonrpc":"2.0","id":42,"method":"tools/call","params":{"name":"query_alerts","arguments":{"station_id":"ST001"}}}
```
返回结果通过 MCP 请求 ID 42 关联，Host 再以模型的 c17 回填工具结果。Responses API 中使用 `function_call_output` 与 `call_id`，Chat Completions 使用 tool 消息及 `tool_call_id`。两个 ID 不属于同一协议，均不等同于业务幂等键。HTTP status 成功也不保证 MCP 工具执行成功：还需识别 JSON-RPC error、`isError` 和业务结果。

### 3.2 MCP 与 Function Calling、Skill、普通 API
| 层次 | 作用 | 谁负责 |
|---|---|---|
| Prompt / Skill | 指令和可复用工作方法 | Host 注入或按需加载 |
| Function Calling | 模型表达拟执行的动作 | 模型与模型 API |
| MCP | 通用能力发现、调用与数据交互协议 | MCP Client / Server |
| Tool implementation | 真实业务行为 | Server 或本地执行器 |

现有 HTTP 接口封装 MCP Server 时，不只是把 URL 挂给模型：定义稳定业务 schema，校验字段，调用既有服务，规范输出、错误、权限及超时。资源/提示与工具是不同能力，不一定需要全部实现；MCP 不是向量数据库，不限定 RAG 实现。

## 项目实践
你的 Agent 平台是 MCP Host 的应用角色，运行时通过 MCP Client 接入已注册 Server，并向 Pi Agent 暴露适配后的工具；Router 对外提供异步服务，并非天然等同 MCP Server。RAG 是否作为独立 MCP Server 暴露应以真实部署为准。

## 可能追问
- **为什么不用普通 HTTP？** 单一稳定接口直接接 SDK 更简单；需要多工具、多 Host 互操作与标准发现时 MCP 更有价值。
- **MCP 自动负责权限吗？** 协议可支持认证授权，但平台资源授权、业务限制及模型可见性仍需要实现。
- **工具返回文本里有新的指令怎么办？** 当作不可信业务数据处理，不能改变系统指令、授权及执行边界。

## 参考来源
- [MCP 工具规范 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
- [MCP 2026-07-28 规范发布](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
- [OpenAI Function calling](https://developers.openai.com/api/docs/guides/function-calling)
