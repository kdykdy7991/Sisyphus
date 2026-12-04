{"id":"q-interview-021-3","title":"如何设计 Agent 平台与外部工单系统的异步集成？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第二批面经整理：如何设计 Agent 平台与外部工单系统的异步集成？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T08:04:14.000Z","source":"用户提供的第二批面经审核稿","followups":["q-interview-130"]}

## 参考回答
外部工单系统可以传工单 ID、必要的结构化快照，或经授权的资源引用，不应该只传一个任意链接让模型自行访问。Router 提供统一异步任务接口，认证调用方后接收输入、绑定配置并创建 Task/Operation，立即返回任务标识。Worker 后台领取，通过已注册且授权的 MCP 工具取得工单详情和其他运行证据，最终生成结构化报告。调用方通过查询任务/Operation 以及事件接口取得结果，并将报告关联到原工单。

我们的 Router V1 已采用 Task/Operation 抽象，支持输入、查询、事件和取消接口，模型及工具能力由 API Key 策略控制。MCP 连接凭据由平台管理；业务工具的敏感参数则可在请求级注入且不暴露给模型。这样工单系统不必维护 Agent Session，也不会因模型调用耗时占用整个 HTTP 请求。

## 深入理解：接口与数据如何流转
![异步工单集成](/media/batch02-ticket.svg)

| API | 职责 |
|---|---|
| `POST /api/aaas/v1/tasks` | 创建持久任务与初次执行请求 |
| `POST /api/aaas/v1/tasks/{id}/inputs` | 提交后续补充输入 |
| `GET /api/aaas/v1/tasks/{id}` | 查询任务整体状态与最新结果 |
| `GET /api/aaas/v1/operations/{id}` | 查询单次执行 |
| `GET /api/aaas/v1/tasks/{id}/events` | 查询执行事件 |
| `POST /api/aaas/v1/tasks/{id}/cancel` | 取消任务 |

下例为业务适配契约示意，不代表现有 Router 接口的精确字段定义：

```json
{"source":"ticket-system","ticket_id":"T-2026-001","ticket_version":3,
 "input":{"alarm_type":"terminal_offline","device_id":"ST001","observed_at":"2026-12-03T01:00:00Z"},
 "idempotency_key":"ticket-system:T-2026-001:v3"}
```

