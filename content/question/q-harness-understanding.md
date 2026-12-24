{"id":"q-harness-understanding","title":"你怎么理解 Harness？","type":"question","category":"Agent 工程","date":"2026-12-24","summary":"用 Agent = Model + Harness 界定模型与 Harness 的分工，说明 Harness 在能力扩展、执行可靠性、过程可控性三方面解决的问题，并以任务调度、Session 管理、Refold、Handoff、Sandbox、Trace 等工程实践说明 Harness Engineering 的价值。","tags":["Harness","Harness Engineering","Agent 系统","上下文管理","执行治理"],"related":["q-agent-system-core-modules","q-agent-harness-runtime-architecture","q-agent-platform-build-or-extend","q-ctx-assembly","q-agent-fault-triage"],"stage":"核心原理","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿的归纳框架，不是本人面试记录；文中「我们的 Agent 平台」为面经原话口径，具体工程实践以本人项目资料为准。","updatedAt":"2026-12-24T06:19:08.000Z"}

## 考察意图

这是一道概念界定题。面试官想确认候选人是否把 Harness 当成「提示词或框架」这类模糊说法，还是能说清它与模型的分工边界、具体解决哪几类问题，以及这些机制在平台里如何落地。回答宜先给公式定边界，再分三方面讲职责，最后落到工程价值。

## 参考回答

我理解 Harness 是围绕大模型构建的一套执行与治理机制，让模型能够在真实业务环境中可靠、可控地完成任务。

可以用一个简单的公式理解：

$$
Agent = Model + Harness
$$

模型负责理解、推理和决策，Harness 负责提供执行环境、组织上下文、执行工具调用、管理任务状态，并对整个执行过程进行约束和验证。

Harness 主要解决三个方面的问题：

- **能力扩展**：通过 Tools、MCP、Skills 等机制，让模型具备访问外部信息和执行操作的能力。
- **执行可靠性**：通过上下文管理、状态持久化、异常恢复和循环检测，保障任务持续执行。
- **过程可控性**：通过权限控制、沙箱隔离、执行追踪和结果评测，控制执行风险并持续优化。

![Harness 的三方面问题与工程落点：能力扩展、执行可靠性、过程可控性各自对应的机制与平台实践](/media/q-harness-understanding.svg)

在我们的 Agent 平台中，任务调度、Session 管理、Refold、Handoff、Sandbox 和 Trace 都属于 Harness 的工程实践。

我认为 Harness Engineering 的核心价值，就是在模型能力既定的情况下，通过工程设计提高 Agent 的任务完成质量、稳定性和执行效率。

## 深入理解

### 分工边界：模型管决策，Harness 管执行

模型本身只接收上下文、输出文本或工具调用意图，既不持有长期状态，也不具备访问外部系统的权限，更无法保证自己不陷入循环或输出可验证的结果。Harness 补上的正是这几件事：把外部世界接到模型面前（工具与上下文）、把一次推理延展成可持续的任务（状态与恢复）、把模型的自由决策约束在业务允许范围内（权限、沙箱与评测）。

换用更强的模型会改善推理和决策质量，但不会自动带来权限隔离、断点恢复、执行追踪和结果评测。这就是「模型可替换，Harness 需自建」的原因，具体取舍见 [企业为什么要基于已有 Agent 执行底座扩展自己的平台？](#/doc/q-agent-platform-build-or-extend)。

### 三类问题如何映射到机制

| 问题 | 关注点 | 典型机制 | 失效表现 |
| --- | --- | --- | --- |
| 能力扩展 | 模型够不够得着外部世界 | Tools、MCP、Skills、检索 | 拿不到关键数据、无法执行操作 |
| 执行可靠性 | 任务能不能持续跑完 | 上下文管理、状态持久化、异常恢复、循环检测 | 超窗、丢状态、空转、中断后无法续跑 |
| 过程可控性 | 风险能不能管住、效果能不能改进 | 权限控制、沙箱隔离、执行追踪、结果评测 | 越权操作、无法定位故障、优化无依据 |

三方面不是并列清单，而是同一条执行闭环的不同切面：能力扩展决定「能做什么」，执行可靠性决定「能不能做到底」，过程可控性决定「做得是否安全、能否验证并变好」。七个核心模块的划分见 [一个完整的 Agent 系统通常包含哪些核心模块？相比传统应用多了什么？](#/doc/q-agent-system-core-modules)。

### 价值怎么衡量

Harness Engineering 的收益应落到可观测的指标上，而不是「我们做了 Harness」本身：任务完成率与结果可用率、中断恢复与越权拦截等可靠性测试、长轨迹 Token 与执行耗时、故障能否沿 Trace 定位。评测与追踪机制见 [你的项目是如何做 Agent 评估的？](#/doc/q-agent-project-evaluation) 与 [Agent 给别人用时出故障怎么排查？](#/doc/q-agent-fault-triage)。

## 证据边界

以上为他人面经问答的归纳框架，不是本人面试记录。原回答中「在我们的 Agent 平台中，任务调度、Session 管理、Refold、Handoff、Sandbox 和 Trace 都属于 Harness 的工程实践」是面经当事人的表述；回答本人项目时应依据自己的实际实现说明，Refold 与 Handoff 的机制见 [Harness 如何实现 ReFold 渐进式局部折叠、保护关键证据并按需恢复？](#/doc/q-context)，运行机制见 [你的 Agent Harness 核心运行机制是如何实现的？](#/doc/q-agent-harness-runtime-architecture)。
