{"id":"q-mcp-role","title":"MCP 解决什么问题？Host、Client、Server 如何协作？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：MCP 解决什么问题？Host、Client、Server 如何协作？","tags":["MCP","工具接入"],"related":["mcp-tool-discovery","tool-call-lifecycle","mcp-protocol-server-practice","mcp-evolution-and-alternatives"],"stage":"基础定义","status":"initial","factStatus":"通用原理","source":"原问答 Q018，K025/K026；用户提供的第十批面经审核稿","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答
模型上下文协议（MCP，Model Context Protocol）是标准化 AI 应用与外部能力交互的协议，避免每个 Agent 为每种服务重复实现一套私有适配。宿主（Host）承载模型和交互流程，管理权限、上下文及客户端（Client）；Client 负责与特定 MCP Server 进行协议通信；服务端（Server）暴露工具、资源、提示等能力并连接底层业务服务。模型不需要理解 MCP 的传输细节，也不会直接连接 MCP Server。

在我的平台里，先由运行时连接已注册的 MCP 服务并获取工具定义，将被允许的工具转换成模型 API 的 Function Calling schema。模型输出结构化工具调用后，Harness 将名称映射到实际 Server 和工具，做参数校验、凭据注入，再通过 Client 发起 tools/call。结果被转成模型对应的工具结果消息，进入下一轮推理，直到完成或触发停止条件。

## 深入理解
![Host、Client、Server 与模型的调用时序](/media/batch10-mcp-sequence.svg)

> **模型调用与 MCP 请求的对应关系**。顺着返回路径看，MCP 客户端用请求 ID 42 对应服务端结果，宿主再用模型调用 ID `c17` 把结果交给模型。两套 ID 分别在各自的协议里关联请求和结果。
>
> 原创时序图，参考 [MCP 官方工具执行示例](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture#understanding-the-tool-execution-request)。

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

### 补充回答：MCP 解决什么问题？Host、Client、Server 如何协作？

**考察重点**

- 是否理解 MCP 的核心价值，而不是只会背三个组件名称；
- 是否清楚模型、Host、Client、Server 的职责边界；
- 是否知道 MCP 如何降低外部能力接入成本。

**面试回答**

MCP 是一个标准化协议，主要解决大语言模型（LLM，Large Language Model）应用接入外部工具和数据时，各家应用需要重复开发适配、工具描述和调用方式不统一的问题。它定义了
Host、Client、Server
的协作方式，以及工具、资源、提示模板等能力的发现和调用协议。

Host 是承载模型和 Agent 逻辑的应用；Client 位于 Host 内部，负责和 MCP
Server 通信；Server 则把外部业务能力封装成 MCP 能力提供出来。一个 Host
可以管理多个 Client，连接多个 Server。模型并不直接连接 Server，而是由
Host 根据模型的调用意图，通过 Client 发起 MCP 请求。

MCP 的价值是统一接入和复用，不负责模型推理、Agent
任务规划，也不自动保证工具执行安全。

**深入理解**

一次工具调用的关键链路是：

1.  Client 获取 Server 提供的工具目录；
2.  Host 决定向模型暴露哪些工具；
3.  模型生成工具调用意图和参数；
4.  Host 将调用映射为 MCP `tools/call`；
5.  Server 校验参数、权限并执行；
6.  结果返回 Host，Host 再交给模型继续处理。

**可能追问**

- 一个 Host 能连接多个 MCP Server 吗？

  可以。Host 可以管理多个 MCP Client，分别连接不同
  Server。这样不同业务系统可以独立封装和部署。

- MCP Server 只能提供工具吗？

  不是。核心能力还包括 Tools、Resources 和 Prompts。Tools
  偏向可执行操作，Resources 提供上下文或数据，Prompts
  提供可复用的提示模板。

- MCP 会不会自动保证 Server 的安全？

  不会。协议提供标准化通信机制，但身份认证、权限校验、输入输出治理、执行隔离和用户确认仍需具体实现。

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)

### 补充回答：谈一谈你对 MCP 的理解？MCP 是为了解决什么问题提出的？

**考察重点**

- 是否理解 MCP 的起源和核心价值；
- 是否能从“统一接入”进一步讲到使用效率和工程治理；
- 是否关注 MCP 生态在工具搜索、程序化执行和长任务方面的发展；
- 是否能避免把新技术说成对 MCP 的彻底淘汰。

**面试回答（建议口述）**

我理解 MCP 是一个面向 AI 应用的标准化上下文和工具接入协议，主要解决不同
Agent
应用接入外部工具和数据时，接口格式、工具描述和调用方式不统一的问题。

在 MCP 之前，如果一个 Agent 要接入
GitHub、数据库、工单系统等外部能力，往往需要针对每个应用分别开发适配。MCP
通过 Host、Client、Server
的架构，把工具、资源和提示模板等能力标准化，不同兼容应用可以复用同一套
MCP Server，降低接入和维护成本。

但 MCP
解决的是“怎么统一接入”，并不意味着工具接入后就一定高效。随着工具数量和任务复杂度增加，又出现了几个问题：第一，工具定义太多会占用上下文，也增加选择难度；第二，复杂任务中每一步都通过模型发起工具调用，会增加模型往返和中间数据；第三，长时间任务需要更完善的状态管理；第四，后台
Agent 和子 Agent 的身份及权限委托越来越重要。

针对这些问题，现在有几类互补方案：Tool Search 按需发现和加载工具；Code
Mode 让模型生成程序化流程，再由受控环境执行；Agent Skills
把任务方法、脚本和资料封装起来；MCP
自身也在向长任务、渐进式发现和身份权限治理方向演进。

所以我认为 MCP 并没有因为 Skills 或 Code Mode
出现就失去价值。它仍然是外部能力接入的重要基础，变化更多发生在接入之后如何更高效、更安全地使用这些能力。

**深入理解**

这道题最好把四个层次讲清楚：

| 层次     | 关键问题                         | 对应技术     |
|----------|----------------------------------|--------------|
| 能力接入 | 外部系统如何被统一连接和调用     | MCP          |
| 能力发现 | 当前任务需要哪些工具             | Tool Search  |
| 任务方法 | 当前任务应该按什么步骤和规则完成 | Agent Skills |
| 执行组织 | 多个确定性操作如何批量组合执行   | Code Mode    |

如果任务很长，还要考虑 Tasks 扩展；如果 Agent 代表用户或委托子 Agent
执行，还要考虑身份和权限治理。

**可能追问**

- MCP 最初为什么不直接使用 Function Calling？

  Function Calling
  是模型表达工具调用意图的机制，但不同应用仍需自己维护工具定义、路由和执行适配。MCP
  提供的是更统一的外部能力接入协议，两者可以配合，不是简单的替代关系。

- MCP 的核心价值是不是减少 Token？

  不是。核心价值是标准化接入和复用。工具定义占用上下文是规模扩大后的问题，Tool
  Search、缓存和渐进式发现才是针对这一问题的优化方式。

- 如果现在从零搭建一个 Agent，还需要 MCP 吗？

  不一定所有场景都需要。如果只有少量内部函数，直接函数调用更简单；如果要让多个
  Agent 或应用复用外部业务能力，或者需要独立部署和治理，MCP
  的价值就更明显。

专题资料：[MCP 的技术演进与替代调用方式](#/doc/mcp-evolution-and-alternatives)
