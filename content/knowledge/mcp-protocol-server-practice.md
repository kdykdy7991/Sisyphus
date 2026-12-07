{"id":"mcp-protocol-server-practice","title":"MCP：协议原理与 Server 工程实践","type":"knowledge","category":"MCP","date":"2026-12-04","summary":"MCP 的架构、Function Calling、传输与 Server 工程实践。","tags":["MCP"],"related":["mcp-evolution-and-alternatives","q-mcp-role","q-mcp-vs-function-calling","q-mcp-tool-refresh","q-mcp-local-vs-remote","q-mcp-transport-choice","q-mcp-server-tool-design","q-agent-mcp-credential-scope"],"updatedAt":"2026-12-07T07:36:27.552Z"}
## 导读

本文介绍模型上下文协议（MCP，Model Context Protocol）的架构、模型函数调用（Function Calling）、服务端部署、传输协议与工具接口设计。协议版本以文末官方资料为准。

## 一、先建立整体认知：MCP 解决什么问题

MCP 是一个开放的标准化协议，用来连接大语言模型（LLM，Large Language Model）应用与外部数据源、工具和上下文能力。

它要解决的核心问题不是“让模型学会调用函数”，而是**让不同 AI
应用能够以统一方式发现、理解并调用外部能力**。

没有统一协议时，每个 AI 应用都可能需要为
GitHub、数据库、工单系统、文件系统等服务单独开发适配层。不同应用的工具描述、参数格式、调用流程和结果格式也可能不同，接入和维护成本会随应用数量与外部系统数量增长。

MCP 将这类集成抽象为标准化的 Client–Server 通信：

- 外部系统把能力封装为 MCP Server。
- AI 应用通过 MCP Client 连接 Server。
- Host 负责模型交互、上下文组织、工具授权和用户交互。
- Server 以统一协议暴露工具、资源和提示模板。

因此，MCP 的价值主要是**标准化接入、能力发现和跨应用复用**，而不是替
Agent 完成任务规划，也不是保证每一次工具调用都高效或安全。

### MCP 不负责什么

MCP 本身不是：

- 一个 LLM 或 Agent 模型；
- 一个完整的 Agent 工作流编排框架；
- 一个工具执行沙箱；
- 一个自动授予业务数据权限的身份系统；
- Function Calling 的替代品。

MCP
规定双方如何交换消息和能力信息；具体由谁决定调用什么工具、是否需要用户确认、工具运行在哪里、工具是否有权限访问数据，仍然取决于
Host、Client、Server 和外围平台的实现。

## 二、Host、Client、Server 如何协作

MCP 采用宿主（Host）、客户端（Client）和服务端（Server）的分层架构。客户端与服务端按 JSON-RPC 2.0 交换消息，即用 JSON 表达远程过程调用（RPC，Remote Procedure Call）的请求、响应和通知。

| 组件   | 所在位置       | 核心职责                                                               |
|--------|----------------|------------------------------------------------------------------------|
| Host   | AI 应用        | 承载模型与 Agent 运行逻辑，管理会话、上下文、用户交互和工具策略        |
| Client | Host 内部      | 与某个 MCP Server 建立连接，处理协议消息、能力发现、请求发送和结果接收 |
| Server | 外部能力提供方 | 暴露 Tools、Resources、Prompts 等能力，并在收到请求后执行相应逻辑      |

一个 Host 可以管理多个 MCP Client，连接多个 MCP Server。通常每个 Client
负责与一个 Server 的协议通信。

![MCP Host–Client–Server 架构](/media/mcp-host-client-server.svg)

