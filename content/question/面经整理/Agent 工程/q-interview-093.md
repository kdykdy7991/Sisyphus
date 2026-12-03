{"id":"q-interview-093","title":"如何基于 Agent 构建支持多轮交互、工具调用和状态恢复的对话系统？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第三批面经整理：如何基于 Agent 构建支持多轮交互、工具调用和状态恢复的对话系统？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第三批面经审核稿"}

## 参考回答
我会把对话系统分为交互层、会话管理层、Agent 执行层和业务工具层。前端发送用户消息，服务端按用户身份和 conversation_id 读取历史，构造模型输入并由 Runtime 运行工具循环。模型输出文字或结构化工具请求，工具执行器检查授权和参数后调用业务服务，将结果追加到当前执行上下文，再由模型生成回复。

对于普通问答，可以同步或流式返回；对于调查、生成文件等长任务，创建持久化任务并异步运行，通过事件流展示进度，允许断线重连和取消。对话历史、运行上下文和业务状态应分开存储：对话用于表达用户交流，Runtime 上下文用于当前推理，真实业务事实则由业务数据库及工具服务提供。澄清、审批等需要等待用户的情况应保存待处理状态并释放资源。

平台化复用的是模型适配、Agent Loop、MCP、权限、调度、历史管理和可观测性；不同业务的领域数据、工具 schema、Skill、权限策略和验收标准需要按实际场景配置，不能把同一套 Prompt 当成跨场景通用方案。

## 深入理解：会话、任务、消息究竟是什么关系？
用户在一次对话中先问「最近有哪些告警」，再说「调查第一条」，调查期间继续问「现在进度怎么样」。三次用户消息属于一个会话，但只有调查请求需要创建长任务；进度查询可以直接读取任务状态，不需要再次启动大模型循环。

![对话与异步任务状态分离](/media/batch03-conversation.svg)

| 对象 | 负责保存的内容 |
|---|---|
| Conversation | 用户与助手的交流历史、归属用户、关联任务 |
| Message | role、内容、消息顺序、关联工具结果、可见性 |
| Task | 调查目标、跨轮业务生命周期、权威状态 |
| Operation / Run | 本次执行、配置快照、工具轨迹与结果 |
| Business record | 真实告警、工单、设备或日程，由业务服务管理 |

这是通用逻辑模型，并非现有 Router 表结构。用户界面展示的助手消息也不等于传给模型的全部上下文；工具原始响应、内部审计记录和敏感参数可按策略过滤。

### 3.1 从请求到模型输入
1. 用户发送 `conversation_id/client_message_id/content`，服务端先检查该会话的访问权限，再事务性保存消息；客户端重发不应重复创建任务。
2. Context Builder 根据当前目标组装系统指令、允许的工具、相关历史、摘要和证据。不能每次把所有历史无限追加；可保留原始历史，按需选择近期消息或压缩，并支持关键事实回读。
3. Runtime 处理模型响应。普通文本作为助手输出；工具请求经过 schema、权限与业务规则校验，结果用对应 call_id 返回给模型。长任务进入 Task/Operation 异步执行路径。
4. 完整成功的 Turn 或业务结果持久化，再向前端发送最终完成事件。模型部分流式文本可以展示，但不应作为已经成功的业务结果。

### 3.2 流式展示与任务恢复
可以通过 SSE（Server-Sent Events，服务端向客户端单向推送事件）显示文本增量、工具进度和任务终态。每条可恢复事件带单调 ID，客户端断开后用最后收到的 ID 重新读取持久化事件，再订阅新事件；需要去重及处理事件保留期限。WebSocket 适合持续双向实时通信，但普通用户输入可走 HTTP POST，不必为了流式输出引入双向协议。

```json
{"event_id":42,"task_id":"T1","operation_id":"O1",
 "type":"tool_completed","tool":"query_alerts","status":"ok"}
```

断开浏览器不等于取消长任务；用户主动取消通过业务 API 持久化取消事实。已提交的结果可在页面重开后查询。若模型连接断开且 Turn 尚未完成，按执行恢复策略重试，不把半截 tool arguments 当可执行操作。

![断线期间任务继续运行及 SSE 事件补发时序](/media/batch03-conversation-sse.svg)

