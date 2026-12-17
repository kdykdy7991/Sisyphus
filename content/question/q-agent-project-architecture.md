{"id":"q-agent-project-architecture","title":"你的 Agent 项目架构是什么？","type":"question","category":"Agent 工程","date":"2026-12-17","summary":"说明平台内部的任务管理、异步调度和 Agent 执行如何与工单系统、模型及 MCP 服务协作。","tags":["Agent Harness","Router","Dispatcher"],"related":["archive-satellite-agent","q-agent-project-intro","q-agent-harness-runtime-architecture","q-agent-project-rsi"],"stage":"个人项目","status":"initial","source":"用户提供的《Agent Harness 架构图与面试问答》系统边界修订版","updatedAt":"2026-12-17T06:43:40.569Z"}

## 参考回答

我们整个项目是一套服务化的 Agent 执行平台。**平台内部主要分为服务接入与任务管理、异步调度与持久化、Agent 核心执行三个部分，外部连接模型和业务能力服务。**

**01 服务接入与任务管理。** 我们通过一个统一的服务接入与任务管理模块（Router），对外提供 Agent 服务，负责身份鉴权、任务生命周期管理和运行配置。不同业务可以配置各自的模型、工具、Skills 和执行策略，共用同一套 Harness。任务受理时会冻结本次运行配置，业务系统也可以通过统一接口查询进度和结果。

**02 异步调度与持久化。** 考虑到 Agent 任务执行时间较长，我们采用异步任务队列和多 Worker 的执行架构，业务系统提交任务后即可获取任务 ID，不需要持续等待。为了支持持续交互，我们将一个业务任务定义为 Task，每次输入对应一个 Operation，每个 Operation 创建独立的 Agent Session。调度上支持不同 Task 并行、同一个 Task 内的 Operation 串行，同时将任务状态、执行轨迹和结果持久化，支持进度查询、异常处理和后续交互。

**03 Agent 核心执行。** 我们基于 Pi Coding Agent 进行扩展，复用其 Agent Loop、会话管理和模型通信能力，通过运行时适配层（Runtime Adapter）装配每次执行所需的模型、领域指导、工具和历史上下文。针对长任务中的上下文膨胀问题，我们引入渐进式上下文折叠机制（ReFold），并保留完整历史供按需回读；针对跨轮次的信息延续问题，我们引入上下文交接机制（Handoff）。同时通过工具权限、执行预算和异常保护等机制，保障 Agent 的执行稳定性和安全性。

**04 外部能力服务。** 模型侧采用本地化推理服务，满足企业内网环境的需求。业务侧通过 MCP 获取监控、告警等实时数据，通过封装为 MCP 服务的 RAG 检索领域知识和历史案例，配合运行时加载的 Skills，为 Agent 的自主调查提供支撑。

以卫星物联网故障诊断为例，Agent 完成调查后生成带有证据和处置建议的报告，平台保存结果，业务系统通过 API 获取报告，再由运维人员审核和分派工单。

如果面试官继续询问规划中的架构扩展，可以再介绍 RSI；它不是现有运行链路的必要环节。

## 对应架构图

![图1 Agent Harness 平台总体架构](/media/harness-platform-boundary.svg)

*图 1　平台内部包括三个核心部分（01～03），外部能力服务（04）支撑 Agent 执行。工单系统通过统一 API 提交任务并获取结果；RSI 是独立的规划扩展，不计入现有运行架构。*

## 模块与图中组件对照

| 编号 | 图 1 模块 | 关键组件 | 职责 |
| --- | --- | --- | --- |
| 01 | 服务接入与任务管理 | Router、Task API、能力快照 | 受理、鉴权、幂等、配置冻结、状态及结果查询 |
| 02 | 异步调度与持久化 | PostgreSQL、Dispatcher、Worker | 任务队列、并发控制、租约、执行状态、事件、历史和结果持久化 |
| 03 | Agent 核心执行 | Runtime Adapter、Pi Session、Agent Loop、Context Hook、pi-ai、受控工具、Sandbox | 运行环境装配、上下文管理、模型工具循环、执行治理 |
| 04 | 外部能力服务 | 本地推理服务、MCP 服务（实时数据、RAG） | 模型推理、领域知识与实时证据查询 |

业务系统在平台边界之外；Skills 是运行配置与领域指导资源，Sandbox 是平台内部受限执行环境。执行观测由模块 02 记录事实、模块 01 提供查询，不额外假定存在独立的观测服务。EDD、影子评测和工程迭代属于开发活动，不作为平台运行组件。

## 考察点与追问

### Router 和 Dispatcher 分别负责什么？

Router 是对外的服务接入与任务管理模块，负责受理请求、创建 Task/Operation、冻结能力配置及查询控制。Dispatcher 是后台调度器，负责从持久化任务队列中领取可执行 Operation，由 Worker 执行。故障排查步骤由 Agent Loop 中的模型根据实际结果决定，不由 Router 编排。

### 为什么用 PostgreSQL 任务队列，而不是 Kafka？

我们的任务属于长耗时、强状态管理的 Agent 任务，主要瓶颈在推理和工具执行。基于 PostgreSQL 的持久化任务队列可以在同一事务内完成任务创建、配置快照与入队，也方便实现同 Task 串行、取消及租约管理。若引入 Kafka，仍需维护业务状态，并处理消息与数据库的一致性。现阶段无需为了队列吞吐量增加一套中间件；这个选型理由是结合当前架构的工程解释，不代表已经做过 Kafka 对照压测。

### 如何保证同 Task 串行、不同 Task 并行？

Dispatcher 在短事务中通过 `FOR UPDATE SKIP LOCKED` 锁定候选 Task，检查没有活跃占用，再领取序号最小的 queued Operation，写入占用、Worker 身份和租约后提交。行锁只用于原子领取，模型推理不持有长事务。执行期间由持久化占用标记维持互斥。不同 Task 可以被不同 Worker 并行处理。

### Worker 崩溃后如何保证一致性？

租约用于识别失联和回收所有权，Fencing Token 用于拒绝旧 Worker 的迟到回写。提交结果前核验 Worker 身份、占用状态和令牌；恢复时还需确认旧执行者退出，避免仅因租约到期便重复执行。恢复不等于从任意模型 Token 或工具动作精确续跑。

### 为什么不直接把业务任务绑定 Pi Session？

Task 是可以持续交互的业务对象，Session 是单次 Operation 的运行时对象。每个 Operation 创建独立 Session，通过同 Task 已提交事件和 Handoff 重建历史，因此业务生命周期不依赖客户端连接或进程内会话。

### 如何获得任务的进度和报告？

Worker 在执行期间持续记录 Event 与 Usage，终稿和成功 Handoff 随 Operation 结果提交；Router 通过任务、Operation 和事件接口对外提供查询，业务系统获取报告后完成审核和分派。运行观测与报告交付是上述组件协作实现的能力，不是新增的独立平台服务。

### EDD 和 RSI 在架构中的位置是什么？

EDD 是开发方法，评测基于轨迹、报告和专家反馈，结果用于离线优化，不属于线上运行模块。RSI 则拟新增事件触发器、经验学习 Agent 和结构化 Playbook，通过独立异步学习链路向后续 Task 提供经验。它作为规划扩展单独展示，见图 3。
