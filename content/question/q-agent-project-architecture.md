{"id":"q-agent-project-architecture","title":"你的 Agent 项目架构是什么？","type":"question","category":"Agent 工程","date":"2026-12-17","summary":"按六个功能模块说明工单从接入、执行到交付和评测的过程。","tags":["Agent Harness","Router","Dispatcher"],"related":["archive-satellite-agent","q-agent-project-intro","q-agent-harness-runtime-architecture","q-agent-project-rsi"],"stage":"个人项目","status":"initial","source":"用户提供的《Agent Harness 架构图与面试问答》最终统一版","updatedAt":"2026-12-17T06:08:49.635Z"}

## 参考回答

我们整个项目主要由六个核心模块组成：**服务接入与任务管理、异步调度与持久化、Agent 核心执行、基础资源与能力支撑、运行观测与业务交付，以及评测与持续演进。** 它们是功能模块，不是六个依次调用的架构层。

**01 服务接入与任务管理。** 我们自研了 Router，对外提供统一的 Task API，负责 API Key 鉴权、幂等受理、Task 和 Operation 管理，以及状态、结果查询和取消控制。任务受理时会冻结模型、Skills 和工具权限等能力配置，生成不可变能力快照，避免排队期间配置变化影响已受理的任务。

**02 异步调度与持久化。** Task 对应一个可以持续交互的业务任务，Operation 对应一次输入的执行单元，Session 则是单次 Operation 的 Pi 运行会话。我们使用 PostgreSQL 持久化任务状态、事件、历史和结果，Dispatcher 通过 `FOR UPDATE SKIP LOCKED` 及持久化占用标记领取队头 Operation，再由 Worker 执行。实现不同 Task 并行、同 Task 串行，并结合租约和 Fencing Token 处理执行者失联与过期回写问题。

**03 Agent 核心执行。** 我们基于 Pi Coding Agent 及其 SDK 进行二次开发，复用 `pi-coding-agent` 的 Session、`pi-agent-core` 的 Agent Loop，以及 `pi-ai` 的模型通信能力。自研 Runtime Adapter 根据能力快照装配 Session，加载历史、Skills 和工具。围绕原生 Loop 实现 ReFold 渐进式上下文折叠、原文按需回读、跨 Operation Handoff，以及工具校验、权限控制、重试、预算和执行保护等机制，主要解决长任务的上下文管理与执行稳定性问题。

**04 基础资源与能力支撑。** Skills 封装专家排查方法并加载到 Session；MCP 提供实时业务数据查询，RAG 通过 BM25 和 Embedding 双路召回、RRF 融合获取领域知识，并以 MCP 方式封装；Bubblewrap 提供 Python、Node 的受限执行环境。模型侧基于 vLLM 部署 Qwen3.8-27B NVFP4，通过 FP8 KV Cache 和 MTP 等技术，在 48GB 显存环境下支持长上下文及并发推理。

**05 运行观测与业务交付。** 平台记录任务状态和 Execution Trace，包括模型与工具事件、Token、耗时和异常等信息，通过 Router API 提供进度和结果查询。工单 Agent 最终输出包含诊断结论、证据和处置建议的报告，由运维人员审核并完成工单分派。

**06 评测与持续演进。** 我们采用 EDD 的思路，结合端到端影子评测、专家 Rubric、执行轨迹分析及关键能力专项评测，发现 Bad Case 并迭代 Harness 和领域能力。同时正在规划 RSI，借鉴 ACE 的结构化经验组织与增量更新思想，设计事件驱动的经验学习 Agent，通过 Embedding 召回相关经验、LLM 比较决策、结构化 Delta 局部更新，经验证后发布经验，供后续 Task 检索复用。

## 平台总体架构

![图1 Agent Harness 平台总体架构](/media/harness-platform-rsi.svg)

*图 1　平台总体架构。编号 01～06 与下方口述顺序一一对应。实线表示执行或调用，绿色虚线表示状态、结果及工程迭代反馈，棕色虚线表示规划中的 RSI。*

## 模块职责与图中组件对照

| 编号 | 图 1 一级模块 | 关键组件 | 主要职责 |
| --- | --- | --- | --- |
| 01 | 服务接入与任务管理 | 业务系统、Router、Task API、能力快照 | 受理、鉴权、幂等、管理和查询 |
| 02 | 异步调度与持久化 | PostgreSQL、Dispatcher、Worker | 领取、并发控制、租约、状态与事件持久化 |
| 03 | Agent 核心执行 | Runtime Adapter、Pi Session、Agent Loop、Context Hook、pi-ai | 装配、模型工具循环、上下文与执行治理 |
| 04 | 基础资源与能力支撑 | Skills、vLLM、MCP、RAG、Sandbox | 领域指导、模型推理、证据查询和受限计算 |
| 05 | 运行观测与业务交付 | Task 状态、Execution Trace、报告、人工审核 | 观测、溯源、结果交付 |
| 06 | 评测与持续演进 | 离线评测、工程优化、RSI（规划） | 评测驱动迭代及跨任务经验学习 |

## 考察点与追问

### Router 和 Dispatcher 分别负责什么？

Router 负责受理请求、创建 Task/Operation、冻结能力配置、管理任务和提供查询接口；Dispatcher 负责从已受理的持久化任务中领取可执行的 Operation，交给 Worker 运行。没有把 Router 描述为 Workflow 编排引擎：故障调查路径由 Agent Loop 动态决定。

### 为什么同一个 Task 串行、不同 Task 并行？

同一 Task 的后续 Operation 依赖前次成功提交的历史和 Handoff，同时执行可能造成历史分叉或覆盖。Dispatcher 在短事务中锁定候选 Task，检查没有活跃占用，再领取序号最小的 queued Operation，写入占用、Worker 身份和租约后提交。行锁只用于原子领取，模型推理不持有长事务。真正维持整个执行期间互斥的是持久化占用标记。不同 Task 可以被不同 Worker 并行处理。

### Worker 崩溃后如何保证一致性？

租约用于识别失联和回收所有权，Fencing Token 用于拒绝旧 Worker 的迟到回调。提交结果前重新校验 Worker 身份、占用状态和令牌；恢复时还需要确认旧执行者退出，避免单纯租约到期便重复执行。恢复不等于从任意模型 Token 或工具动作精确续跑。

### 为什么不直接把业务任务绑定 Pi Session？

Session 是运行时对象，Task 是可持续交互的持久业务对象。每个 Operation 创建独立 Session，通过已提交事件与 Handoff 重建历史。这样服务端可以独立于客户端连接和进程内会话管理任务生命周期。

### 运行观测与评测有什么区别？

运行观测记录发生了什么，提供执行事实；评测用固定任务、成功标准、专家反馈等判断执行得好不好，并定位可改进的问题。图 1 中模块 05 给模块 06 提供证据，后者的离线工程优化再反馈到 Harness。
