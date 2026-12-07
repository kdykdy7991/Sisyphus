{"id":"q-interview-157","title":"MCP 与 A2A 的区别是什么？如何选择？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","updatedAt":"2026-12-07T07:36:27.552Z","summary":"第十批面经整理；补入 A2A 核心概念、Agent Card、Task 生命周期、异步交互与 MCP / A2A 选型。","tags":["工具调用","MCP","A2A","任务契约"],"related":["agent-protocol-interoperability","mcp-integration-design","q-interview-072","agent-architecture-selection"],"stage":"技术对比","status":"initial","source":"本地原稿 K052–K060；Q018、Q024；用户提供的第十批面经审核稿与第 9 章 A2A 截图；A2A Protocol 最新官方文档；Multi-Agent与A2A专题资料包_20261205.zip","factStatus":"通用原理；协议字段以官方最新文档为准；项目实践为验证方案"}

## 参考回答

模型上下文协议（MCP，Model Context Protocol）和 Agent 互操作协议（A2A，Agent2Agent）可以组合使用。MCP 更关注 AI 应用如何标准化地连接工具、数据和 Prompt；A2A 更关注独立 Agent 之间如何发现彼此、委派任务、跟踪执行并交换结果。比如一个研究 Agent 可以通过 MCP 调用搜索工具，也可以通过 A2A 把专业财务分析委派给另一个 Agent。一个负责连接工具，一个负责跨 Agent 协作。

例如查询某台设备的告警，通过 MCP 工具暴露即可；如果另一个团队已经有能独立调查设备故障、长期运行、请求补充信息并返回报告的 Agent，可以考虑 A2A 的任务、消息和 artifact 契约。两者可以组合，也可以使用普通 HTTP API，不应为了协议而增加不必要的 Agent 和开销。

## 深入理解

![工具调用与任务委派](/media/batch10-mcp-a2a.svg)

