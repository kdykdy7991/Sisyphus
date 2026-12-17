{"id":"q-agent-harness-runtime-architecture","title":"你的 Agent Harness 核心运行机制是如何实现的？","type":"question","category":"Agent 工程","date":"2026-12-17","summary":"说明 Operation 执行前的装配、Pi Session 内的循环和执行后的结果提交。","tags":["Agent Harness","Pi","ReFold","Handoff"],"related":["archive-satellite-agent","q-agent-project-architecture","q-agent-task-recovery"],"stage":"个人项目","status":"initial","source":"用户提供的《Agent Harness 架构图与面试问答》系统边界修订版","updatedAt":"2026-12-17T06:43:40.569Z"}

## 参考回答

我们的 Harness 核心运行可以按**执行前、执行中和执行后**三个阶段理解。

**执行前，** 后台 Worker 领取任务后，通过运行时适配层（Runtime Adapter）装配本次执行所需的模型、领域指导（Skills）和授权工具。如果是同一 Task 的后续 Operation，还需要从已提交的历史和上下文交接信息（Handoff）重建上下文，完成必要校验后创建独立的 Pi Session。

**执行中，** 我们复用 Pi 的 Agent Loop，由模型根据当前上下文决定是继续调用工具还是输出结果。针对长任务的上下文膨胀，在每次模型调用前通过上下文钩子应用渐进式上下文折叠机制（ReFold），并保留完整历史供模型按引用回读。工具调用经过参数与权限校验，再访问 MCP、RAG 或本地受限执行环境，结果回填给模型继续决策。执行预算、取消、超时和异常保护贯穿整个过程。

**执行后，** Session 返回终稿或异常结果，由平台校验执行权、记录终态。成功执行时，报告和 Handoff 一起持久化，供后续 Operation 使用；失败或取消的执行记录仍然保留，但不作为成功交接继承。整个过程中，Worker 持续记录执行事件和用量，业务系统可以通过任务接口查询状态和最终结果。

## 对应架构图

![图2 Agent Harness 核心运行架构](/media/harness-runtime-boundary.svg)

*图 2　展开总体架构模块 03，并展示与任务持久化、能力支撑的交互。核心边界是执行前装配、Pi Session 内的模型与工具循环、Session 外的结果提交。*

## 考察点与追问

### 哪些能力来自 Pi，哪些是平台扩展？

| Pi 原生能力 | 平台扩展与策略 |
| --- | --- |
| pi-coding-agent：Session、扩展机制 | Runtime Adapter、运行环境与能力快照装配 |
| pi-agent-core：Agent Loop、消息状态、工具循环 | ReFold 策略、历史回读、跨 Operation Handoff、执行保护 |
| pi-ai：模型通信与 Provider 适配 | 服务化 API、异步调度、权限与凭据治理、结果持久化 |

ReFold 借助 Pi 的 Context Hook 执行；不是重新实现 Agent Loop，也不是把上下文折叠等同于模型权重或 KV Cache 修改。图中 `convertToLlm / 模型请求` 通过 `pi-ai` 访问模块 04 的本地模型服务；`pi-ai` 属于模块 03 的 Pi 能力。

### Pi 的模型与工具循环如何接入上下文策略？

`pi-coding-agent` 提供 Session 和扩展机制，`pi-agent-core` 提供 Agent Loop。模型请求前，`transformContext` 调用 Context Hook，应用 ReFold 的上下文投影，再通过 `convertToLlm` 转为模型消息，使用 `pi-ai` 进行模型通信。工具执行结果按 `toolCallId` 回填；收到截断或无效参数时不执行对应工具。Handoff 是平台在 Session 装配前读取、在成功结果提交时保存的交接数据。

### ReFold 是怎么做局部折叠的？

在模型调用前基于已完成的 Step 建立折叠候选边界，保留最近 3 个完整 Step，并以 3 步为单位推进。候选旧步骤需结合模型提供的标记及运行时校验，满足条件后才折叠，替换时保持工具调用与结果配对完整。折叠后的卡片保留证据引用，原文仍持久化；模型可通过 `restore_history` 读取。边界稳定有助于减少频繁重写前缀带来的 Prefix Cache 扰动，但不保证每次都命中缓存。

### Handoff 和历史回读有什么关系？

Handoff 包含结论、进展、证据引用、未完成事项、约束及回读范围。成功 Operation 的交接与终稿同事务提交。下一次 Operation 校验 Handoff 的结构、终稿一致性与源事件引用，必要时从已提交原始事件重建；较早交接可以只投影索引和回读句柄。历史回读用于需要细节时恢复证据，受权限、范围和预算约束，不会重新执行原业务工具。

### 模型返回了不完整的工具参数怎么办？

不执行被截断或参数校验不通过的工具请求；根据错误类型返回可供模型纠正的失败反馈，或终止不安全的执行。工具重试应遵循幂等性、错误类型及预算，不能对所有失败无限重试。循环检测、提前终止保护的具体启用策略及阈值需以实际代码与评测记录为准；图中表示治理职责，而不是承诺每类异常均可自动恢复。

### 三种上下文机制有什么区别？

| 机制 | 范围 | 数据对象 | 作用 |
| --- | --- | --- | --- |
| ReFold | Operation 内 | 已完成工具轨迹的上下文投影 | 控制长轨迹开销 |
| Handoff | 同 Task 跨 Operation | 成功交接、已提交历史 | 延续任务状态和证据 |
| RSI（规划） | 跨 Task | 经验证发布的结构化策略经验 | 改善未来调查策略 |

RSI 的经验检索是规划中的新 Task 初始化输入，单独见图 3，不替换原始执行历史，也不继承其他 Task 的业务事实或授权。