### 3.3 日历等带副作用的对话如何扩展？
例如「把明天的会议改到下午」需要先查询目标，若多个匹配则走澄清；确认后执行器校验目标归属、权限、当前版本与保护策略，调用日历服务。日历服务是最终事实来源，模型不能仅修改对话记忆就声称改了会议。业务操作使用幂等键、版本条件与必要审批。已经被业务策略禁止的操作，即使用户在聊天中要求也不能由模型越权。相关细节见 [q-agent-clarification-flow](#/doc/q-agent-clarification-flow)、[q-agent-sandbox-permission-layers](#/doc/q-agent-sandbox-permission-layers)。

## 项目实践与验证
现有 Pi Chat 和 Router 都基于 Agent 能力；Router 的 Task/Operation 及跨 Operation 历史重建可以作为异步后端参考。上述统一 Conversation 表、对话与任务路由、SSE 断线重连协议属于设计示例，不承诺现有 Chat 与 Router 已共享这些接口。

| 验收场景 | 预期行为 |
|---|---|
| 多轮指代「第一条告警」 | 关联正确业务 ID，不仅依赖字符串匹配 |
| 长任务中关闭页面 | 任务按服务端策略运行，可查询恢复 |
| 重复发送同一用户消息 | 受理去重，不重复触发副作用 |
| 查询他人会话 | 拒绝访问，工具/证据权限一致 |
| 历史压缩后重新追问 | 可恢复必要事实，证据不充分时补查 |

## 可能追问
**会话记忆和业务状态为什么要分开？** 聊天内容可能陈旧、错误或未经授权；真实业务状态必须由权威系统校验。压缩记忆不能改变业务事实。

**每次对话都要跑 Agent Loop 吗？** 不需要。固定查询、状态读取、静态响应等可以由程序完成；需要动态工具调用时再进入 Loop。

**如何复用到其他业务？** 复用 Runtime 与治理底座，替换领域工具、Skill、数据访问策略、输出 schema 和评测集。

## 参考来源
- [OpenAI — Conversation state](https://developers.openai.com/api/docs/guides/conversation-state)
- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)

## 补充追问

**追问：使用同一个 Agent Runtime 服务多个会话时，如何确保消息、工具结果和运行状态不串会话？**

不要用全局可变 `messages` 或 `current_session`。平台为每个 Operation 创建独立的 Session 实例及运行上下文，通过可信 task_id/operation_id 加载已经提交、归属正确的历史。模型供应商客户端可以复用连接池，但请求级消息、工具许可、凭据、取消信号及事件订阅必须独立。工具结果必须绑定调用所属的 Run/Operation 及 call_id，不可只按 call_id 全局匹配。

```python
# 伪代码，使用可信认证与已受理的任务映射
async def execute(operation_id, principal):
    op = await store.load_authorized_operation(operation_id, principal)
    history = await store.committed_history(op.task_id, principal)
    session = core.new_session(history=history, profile=op.run_snapshot)
    ctx = RunContext(op.id, op.run_id, principal, cancellation_for(op.id))
    return await session.run(executor=ScopedExecutor(ctx))
```

同一 Task 的多个输入也不能同时改写共享历史；按照任务内顺序执行或以版本条件提交，避免旧结果覆盖。数据库查询、文件工作区、向量检索、缓存、工具服务和 SSE 订阅应按真实身份/任务资源授权，必要时以 RLS 等机制作为纵深防护（注意数据库 owner 或 BYPASSRLS 角色可能绕过普通策略）。不能因 UUID 难猜就省略授权。现有 Router 每 Operation 独立 Pi Session、从 PostgreSQL 重建历史；更完整的多租户 namespace、RLS 和事件访问策略是扩展方向。

验证：两个 Task 并行处理各自带有唯一标记的消息；检查模型输入、工具参数、结果和事件没有交叉；测试错误 task_id、重连订阅、缓存命中、旧 Worker 回传，确保未授权读取被拒绝。

参考：[PostgreSQL Row Security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)。

## 补充追问

按服务端身份授权的 task_id/thread_id 获取已提交历史，通过视图投影与当前输入构造独立 Session；活动任务状态、原始历史和长期记忆分别存储，使用版本控制、输入排序和取消条件避免并发覆盖。当前用户输入不可被旧摘要覆盖；跨 Operation 使用有效 Handoff 并重新检查状态。具体上下文预算和 Handoff 实现分别链接 [q-ctx-assembly](#/doc/q-ctx-assembly)、[q-ctx-handoff](#/doc/q-ctx-handoff)。

## 补充追问

### 前端完成通知与恢复
业务结果与通知分开：Task/Operation 的持久状态是权威，SSE 或回调是传输机制。重连使用游标/Last-Event-ID（若服务实现）补发，必要时重新 GET 最新状态；重复事件按事件 ID 去重。前端看到通知不等于业务系统事务已提交。