> **调用工具与委派任务**。左侧 Agent 通过 MCP 请求一个明确能力并获得证据，或通过 A2A 委派一个目标，跟踪远端 Agent 的执行状态和交付产物。
>
> 原创对照图，参考 [A2A 官方的 MCP 对比](https://a2a-protocol.org/latest/topics/a2a-and-mcp/)。

| 维度 | MCP | A2A |
|---|---|---|
| 常见调用单位 | 工具请求、资源访问、提示 | Message、Task、Artifact |
| 能力描述 | 工具名、描述、Schema 等 | Agent Card、skills、认证要求、capabilities |
| 调用方控制 | 通常由 Host 决定上下文与调用 | 被委派 Agent 可自行选择内部步骤 |
| 状态模型 | 更偏单次或由上层管理 | Task 有官方生命周期状态 |
| 典型场景 | 查询、计算、操作接口 | 跨团队异步调查、任务交付 |
| 边界 | 标准化能力接入 | 标准化独立 Agent 互操作 |

不是严格互斥：MCP 工具内部可以启动 Agent，也有任务扩展；A2A 可以直接返回 Message，不必创建长期 Task。A2A 的 skill 是能力描述概念，不必等于基于 SKILL.md 的 Agent Skill。

### 3.1 A2A 解决什么问题？

A2A 的目标是让不同厂商、框架或运行环境中的 Agent 能互操作。它把远端 Agent 当作黑盒：调用方只知道公开契约，不关心内部模型、记忆和工具实现。它不是 Agent 开发框架，也不是内部 sub-agent 或 tool-call 协议的替代品。

官方参与者包括 User、A2A Client 和 A2A Server / Remote Agent。Client 代表用户发起请求；Server 暴露 HTTP endpoint，接收请求并返回状态或结果。

![A2A 核心参与者](/media/a2a-actors-official.png)

> **A2A 的核心参与者**。从左到右，用户提出目标，客户端代表用户发起通信，远端 Agent 接收请求并返回状态或结果。右侧连线展示多个远端 Agent 可参与协作。
>
> 据 [A2A 官方原图与参与者说明](https://a2a-protocol.org/latest/topics/key-concepts/#core-actors-in-a2a-interactions) 整理。

### 3.2 Agent Card 与发现

Agent Card 是 JSON 文档，相当于 Agent 的数字名片。关键字段包括：

- 身份：`name`、`description`、`provider`；
- 服务端点：`url`；
- 能力：`streaming`、`pushNotifications` 等；
- 认证：`schemes`，例如 Bearer、OAuth2；
- 技能：`AgentSkill`，包括 `id`、`name`、`description`、`inputModes`、`outputModes`、`examples`。

常见发现方式三种：well-known URI `/.well-known/agent-card.json`、curated registry、直接配置 / 私有发现。敏感 Agent Card 要加认证和授权，可用 authenticated extended card、双向 TLS（mTLS，mutual TLS）、网络限制或 OAuth 2.0。不要把静态密钥写进 Agent Card。

### 3.3 Message、Task 与任务生命周期

Message 是一次通信轮次，包含 `role` 和若干 `Part`。Part 可以是 `text`、`raw`、`url` 或 `data`，因此 A2A 不绑定单一文本模态。

Task 是有状态工作单元。轻量交互可直接返回 Message；长任务创建 Task，并通过状态推进：

- 中断态：`input-required`、`auth-required`；
- 终态：`completed`、`canceled`、`rejected`、`failed`。

`contextId` 用于把多个 Task 和 Message 放进同一上下文；`taskId` 指向具体任务。Task 到达终态后不可重启，后续 refinement 要在同一 `contextId` 下创建新 Task，并通过 `referenceTaskIds` 指向旧任务。

Artifact 是实际交付物，含 `artifactId`、`name` 和 `parts`。可通过 轮询（polling）、服务器发送事件（SSE，Server-Sent Events）或推送通知（push notification） 获取增量结果和状态。

![A2A 任务生命周期](/media/a2a-task-lifecycle.svg)

> **A2A 的任务生命周期**。根据交互复杂度，可以返回即时消息，也可以创建有状态的任务。沿任务分支往下看，任务可等待输入或授权，并进入完成、取消、拒绝或失败等终态。
>
> 原创流程图，参考 [A2A 官方任务生命周期说明](https://a2a-protocol.org/latest/topics/life-of-a-task/)。

### 3.4 具体契约

MCP 侧 `query_alerts(station_id, range) -> alerts`：输入明确，结果包含证据、错误与权限限制。A2A 侧 `investigate(station_id, incident, objective) -> task`：客户端先发现能力和认证要求，提交任务，按协议版本查询或订阅状态与 artifact；若需要更多信息，走 `input-required` 任务交互，不直接访问对方内部模型上下文。传递业务相关最小上下文，不传全量 Session 或 secrets。

### 3.5 如何选

若服务只是固定查询 / 天气 API，普通函数或 MCP 更简单；若需要自治执行、跨组织独立部署与任务生命周期，则考虑 A2A。若同一平台内部拥有统一运行时，用内部队列 / 函数接口委派往往更省成本。跨系统接口依旧需要认证、授权、幂等、预算、取消和超时；协议不会自动解决这些问题。

## 项目实践

你的 Router V1 对外提供 Task / Operation / Events 等异步 API，MCP 用于工具接入。它体现了任务服务与能力调用的分层，但不能据此宣称实现 A2A 协议。若未来接入 A2A，需要额外核对 Agent Card、协议版本、Task 状态映射、Artifact 交付和认证方式。

## 可能追问

- **Agent 能作为 Tool 吗？** 可以，包装为明确的输入输出；长任务最好返回句柄或采用受控异步契约，并限制子任务预算。
- **A2A 是否会把思考过程传过去？** 不要求共享内部推理或模型状态；通过 Message、Task 状态和 Artifact 交流。
- **天气查询选哪种？** 确定性查询优先工具；若涉及独立旅行调查、多轮补充信息和长期任务，才考虑 A2A。
- **A2A 能替代内部编排吗？** 不能。内部编排关注状态节点、依赖和重试预算；A2A 关注跨系统 Agent 的发现、任务契约和产物交付。
- **A2A 和 Multi-Agent 是一回事吗？** 不是。Multi-Agent 是系统架构，A2A 是跨 Agent 的互操作协议。内部多个 Agent 可以通过 Runtime 消息协作，不一定要暴露成 A2A。

## 参考来源

- [A2A Core Concepts](https://a2a-protocol.org/latest/topics/key-concepts/)
- [A2A Agent Discovery](https://a2a-protocol.org/latest/topics/agent-discovery/)
- [A2A Life of a Task](https://a2a-protocol.org/latest/topics/life-of-a-task/)
- [A2A Protocol 首页](https://google.github.io/A2A/)
- [MCP 规范演进](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