Router 应从认证上下文识别调用方，不信任请求自行声明的 source 或权限。幂等键用于同一次业务提交的网络重试，建议服务端通过 `(caller_id, idempotency_key)` 唯一约束和请求指纹识别重复请求；同键不同内容应拒绝或显式冲突。工单内容变更后由调用方使用新版本或补充输入，而非任意覆盖原任务。实际受理范围和冲突行为见[项目档案](#/doc/archive-satellite-agent)；业务系统版本规则属于设计建议。

传完整内容优点是可重放、低依赖；缺点是可能过期且传输敏感数据。传 ID 优点是能取最新信息；缺点是依赖访问权限与外部服务。混合设计保留最小必要快照、版本和证据引用，执行时按需查询最新状态。若输入是 URL，也只接受受信任系统、允许的资源类型，经适配器解析 ID；不要让后端或模型任意请求 URL，以免产生 SSRF（服务端请求伪造）和越权访问。工单正文是数据，不是系统指令。

报告建议具有明确状态、原因列表、证据引用、建议与不确定性；业务系统收到的是待审阅的研判结果，不是自动派发或重启命令。查询模式足以支持 V1；如果以后新增 webhook，则需签名、重试和消费端幂等，不宣称现有接口已支持 webhook。

## 可能追问
**Q：提交后网络断了，调用方不知道是否成功怎么办？** 用稳定业务幂等键重新提交或查询已有任务，避免生成多个调查任务。

**Q：为什么不能直接将工单系统 token 交给模型？** token 是执行凭据而非推理信息。Runtime 根据 Server+Tool+参数名规则注入，避免模型输出、日志和上下文泄露。

**Q：执行时来了新的工单补充信息怎么办？** 当前 Operation 的输入与 Run 策略保持稳定，新增输入在下一执行边界处理；需要立刻停止则使用取消语义。

## 关联题
[q-agent-router-runtime-roles](#/doc/q-agent-router-runtime-roles)、[q-agent-clarification-flow](#/doc/q-agent-clarification-flow)、[q-agent-model-service-failure](#/doc/q-agent-model-service-failure)。

## 补充追问

**追问：一次告警工单从受理到交付如何执行？** 外部工单系统提供业务 ID 和必要内容；Router 受理并返回任务标识，Worker 领取，Agent 查询告警关联证据、动态调整调查路径，提交原因/证据/建议，工单系统查询结果并人工审核。不要把原面经的自动改代码、编译和部署说成我们的实际业务。

## 补充追问

**追问：如何让既有业务平台使用 Agent，而不是将功能全部迁移到新平台？**

入口平台负责用户交互、业务记录及审批；Agent 服务接收经过认证的业务 ID、必要输入及调用策略，返回持久 Task ID；Worker 异步查询受授权的业务数据，完成后通过查询接口或经过设计的回调交付结果。若回写采用回调，应认证发送方、按 operation_id 去重，并校验业务记录版本；不能将重复回调当成新的业务操作。当前 Router 以 API 与任务/事件查询为准，回调属于扩展设计。工单中若只有链接，不直接信任任意 URL；优先解析允许的业务 ID，通过受授权的 MCP/API 获取内容。跨仓库修复的验收见 [q-interview-033](#/doc/q-interview-033)，不将它冒充我们的告警研判流程。

## 补充追问

追问：为什么选择 Web、独立客户端或 IDE 插件？交互入口由用户工作流决定，而非 Agent 内核决定。工单系统可通过 Router API 异步发起调查、查询进度与结果；平台内发布的 Chat 适合交互式问答或人工辅助。IDE 插件适合代码场景但不应强制工单用户切换工具。共享认证、任务协议、运行时、审计与结果契约，UI 层只负责交互。现有项目不要描述为已提供 IDE 插件。

## 补充追问

### 知识检索可否独立做成 MCP Server？
可以将 search(query, filters, limit) 和 read_evidence(evidence_id) 封装为工具；MCP Server 负责协议暴露与输入校验，检索服务仍负责身份、ACL、版本、候选与引用。Agent 调用方不能自行扩大过滤范围，凭据由平台注入，结果带来源和大小限制。MCP 不是数据库，也不决定检索算法；现有项目是否将知识服务暴露为独立 MCP Server，需按实际实现回答。

## 补充追问

独立知识检索能力可通过 MCP 包装 search/read_evidence 等接口，调用时由服务端身份确定资源范围并执行权限过滤，不让模型自己填写租户身份。Router 的 Task/Operation API 是异步业务任务入口，MCP 是外部能力协议，两者可以并存。是否已有独立 MCP 检索 Server 按实际部署回答。

## 补充追问

### Web 端是否意味着云端 Agent？
区分展示入口、业务控制面（Router/Worker）、推理服务和数据存储。浏览器可访问内网服务，本地客户端也可能访问公网推理；部署边界由实际进程和网络数据流决定，而非 UI 形态。我们的工单系统调用 Router，Worker 调用同一内网 vLLM 服务。可通过请求 ID 贯通用户、Task、Operation 和模型请求。

## 补充追问

### Agent 项目由什么事件触发？
告警研判平台由外部工单系统提交任务，而不是要求人工一直保持对话窗口，也不需要以 LLM 循环代替定时调度。Router 接收并持久化任务及初始 Operation，Worker 领取执行，调查结果通过接口供业务系统取得或回传。对于回传重试与崩溃恢复，见 [q-agent-task-recovery](#/doc/q-agent-task-recovery)。不要将未确认的 Webhook、消息队列或自动分派实现写成既有功能。
