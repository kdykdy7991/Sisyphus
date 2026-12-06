{"id":"agent-protocol-interoperability","title":"跨 Agent 的任务契约：A2A、MCP 与内部编排","type":"knowledge","category":"工具调用与能力扩展","date":"2026-12-02","updatedAt":"2026-12-05T03:56:45.623Z","summary":"说明 A2A 能力发现、消息与异步任务、状态更新、MCP 对比以及跨系统的安全与验收边界。","tags":["A2A","MCP","任务契约","Agent Card"],"related":["agent-architecture-selection","mcp-integration-design","q-interview-157","q-interview-072"]}

## 1. Multi-Agent 与 A2A 的关系

Multi-Agent 讲的是**一个系统内部如何组织多个 Agent 协作**；A2A 讲的是**独立 Agent 系统之间如何通过标准协议互操作**。

一个 Multi-Agent 系统可以全部运行在同一个进程或平台内部，使用函数调用、消息队列、共享状态等方式协作，不一定需要 A2A。

当协作对象跨越系统边界、由不同团队或厂商独立部署，且需要标准化发现、任务委派和异步结果跟踪时，A2A 才更有价值。

## 2. A2A 要解决什么问题

A2A（Agent-to-Agent）是面向不同 Agent 系统之间互操作的开放协议。它希望不同厂商、不同框架、不同语言和不同运行环境中的 Agent，可以在不暴露内部实现细节的前提下发现能力、委派任务、交换消息并跟踪任务进度。

核心目标不是让所有 Agent 使用同一个模型或框架，而是定义一套共同的交互语言和任务模型。

例如，一个企业采购 Agent 可以把供应商风险评估任务委派给另一个独立部署的风险分析 Agent。调用方不需要知道对方内部使用什么模型、提示词或工具，只需要理解其公开能力、通信方式、任务状态和输出结果。

## 3. A2A 的关键概念

### 3.1 Agent Card：能力描述与发现

Agent Card 是 Agent 发布的 JSON 元数据文档，描述 Agent 身份、Capabilities、Skills、服务端点、支持的协议绑定和身份认证/安全要求。

调用方可以先读取 Agent Card，判断对方是否具备需要的技能、是否支持流式更新、使用什么接口和认证方式，再决定是否发起任务。

**要点**：Agent Card 描述“对方能做什么、如何调用”，不等于完整执行计划，也不代表对方一定能成功完成每个请求。

### 3.2 Message：交互消息

Message 表示一次通信内容，包含发送角色和一个或多个 Part。Part 可以承载文本、文件或结构化数据等内容。

Message 用于表达请求、补充信息或 Agent 的直接响应。简单请求可以直接得到 Message；需要长时间执行的任务通常会创建 Task。

### 3.3 Task：有状态的任务单元

Task 是 A2A 中表示一项有状态工作的核心对象，具有唯一 taskId 和生命周期状态。

