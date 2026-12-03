{"id":"q-agent-router-runtime-roles","title":"在异步 Agent 服务中，Router、Worker、Agent Runtime 和 Agent Loop 的职责如何划分？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用请求生命周期区分入口分发、任务调度和执行决策。","tags":[],"related":["agent-runtime-loop","agent-service-operations"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q118、Q145、Q147；K193、K219、K223、K237；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:04:14.000Z"}

## 参考回答

我将平台拆成入口、调度执行和模型决策三个主要层次，并由 Runtime 管理每次执行的边界。Router 是业务入口，接收任务或补充输入，做认证、参数检查、配置绑定，持久化任务与执行请求，并提供查询、事件和取消接口。它不直接在 HTTP 请求内完成长时间推理。

Worker 负责从持久化任务队列领取 Operation，获得执行所有权，构造运行环境，启动 Agent Runtime，并提交结果或异常状态。Runtime 负责会话构建、工具权限、调用轮次、超时、取消和执行事件等控制；Agent Loop 负责根据模型响应调用工具、接收结果、继续推理直至完成或触发限制。

在我们的设计里 Task 是跨输入持续存在的业务任务，Operation 是一次输入对应的执行单元，Run 绑定实际执行的配置快照。多个 Worker 通过 PostgreSQL 行锁和 SKIP LOCKED 领取工作项。取消先持久化，再停止执行；迟到结果不能覆盖取消状态。这样可以将不确定的模型决策放在确定性的执行控制中。

## 深入理解

`FOR UPDATE SKIP LOCKED` 允许并发 Worker 跳过已经被其他事务锁住的工作项。领取应在短事务内原子变更状态，不宜长时间持有数据库事务覆盖完整推理过程。若需要防止崩溃或租约过期后的旧 Worker 提交，使用 attempt/version 条件更新等 fencing（隔离旧执行）机制；是否已实现需核实。

| 层次 | 负责 | 不负责 |
|---|---|---|
| Router | 接收、认证、受理、状态查询 | 模型自由决策 |
| Worker | 领取、运行、提交、恢复协调 | 业务推理路径 |
| Runtime | 策略、上下文、工具权限、终止 | 改写业务事实 |
| Loop | 模型与工具交互 | 全局调度、授权决策 |

Router 不是单纯的 LLM 模型路由，也不是同义于 HTTP 反向代理。

![Agent 机制示意图](/media/batch01-router.svg)

## 项目实践与事实边界

资料记录：Task/Operation/History、PostgreSQL 行锁与 SKIP LOCKED、多 Worker、5 态工作项、Run 冻结、取消先落事实、执行期间新输入进入下一 Turn。未确认具体租约/心跳或 fencing 实现，不冒充既有功能。

## 可能追问

**Q1：为什么不用 Redis 或 MQ？**

当前单机内网及规模下，数据库持久化状态与原子领取能降低运维复杂度；高吞吐、独立消费组或跨服务解耦需求上升时重新评估 MQ。

**Q2：SKIP LOCKED 是否保证不重复执行？**

只保证领取事务期间的行锁互斥，无法独立覆盖崩溃、重领与外部副作用；还需状态更新条件和幂等设计。

**Q3：新输入为什么不直接注入正在执行的 Turn？**

避免并发修改正在使用的上下文及执行策略；在明确的下一执行边界合并，并在需要时支持显式取消。

## 参考来源

- [Microsoft Azure — Event Sourcing Pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。

## 补充追问

**追问：画出你们 Agent 的核心执行链路。**

工单输入 → Router 认证与持久化 Task/Operation → Worker 原子领取 → Run 配置绑定及 Pi Session 初始化 → 模型/工具循环（Runtime 执行授权、参数与预算检查）→ Turn 提交及报告生成 → 工单系统查询并审核。关键是区分模型决策、业务状态的权威存储、执行控制和任务调度，不把 Router 误解为模型选择器。关联第二批 [q-interview-021-3](#/doc/q-interview-021-3)（外部系统接入）。

## 补充追问

**追问：模块分层与执行时序有何区别？** 分层描述静态职责与依赖，时序描述一次任务的动态调用顺序。Router 受理 → Worker 领取 → Runtime 初始化 → 模型/工具循环 → Turn 提交 → 结果查询。Runtime 与工具层的校验在每次调用中反复发生，不是按模块只执行一次。新输入的详细机制见本批 [q-interview-043-1](#/doc/q-interview-043-1)。

## 补充追问

核心执行架构已包含 Router、调度 Worker、Agent Runtime/Loop、工具执行器、持久化和观测组件。可补充一次告警从工单入口、任务排队、冻结快照、Worker 领取、工具调查到结构化报告的顺序，说明架构图描述静态职责，时序图描述动态执行。删除当事人日历函数级组件追问，不新增架构主问题。

## 补充追问

### 从输入到信息提取的执行顺序
以告警工单为例：Router 校验调用权限及输入、创建任务与 Operation，Worker 领取并恢复运行配置和有效交互历史，内核根据工单及工具结果逐轮推理，Tool Executor 按授权执行 MCP 查询，最终形成结构化报告并持久化。信息提取只是可能出现的一步，证据不完整时还需要按需补证；不应把整个执行链描述为一次固定的文本抽取。消息级执行参考 [q-react-loop-execution](#/doc/q-react-loop-execution)。