> **MCP 宿主、客户端与服务端**。左侧宿主创建并管理多个客户端。图中 A、B 两条连线各自对应一个服务端。模型的调用意图先交给宿主，再由对应的客户端发送协议请求。
>
> 原创架构图，参考 [MCP 官方架构概览](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture#participants)。

### 一次典型工具调用的过程

1.  Host 中的 MCP Client 与 Server 建立通信。
2.  Client 获取 Server 当前提供的能力，例如通过 `tools/list`
    获取工具目录。
3.  Host
    根据自身策略，将可用工具信息提供给模型；不一定要把所有工具都暴露给模型。
4.  模型根据任务决定是否调用某个工具，并生成结构化参数。
5.  Host 接收模型的工具调用意图，由对应 MCP Client 发送 `tools/call`
    请求。
6.  MCP Server 校验参数、权限和业务约束，执行工具逻辑。
7.  Server 返回结果；Client 将结果交给 Host，Host
    再决定如何放入模型上下文、展示给用户或进入下一步执行。

这里有一个重要边界：**模型提出调用意图，Host/Client 负责协议调用，Server
负责真正执行。** 模型并不是直接连到 MCP Server。

### Server 暴露的三类核心能力

| 能力      | 主要用途                                     | 谁主导使用                 |
|-----------|----------------------------------------------|----------------------------|
| Tools     | 执行操作，例如查询订单、检索数据、创建工单   | 通常由模型根据任务决定调用 |
| Resources | 提供上下文或数据，例如文档、文件、数据库内容 | 通常由应用决定读取和组织   |
| Prompts   | 提供可复用的提示模板或工作流入口             | 通常由用户或应用选择使用   |

不要把 MCP 简化成“Server 只提供 Tools”。Tools 是面试中最常见的部分，但
MCP 的能力模型还包括 Resources 和 Prompts。

## 三、MCP 与 Function Calling 的区别

这是一个容易被问到、也容易答错的问题。

**Function Calling 是模型与应用之间表达工具调用意图的机制；MCP 是 AI
应用与外部能力服务之间标准化通信的协议。二者处于不同层次，可以配合使用。**

| 对比维度   | Function Calling / Tool Calling            | MCP                                                 |
|------------|--------------------------------------------|-----------------------------------------------------|
| 解决的问题 | 模型如何表达“我要调用哪个工具、参数是什么” | AI 应用如何标准化发现、连接和调用外部能力           |
| 所在层次   | 模型 API / 模型交互层                      | 应用与外部能力之间的协议层                          |
| 工具定义   | 通常由应用按模型 API 要求组织工具 Schema   | Server 按 MCP 规范暴露工具定义和参数 Schema         |
| 能力发现   | 通常由应用预先提供工具列表                 | 支持通过协议动态发现工具目录                        |
| 执行       | 模型只产生调用请求，应用仍需执行函数       | Client 通过 MCP 请求 Server 执行，Server 返回结果   |
| 复用       | 常与具体应用和模型 API 的接入方式绑定      | 不同兼容 Host 可以复用同一 MCP Server               |
| 能力范围   | 主要围绕模型工具调用                       | 还包含 Resources、Prompts、传输、能力协商等协议能力 |

### 二者如何配合

常见链路如下：

``` mermaid
sequenceDiagram
    participant U as 用户
    participant H as Host
    participant M as LLM
    participant C as MCP Client
    participant S as MCP Server
    U->>H: 提出任务
    H->>M: 提供上下文和可用工具
    M-->>H: 返回 Tool Call 意图及参数
    H->>C: 将调用映射为 MCP tools/call
    C->>S: 发送 JSON-RPC 请求
    S-->>C: 返回工具结果
    C-->>H: 交付结果
    H->>M: 将结果放入上下文
    M-->>H: 继续推理并生成回答
    H-->>U: 返回结果
```

Host 可以把 MCP Server 的工具目录转换成模型 API 所需的 Function Calling
Schema；模型产生 Tool Call 后，Host 再将其映射为 MCP `tools/call`。

因此，面试时不要回答“MCP 就是新一代 Function Calling”或“MCP 取代了
Function Calling”。更准确的说法是：**Function Calling
负责模型侧的调用表达，MCP 负责应用侧的能力接入与协议通信。**

## 四、本地 MCP Server 与远程 MCP Server

本地与远程主要描述 Server 的部署和通信方式，不代表两种不同的 MCP
能力模型。

| 维度       | 本地 MCP Server                                        | 远程 MCP Server                                    |
|------------|--------------------------------------------------------|----------------------------------------------------|
| 部署方式   | 通常由 Host 在本机启动子进程                           | 独立部署在远程主机、容器或云服务中                 |
| 常见传输   | stdio                                                  | Streamable HTTP                                    |
| 通信路径   | Client 与子进程通过 stdin/stdout 交换消息              | Client 通过 HTTP 请求访问 MCP Endpoint             |
| 资源位置   | 便于访问本机文件、开发环境和本地资源                   | 便于集中访问共享业务系统和远程资源                 |
| 延迟与资源 | 通常省去网络往返，但会占用本机 CPU、内存等资源         | 有网络延迟，但计算和业务资源可放在服务端           |
| 扩展与复用 | 受本机环境、安装和进程管理影响                         | 更容易被多个 Host 复用，也更适合集中部署和横向扩展 |
| 身份与安全 | 需要管理本地进程权限、环境变量、文件访问范围和执行隔离 | 通常需要传输层安全协议（TLS，Transport Layer Security）、身份认证、授权、网络边界和审计       |

### 选择原则

**适合本地 Server 的场景：**

- 集成开发环境（IDE，Integrated Development Environment）、桌面 Agent 需要访问本地文件或开发环境；
- 工具只服务于当前用户或当前机器；
- 希望避免将本地数据通过网络传出；
- 工具依赖本地命令行接口（CLI，Command-Line Interface）、软件开发工具包（SDK，Software Development Kit）或设备环境。

**适合远程 Server 的场景：**

- 多个 Agent 或用户需要复用同一业务能力；
- 工具需要访问集中部署的数据库、工单系统或内部服务；
- 需要统一进行身份认证、权限控制、审计和版本管理；
- 希望独立扩缩容，不依赖每个用户本机的环境。

### 两个容易说错的地方

1.  **本地不等于没有安全机制。**
    本地进程可能继承用户权限，访问本机文件或执行命令；仍需最小权限、进程隔离、环境变量和凭据治理。
2.  **远程不等于天然安全，也不意味着一定使用 OAuth。** MCP 的 HTTP
    授权规范提供了 OAuth 2.0（基于访问令牌的授权框架）相关机制，但具体部署仍需正确配置认证、授权、TLS、网络访问控制和审计。

## 五、MCP 传输协议：stdio、SSE 与 Streamable HTTP

标准输入输出（stdio，standard input/output）用于进程间通信。服务器发送事件（SSE，Server-Sent Events）用于通过 HTTP 传送事件流。下面按协议修订分别说明它们与 Streamable HTTP 的关系。

### 1. stdio：本地进程通信

stdio 通常用于本地 MCP Server：

- Client 启动 MCP Server 子进程；
- Client 向 Server 的 `stdin` 写入 JSON-RPC 消息；
- Server 从 `stdin` 读取请求，并将 JSON-RPC 响应写入 `stdout`；
- `stderr` 可以用于日志；
- `stdout` 必须只输出合法 MCP
  消息，不能混入普通日志，否则可能破坏协议解析。

它不需要 HTTP 网络传输，进程生命周期通常由 Host/Client 管理。

### 2. 旧版 HTTP+SSE：历史传输方式

早期远程 MCP 使用 HTTP+SSE：

- SSE 长连接用于服务端向客户端推送消息；
- 客户端通过 HTTP POST 发送请求；
- 通常需要维护会话和消息关联；
- 实现和部署涉及长连接、会话管理及网络代理配置。

2025-03-26 的协议版本引入 Streamable HTTP，取代早期 HTTP+SSE
传输方式。旧版 HTTP+SSE 不应再被当作新项目的首选方案。

### 3. Streamable HTTP：统一的远程 HTTP 传输

Streamable HTTP 在 2025-03-26 引入。它将远程 MCP 通信统一到一个 MCP HTTP
Endpoint：

- Client 通过 HTTP POST 发送 JSON-RPC 请求；
- Server 可以直接返回一个 JSON 响应；
- 也可以返回 SSE 流，在最终响应前发送与该请求相关的进度或消息；
- 在 2025 年协议版本中，Streamable HTTP 还允许通过 GET
  建立服务端事件流，并支持会话式交互。

它降低了旧版 HTTP+SSE 的接入复杂度，也更容易与常规 HTTP 基础设施集成。

### 4. 2026-07-28 规范：Streamable HTTP 进一步演进

截至 2026-12-04，MCP 官方已发布 `2026-07-28`
协议版本。这一版对传输和生命周期做了重要调整：

- 移除 `initialize` / `initialized` 握手；
- 移除协议级 `Mcp-Session-Id` 会话；
- 每个请求携带自己的协议版本、客户端身份和能力元数据；
- 可通过 `server/discover` 发现 Server 支持的协议版本和能力；
- Streamable HTTP 移除独立 GET 事件流端点；
- HTTP 请求使用 `Mcp-Method`、`Mcp-Name` 等
  Header，便于网关路由和策略处理；
- SSE 并没有完全消失：它仍可用于某次请求的流式响应，以及
  `subscriptions/listen` 订阅通知。

**关键结论：2026 版是协议核心向无状态方向演进，而不是“Streamable HTTP
完全不用 SSE”。**

![MCP 传输与协议演进](/media/mcp-transport-evolution.svg)

> **MCP 传输与协议演进**。上半部分对比三种传输方式，下方时间线单独说明协议生命周期。2026-07-28 版移除了协议级会话和独立的 GET 事件流，仍可在请求响应或订阅响应中使用 SSE。
>
> 原创对照图，参考 [MCP 官方 Streamable HTTP 规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)和[版本发布说明](https://blog.modelcontextprotocol.io/posts/2026-07-28/#no-handshake-or-sessions)。

### 传输与版本对照

| 方式 / 版本                                 | 主要通信方式                                      | 生命周期与会话                    | 当前理解                            |
|---------------------------------------------|---------------------------------------------------|-----------------------------------|-------------------------------------|
| stdio                                       | 子进程 stdin/stdout                               | 进程级通信通道                    | 本地集成仍适用                      |
| 旧版 HTTP+SSE（2024-11-05）                 | POST + 独立 SSE 通道                              | 依赖会话和长连接                  | 历史方式，已被 Streamable HTTP 取代 |
| Streamable HTTP（2025-03-26 至 2025-11-25） | POST，可返回 JSON 或 SSE；旧版本还允许 GET 事件流 | 采用旧版初始化握手；HTTP 会话可选 | 仍需兼容大量既有实现                |
| Streamable HTTP（2026-07-28）               | 每次请求独立 POST；响应可为 JSON 或请求级 SSE     | 无协议级会话，无 initialize 握手  | 当前最新规范方向                    |

### 协议兼容怎么理解

可以把协议版本分成两代：

- **Legacy（2025-11-25 及以前）：** 连接建立时通过 `initialize`
  握手协商协议版本和能力。
- **Modern（2026-07-28 及以后）：**
  每个请求携带协议版本、客户端身份和能力元数据，不再依赖连接级握手和协议会话。

如果 Client 和 Server
要同时兼容两代协议，需要实现相应的探测、版本选择和回退逻辑。不能只因为
SDK 升级了，就假设线上通信自动变成新协议；还要确认 SDK
版本、连接方式和实际协商结果。

## 六、MCP Server Tool 设计原则

工具设计要明确用途描述（description）、输入结构（inputSchema）、输出结构（outputSchema）、错误处理（error handling）、行为注解（annotations），以及工具粒度与安全边界。

可以把它理解为：Tool
不只是写一个函数，还要让模型能找到它、正确传参、理解结果、处理失败，并让
Host 做出合理的安全决策。

### 1. 入参设计：参数少而明确，Schema 严格

`inputSchema`
是工具参数的机器可读契约，也是模型理解如何调用工具的重要依据。

设计原则：

- 只暴露完成任务必需的参数，不把内部实现细节全部暴露给模型；
- 类型要明确，避免一个字段既接受数字又接受含义不明的字符串；
- 使用 `enum`、`minimum`、`maximum`、`minLength`、`maxLength`、`format`
  等约束输入范围；
- 必填项只保留真正不可缺少的字段；
- 参数名和字段说明使用业务语义，避免 `arg1`、`data`、`value`
  等模糊名称；
- 对分页、时间范围、查询条数等容易失控的参数设置明确边界。

例如，一个查询工具可以限制最大返回条数，避免模型一次请求过多数据。

``` json
{
  "name": "search_tickets",
  "description": "按条件查询当前用户有权访问的工单。默认返回最近记录，最多返回 50 条。",
  "inputSchema": {
    "type": "object",
    "properties": {
      "keyword": {
        "type": "string",
        "description": "工单标题或故障现象关键词"
      },
      "limit": {
        "type": "integer",
        "minimum": 1,
        "maximum": 50,
        "description": "最多返回的工单数量"
      }
    },
    "required": ["keyword"]
  }
}
```

**注意：JSON Schema 中的 `default`
通常是默认值元数据，并不意味着所有校验器都会自动替你补齐参数。**
如果业务要求模型不传 `limit` 时使用默认值，Server
应在参数解析或业务逻辑中明确实现默认值。

另外，Schema
校验不能代替业务校验。即使参数类型和范围合法，也还要检查用户是否有权查询对应工单。

### 2. 出参设计：结构清晰，便于模型和应用消费

MCP 支持通过 `outputSchema` 声明结构化输出，并通过 `structuredContent`
返回结构化结果。

设计原则：

- 返回字段要稳定，名称和类型明确；
- 输出中尽量包含必要的状态、来源和证据，而不是只给一个含义不明的结果；
- 不要把大量原始记录无筛选地塞进模型上下文；
- 面向模型的文本内容应简洁、可读、重点突出；
- 如果客户端或旧版本兼容性需要，可以同时提供结构化结果和文本表达。

例如，知识检索工具可以返回：

- `answer`：检索结论或摘要；
- `sources`：来源文档及定位信息；
- `evidence`：支撑结论的原文片段；
- `score`：检索相关度或系统定义的置信指标。

如果只返回一大段原始
JSON，模型可能需要额外解析大量无关字段；但如果只返回自然语言，又可能让下游程序难以稳定读取。实际设计应根据消费者选择结构化数据、文本摘要，或两者结合。

### 3. 错误处理：区分协议错误和工具执行错误

MCP Tool 有两层错误表达方式。

| 类型         | 含义                             | 常见情况                                         | 返回方式                       |
|--------------|----------------------------------|--------------------------------------------------|--------------------------------|
| 协议错误     | 请求本身不符合协议或无法正确路由 | 请求结构错误、工具不存在、参数格式不符合调用契约 | JSON-RPC `error`               |
| 工具执行错误 | 请求格式正确，但实际执行未成功   | 下游 API 失败、业务规则不满足、查询范围超限      | Tool Result 中 `isError: true` |

工具执行错误尤其要对模型友好。

不好的错误信息：

> 查询失败。

更好的错误信息：

> 查询失败：开始时间晚于结束时间。请调整时间范围后重试。

好的错误信息应回答三个问题：

1.  失败发生在哪里？
2.  失败原因是什么？
3.  模型下一步应该如何处理？

不要把堆栈、内部主机名、Token
或敏感参数直接返回给模型。内部诊断信息应进入受控日志，面向模型的错误只保留必要、可行动的信息。

### 4. Tool Annotations：声明工具行为，辅助 Host 做安全决策

MCP Tool Annotations 可以描述工具行为，常见字段包括：

| 字段              | 含义                     | 示例                               |
|-------------------|--------------------------|------------------------------------|
| `readOnlyHint`    | 是否为只读操作           | 查询工单可标记为只读               |
| `destructiveHint` | 是否可能产生破坏性影响   | 删除、覆盖数据的工具               |
| `idempotentHint`  | 重复执行是否具有幂等性   | 同一请求重复提交是否会产生额外影响 |
| `openWorldHint`   | 是否会与外部开放世界交互 | 搜索外部互联网或外部系统           |

这些信息可以帮助 Host
判断是否展示警告、是否要求用户确认，以及如何呈现工具行为。

但必须记住：

- Annotations 是行为提示，不是权限控制；
- 它们不替代 Server 端的身份校验和业务授权；
- 客户端不能无条件信任不可信 Server 提供的注解；
- 即使工具声明为只读，也要由 Server 确保它不会修改数据。

### 5. 工具粒度：单一职责，同时支持组合

Tool 粒度过大和过小都会影响 Agent 效率。

**粒度过大：**

- 一个工具包办查询、分析、修改、导出等多个职责；
- 参数复杂，行为边界不清；
- 模型难以判断调用后会产生什么副作用；
- 权限和审计也更难细分。

**粒度过小：**

- 把普通程序步骤拆成大量工具；
- 模型需要反复决定调用顺序；
- 增加工具选择、调用往返和中间结果处理成本；
- 容易让 Agent 把精力花在机械步骤上。

更合理的做法是围绕清晰的业务能力设计工具，并让它们能够组合。

例如，知识库可以拆成：

1.  `list_collections`：列出可用知识集合；
2.  `get_document`：读取指定文档详情；
3.  `search_knowledge`：按条件检索知识内容。

这三个工具各自有清晰职责，也可以组合成“先确定知识范围，再读取文档，最后检索证据”的工作流。

但如果某个流程是稳定、确定且不需要模型在每一步重新判断的，完全可以由
Server 内部一次完成，不必把每个机械步骤都暴露给模型。

### 6. 安全与运行约束：Schema 之外仍要有服务端防线

MCP 官方规范明确要求 Server
对工具输入进行校验、实施访问控制、限制调用频率并清理输出；Client/Host
还应考虑敏感操作确认、结果校验、超时和审计。

工程上至少需要：

- **身份认证：** 明确请求来自哪个用户、应用或调用方；
- **权限授权：** 按用户、租户、Server、Tool 和业务对象校验访问范围；
- **输入校验：** 不只检查 JSON Schema，还要做路径、SQL、资源
  ID、时间范围等业务校验；
- **输出清理：** 避免泄露 Token、个人信息、内部地址和无关敏感数据；
- **调用限制：** 设置超时、速率限制、最大结果量和必要的并发限制；
- **审计追踪：** 记录调用主体、工具、参数摘要、结果状态和执行耗时；
- **高风险确认：**
  删除、修改、发送、提交等操作应根据风险设置人审或二次确认。

### Tool 设计的“六位一体”

| 设计要素                  | 决定什么                     | 设计失败的表现                           |
|---------------------------|------------------------------|------------------------------------------|
| `description`             | 模型能否找到并正确选择工具   | 工具存在但模型不知道何时使用             |
| `inputSchema`             | 模型能否正确构造参数         | 参数缺失、类型错误、范围失控             |
| `outputSchema` / 结果结构 | 模型和客户端能否稳定理解结果 | 字段不稳定、结果难以解析                 |
| Error Handling            | 失败后能否恢复               | 只返回“失败”，模型无法修正               |
| Annotations               | Host 能否理解工具行为风险    | 只看到工具名称，不知道是否只读或有副作用 |
| 粒度与安全设计            | 整体执行是否可控、可组合     | 工具过粗、过细，或权限边界失效           |

## 七、面试中最容易出现的几个误区

1.  **把 MCP 等同于 Function Calling。**
    前者解决应用与外部能力的标准化通信，后者是模型表达工具调用意图的机制。
2.  **把 SSE 说成已经完全退出 MCP。** 旧版 HTTP+SSE 已被 Streamable HTTP
    取代，但当前 Streamable HTTP 仍可使用 SSE
    作为请求级流式响应和订阅通知通道。
3.  **把 2025-03-26 的 Streamable HTTP 说成完全无状态。**
    真正移除协议级会话和初始化握手的是 2026-07-28 版本。
4.  **认为本地 Server 没有安全风险。**
    本地进程可能拥有用户级文件和命令权限。
5.  **认为 Schema 能保证安全。** Schema
    负责约束输入形状，权限和业务规则必须由 Server 再次校验。
6.  **认为 Annotations 就是权限。**
    它们是行为提示，不能代替授权和服务端执行约束。
7.  **认为 MCP 会替 Agent 编排完整工作流。** MCP
    提供能力接入与调用协议，工作流规划和调度仍由 Agent/Host 负责。

## 八、官方资料

- [MCP 2026-07-28
  Specification](https://modelcontextprotocol.io/specification/2026-07-28)
- [Architecture and protocol
  overview](https://modelcontextprotocol.io/specification/2026-07-28)
- [Transports
  overview](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)
- [stdio
  transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio)
- [Streamable HTTP
  transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)
- [Tools
  specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
- [Versioning and
  compatibility](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)
- [Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [The 2026-07-28 Specification release
  notes](https://blog.modelcontextprotocol.io/posts/2026-07-28/)

## 关联资料与问答

- [MCP 的技术演进与替代调用方式](#/doc/mcp-evolution-and-alternatives)
- [MCP 解决什么问题？Host、Client、Server 如何协作？](#/doc/q-mcp-role)
- [MCP 和 Function Calling 有什么区别？二者是否互相替代？](#/doc/q-mcp-vs-function-calling)
- [MCP 工具如何发现、注册、路由及刷新？](#/doc/q-mcp-tool-refresh)
- [本地 MCP Server 和远程 MCP Server 有什么区别？如何选择？](#/doc/q-mcp-local-vs-remote)
- [stdio、SSE、Streamable HTTP 有什么区别？如何处理协议版本兼容？](#/doc/q-mcp-transport-choice)
- [MCP Server 的 Tool 应该怎么设计？](#/doc/q-mcp-server-tool-design)
- [Agent 平台如何实现 MCP 工具授权与凭据治理？](#/doc/q-agent-mcp-credential-scope)