下文用简写表示任务状态。[A2A 1.0 规范](https://a2a-protocol.org/v1.0.0/specification/#413-taskstate) 的正式枚举带有 TASK_STATE_ 前缀，例如 TASK_STATE_INPUT_REQUIRED。需要补充输入或认证的状态属于中断状态。
- `submitted`：已提交。
- `working`：正在处理。
- `input-required`：需要调用方补充输入。
- `auth-required`：需要完成认证/授权。
- `completed`：成功完成。
- `failed`：执行失败。
- `canceled`：已取消。
- `rejected`：任务被拒绝。

Message 是一次通信内容；Task 表示需要跟踪状态的工作过程。

### 3.4 Artifact：任务产物

Artifact 表示 Agent 在执行任务过程中产生的输出，例如分析报告、文件、结构化结果或其他可交付内容。Task 可以关联一个或多个 Artifact。

### 3.5 contextId 与 taskId

- `contextId`：把多个相关 Task 和 Message 归入同一个逻辑上下文，支持连续交互。
- `taskId`：标识一个具体任务，跟踪它的状态和产物。

不要把二者混为一谈：一个 context 可以关联多个任务；taskId 标识的是其中某个具体工作单元。

## 4. A2A 的一次典型交互流程

1. **发现 Agent**：调用方获取 Agent Card，读取对方的技能、能力、端点和认证要求。
2. **建立可信连接**：根据 Agent Card 声明的安全方案完成认证，并按授权范围调用。
3. **发送消息**：通过 Send Message 发起任务，提交目标、输入和必要上下文。
4. **返回 Message 或 Task**：简单交互可以直接返回 Message；复杂或异步工作返回 Task。
5. **跟踪执行**：调用方通过 Get Task 轮询、流式订阅或 Push Notification 获取进度。
6. **接收产物**：Agent 将结果以 Artifact 等形式关联到 Task。
7. **处理结束状态**：根据 completed、failed、canceled、rejected 等状态结束流程；如需补充信息，可继续多轮交互。

![A2A 任务生命周期](/media/multi-agent-a2a/03_a2a_task_lifecycle.svg)

## 5. A2A 的通信方式与协议绑定

原始材料提到 JSON-RPC、HTTP、SSE。它们不是完全同一层次的概念：

- **HTTP**：网络传输基础。
- **JSON-RPC**：一种请求/响应协议绑定，定义方法名、参数和结果结构。
- **SSE（Server-Sent Events）**：服务器向客户端推送流式事件的机制。
- **gRPC**：A2A 官方规范还定义了 gRPC 绑定。

A2A 的核心数据模型和抽象操作不应与某一种具体传输方式混为一谈。官方规范将其分为数据模型、抽象操作和协议绑定三个层次。

### 5.1 常见任务更新方式

| 方式 | 工作机制 | 适合场景 | 代价/注意点 |
|---|---|---|---|
| 轮询（Get Task） | 调用方定期查询 Task 状态 | 实现简单、更新频率不高 | 可能产生无效请求，进度不够实时 |
| 流式更新 | 建立流连接，接收状态和产物更新事件 | 实时进度、交互式任务 | 需要连接管理、断线重连和事件顺序处理 |
| Push Notification | Agent 通过 Webhook 主动通知调用方 | 长任务、服务间异步协作 | 需要回调地址、安全验证、幂等和重试 |

是否支持 Streaming 或 Push，需要检查 Agent Card 声明的能力，不能假设所有 Agent 都支持。

## 6. A2A 与 MCP 的区别

两者解决的问题不同，通常是互补关系。

| 对比维度 | MCP | A2A |
|---|---|---|
| 核心问题 | AI 应用如何连接工具和上下文来源 | 独立 Agent 系统如何互相发现、委派和协作 |
| 主要交互对象 | Host/Client 与 MCP Server | A2A Client 与远程 Agent |
| 暴露内容 | Tools、Resources、Prompts 等能力 | Agent 身份、Skills、Task、Message、Artifact |
| 交互重点 | 发现并调用工具、读取资源、获取提示模板 | 发现 Agent、发起任务、跟踪任务状态、接收结果 |
| 抽象层级 | 应用与上下文/工具服务之间的协议 | Agent 与 Agent 之间的任务协作协议 |
| 典型场景 | Agent 查询数据库、调用搜索工具、读取文件 | 一个 Agent 将研究、分析或执行任务委派给另一个 Agent |

**面试回答**：

“MCP 和 A2A 不是竞争替代关系。MCP 更关注 AI 应用如何标准化地连接工具、数据和 Prompt；A2A 更关注独立 Agent 之间如何发现彼此、委派任务、跟踪执行并交换结果。比如一个研究 Agent 可以通过 MCP 调用搜索工具，也可以通过 A2A 把专业财务分析委派给另一个 Agent。一个负责连接工具，一个负责跨 Agent 协作。”

## 7. A2A 的安全与工程边界

A2A 提供互操作协议，不会自动解决所有安全和可靠性问题。工程实现仍需要：

1. **身份认证**：确认调用方身份，使用 Agent Card 声明的认证方案。
2. **授权**：检查调用方是否有权访问指定 Agent、任务或数据；认证成功不代表授权成功。
3. **任务隔离**：按租户、用户和任务范围限制 Task 与 Artifact 的可见性。
4. **输入校验**：校验消息 Part、文件类型、结构化数据和大小限制。
5. **异步可靠性**：处理超时、断连、重复通知、重试、幂等和终态任务。
6. **取消语义**：明确取消请求与实际执行停止之间的关系，不能把发出取消请求当作已停止。
7. **审计与追踪**：记录调用方、目标 Agent、taskId、状态变更、产物和错误。

A2A 规范定义了认证、授权、能力检查、任务状态和错误语义，但业务级审批、敏感操作策略、租户隔离和执行沙箱仍需要具体系统实现。

## 8. A2A 的适用场景与局限

**适用场景**：跨团队、跨厂商的 Agent 协作；不同技术栈或部署环境的 Agent 互操作；需要异步执行、任务进度和结果产物的长任务；希望调用方不依赖对方内部模型和工具实现的系统集成。

**局限与成本**：
- 协议兼容不等于业务语义天然一致，双方仍需约定任务输入、输出和错误处理。
- Agent Card 的能力声明需要维护，过期信息会造成发现和调用失败。
- 异步任务引入状态跟踪、超时、重试、通知和恢复成本。
- 跨组织调用涉及身份、授权、隐私、审计和信任边界。
- 协议不能保证远程 Agent 的结果正确，也不能替代调用方验收机制。

## 参考来源

### A2A 官方补充
- [A2A 官方规范（最新发布版本标注为 1.0.0）](https://a2a-protocol.org/v1.0.0/specification)
- [A2A GitHub 项目](https://github.com/a2aproject/A2A)
- [Google Cloud：A2A Protocol](https://docs.cloud.google.com/agent-registry/a2a-protocol)

### MCP 官方补充（用于对比）
- [MCP 官方文档](https://modelcontextprotocol.io/)
- [MCP Python SDK 官方文档](https://py.sdk.modelcontextprotocol.io/)

## 关联阅读

- [Agent 架构选型：规则、工作流、执行循环与多 Agent](#/doc/agent-architecture-selection)
- [MCP 与 A2A 的区别是什么？如何选择？](#/doc/q-interview-157)
- [MCP 接入设计：工具契约、发现和信任边界](#/doc/mcp-integration-design)
