{"id":"q-mcp-transport-choice","title":"stdio、SSE、Streamable HTTP 有什么区别？如何处理协议版本兼容？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：stdio、SSE、Streamable HTTP 有什么区别？如何处理协议版本兼容？","tags":["MCP","工具接入"],"related":["mcp-transport-versioning","mcp-protocol-server-practice"],"stage":"技术选型","status":"initial","factStatus":"通用原理","source":"K027/K028，外部面经 10 第 132 题、12 第 155 题\nraw_result3 面经出现频次：1 份面经，1 处原问\n12_字节跳动抖音.md:17，原条目 155。\n　MCP有本地模式和远程模式，他们有一些什么区别，开发的时候如何选择？；用户提供的第十批面经审核稿","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答
标准输入输出（stdio，standard input/output）通常适合由 Host 启动本地子进程，通过标准输入输出交换以 JSON 表达的远程过程调用消息（JSON-RPC），部署简单但需要管理依赖、进程和权限。传统 HTTP+SSE 传输使用服务器发送事件（SSE，Server-Sent Events）接收服务端消息、HTTP POST 发送请求；后续 Streamable HTTP 通过模型上下文协议（MCP，Model Context Protocol）的统一端点 处理请求，响应可以是 JSON 或 SSE 流，适合远程共享服务、统一认证和独立部署。

选择不是看 SSE 是否更快，而是看部署拓扑、身份管理、并发、生命周期和协议兼容。还要区分 2025 年的初始化握手与 2026 年 7 月 28 日新版无状态核心，不能只判断软件开发工具包（SDK，Software Development Kit）的版本号相同就认为兼容。通过版本协商、实际能力检测和契约测试确认，再在适配层统一调用。

## 深入理解
![三种传输方式对比](/media/batch10-mcp-transport.svg)

> **本地与远程 MCP 的传输方式**。前两行分别展示本地进程的标准输入输出、旧版远程传输的独立事件流与 POST。最后一行是 Streamable HTTP 的统一端点，仍可用 SSE 作为响应格式。
>
> 原创对照图，参考 [MCP 官方传输规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)。

| 方式 | 通信机制 | 适用情形 | 注意事项 |
|---|---|---|---|
| stdio | stdin/stdout JSON-RPC，通常按行分隔 | 本机工具、离线服务 | stdout 留给协议，日志走 stderr，最小环境与进程回收 |
| 旧 HTTP+SSE | GET SSE 流与 POST endpoint | 旧版远程 MCP 服务 | 兼容旧端点与连接管理 |
| Streamable HTTP | 统一 endpoint，POST，按版本及能力使用 SSE 等 | 远程服务、多调用方 | 认证、Origin 验证、超时、代理和版本适配 |

SSE 是服务端向客户端推送事件的 HTTP 流式机制；Streamable HTTP 也可以使用 SSE，不能说新版完全删除 SSE。网络部署不一定是公网，内网 HTTP 服务也适合独立运行。

### 3.1 版本差异（明确协议修订）
| 维度 | 2025-11-25 等历史版 | 2026-07-28 |
|---|---|---|
| 生命周期 | initialize/initialized 协商、能力声明 | 无状态协议核心、每请求携带相关元信息 |
| HTTP 状态 | 可有 session ID、服务端会话 | 核心不依赖隐式 session；跨调用状态可用显式句柄 |
| 列表变更 | list_changed 通知（支持时） | subscriptions/listen 订阅机制 |
| 网关路由 | 通常解析请求体 | 新版支持 Mcp-Method / Mcp-Name 等 HTTP 请求头 |

具体 SDK 负责 wire-level 兼容，不能直接复制旧版代码到新版并假定成功。版本与能力都要验证。新版无状态并不等于业务状态消失，复杂任务仍可由服务端持久化或通过扩展处理。

### 3.2 本地 Server 如何保证可运行
注册时固定可执行文件绝对路径、参数数组、工作目录、最小环境变量、依赖版本和资源限制。离线部署提前准备依赖包；禁止将不可信字符串拼接 shell。启动后进行协议探测、工具发现及安全只读健康测试；stdout 污染、进程退出、子进程泄漏分别有明确处理。远程服务需验证 TLS、认证、超时、网络访问范围及协议版本。

### 3.3 兼容流程
![接入兼容测试流程](/media/batch10-mcp-compat.svg)

> **MCP 接入的兼容性检查**。沿上方流程先识别传输和协议版本，再验证所需能力及调用契约。下方两条分支分别处理认证失败和能力缺失。
>
> 原创流程图，参考 [MCP 官方 Streamable HTTP 向后兼容说明](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http#backward-compatibility)。

先识别 endpoint/transport，使用支持双方协议修订的 SDK，执行对应协商/探测；检验工具发现、分页、输入 schema 和结果类型，测试通知/订阅、取消和错误语义是否符合需要。认证失败应直接处理，不应自动降级为旧版绕过认证。无共同版本或必需能力缺失时拒绝接入或通过受控适配服务转换。做 contract tests：真实只读工具、失败请求、异常 schema、并发和断连。

## 项目实践
平台是离线内网单机部署，stdio 适合本地依赖工具，远程 HTTP 适合已部署业务服务。具体已注册 Server 的传输和 SDK 版本应以项目配置回答；不宣称已支持 2026 新版。

## 可能追问
- **stdio 一定只能一人用？** 不一定；可由平台管理进程或连接池，但共享身份、隔离和并发能力要自行控制。
- **SDK 版本不同能不能接入？** 看共同协议修订与必需能力，而非包版本相同。
- **HTTP 断线如何恢复？** 依据协议修订、服务端支持及任务句柄/持久状态恢复；写操作不能因为断线盲重试。

## 参考来源
- [MCP Transports 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)
- [MCP 2026-07-28 规范发布](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
- [MCP TypeScript SDK 协议版本](https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions)
- [MCP Go SDK 生命周期](https://go.sdk.modelcontextprotocol.io/protocol/)

### 补充回答：stdio、SSE、Streamable HTTP 有什么区别？协议版本如何兼容？

**考察重点**

- 是否知道 SSE 和 Streamable HTTP 的历史关系；
- 是否能讲清 2025 与 2026 规范的关键变化；
- 是否能避免把“无状态”和“SSE 消失”混为一谈。

**面试回答**

stdio 主要用于本地 MCP Server，由 Client 启动子进程，通过 stdin/stdout
传输 JSON-RPC 消息。旧版远程 MCP 曾采用 HTTP+SSE，客户端通过 POST
发送请求，服务端通过独立 SSE 通道推送消息。

2025-03-26 引入 Streamable HTTP，使用统一的 MCP HTTP Endpoint，Client
通过 POST 发送请求，Server 可以返回 JSON，也可以返回 SSE
流。它取代了旧版 HTTP+SSE 传输方式。

2026-07-28 规范又进一步移除了协议级会话和 `initialize`
握手，每个请求携带自己的版本、客户端身份和能力元数据；Streamable HTTP
也移除了独立 GET 事件流端点。但 SSE
仍然可以用于请求级流式响应和订阅通知。

所以现在不能简单说“SSE 已经完全被移除”，也不能把 2025 年引入 Streamable
HTTP 和 2026 年的无状态协议改造当成同一次更新。

**深入理解：版本差异**

| 版本              | 生命周期                                                               |
|-------------------|------------------------------------------------------------------------|
| 2025-11-25 及以前 | 通过 `initialize` 握手建立连接级会话                                   |
| 2026-07-28 及以后 | 每个请求携带协议版本和能力元数据，不再依赖 initialize 和协议级 session |

要兼容两代协议，Client/Server
需要实现版本探测、协商或回退机制。实际开发中还要确认使用的 SDK
版本是否支持对应协议版本，不能只看包名或 API 名称。

**可能追问**

- stdio 的 stdout 能不能输出日志？

  不应该。stdout 是 MCP 消息通道，必须保持协议消息格式；普通日志应输出到
  stderr，否则会干扰 Client 解析。

- Streamable HTTP 还使用 SSE 吗？

  使用，但用途和旧版 HTTP+SSE 不同。当前规范下，SSE
  可以承载某个请求的流式响应，也可以用于订阅通知；它不再是旧版那种独立
  GET 事件流传输架构。

- 2026 版为什么要移除会话？

  主要是降低服务端会话管理和长连接依赖，让请求更容易被任意服务实例处理，便于负载均衡和横向扩展。应用仍可通过显式业务
  ID 管理跨调用状态。

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)
