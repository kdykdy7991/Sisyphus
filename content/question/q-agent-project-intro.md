{"id":"q-agent-project-intro","title":"简单介绍一下你的 Agent 项目？","type":"question","category":"求职与项目经历","date":"2026-12-17","updatedAt":"2026-12-17T06:08:49.635Z","summary":"以卫星物联网告警工单为例，介绍 Agent Harness 平台如何辅助初判、支撑长任务执行，以及如何衡量业务效果。","tags":["Agent Harness","卫星物联网","故障诊断","Pi"],"related":["q-pred-project-intro","q-agent-task-recovery","q-agent-project-evaluation","archive-satellite-agent","q-agent-project-architecture","q-agent-harness-runtime-architecture","q-agent-project-rsi"],"stage":"个人项目","status":"initial","factStatus":"经领域专家评审，调查报告的业务可用率为 78.3%，该统计口径已由用户核实。"}

## 参考回答

**业务痛点。** 我们做的是一个面向企业内部的 Agent Harness 平台，目前主要落地在卫星物联网故障诊断场景。传统的故障排查需要运维人员反复切换监控、资产和工单系统，查询设备状态、运行日志和历史案例，比较依赖专家经验。因此，我们希望让 Agent 自主完成调查，生成有证据支撑的报告，辅助运维人员完成工单初判，同时沉淀一套可以被其他业务复用的执行平台。

**基本功能。** 平台通过统一 Task API 提供 Agent 服务，业务系统提交工单后，Agent 根据领域 Skills 和实际调查结果自主选择排查路径，通过 MCP 获取实时业务数据，通过 RAG 检索领域知识，最后生成包含诊断结论、支撑证据和处置建议的报告。平台支持异步执行、连续追问、执行轨迹查询和上下文延续，最终由运维人员审核并完成工单分派。

**核心设计。** 整体包含六个模块：服务接入与任务管理、异步调度与持久化、Agent 核心执行、基础资源与能力支撑、运行观测与业务交付、评测与持续演进。技术上，我们基于 Pi Coding Agent 及其 SDK 进行二次开发，复用 Session、Agent Loop 和模型通信能力，重点建设服务化 Router、Task 与 Session 解耦、PostgreSQL 并发调度、ReFold 渐进式上下文折叠、跨 Operation Handoff、工具权限和受限执行机制。模型侧基于 vLLM 实现内网部署。我们还在规划借鉴 ACE 的 RSI 机制，通过事件触发的经验学习 Agent 和结构化经验条目的增量更新，实现跨 Task 的经验复用。

**量化结果。** 在长工具轨迹专项实验中，累计 Token 消耗降低约 **65.6%～67.7%**，多轮任务执行完成率从 **74% 提升到 98%**。在业务层面，我们选取了 **200 条真实工单**开展影子评测，通过领域专家评审，调查报告的业务可用率达到 **78.3%**，人工辅助初判平均耗时从 **31.4 分钟缩短至 17.1 分钟**。

## 对应架构图

![图1 Agent Harness 平台总体架构](/media/harness-platform-rsi.svg)

*图 1　六个功能模块组成服务化执行平台；观测、评测与规划中的 RSI 形成反馈链路。*

## 考察点与追问

- 为什么需要自研 Harness？通用 Pi 执行循环与企业服务的任务生命周期、权限、可靠性、可观测性是不同层面的职责。
- Agent 自主调查如何实现？Skills 给出领域方法，MCP 提供实时事实，RAG 提供知识，Pi Agent Loop 根据工具反馈动态决策。
- 为什么保留人工审核？工单分派涉及业务风险，Agent 负责证据调查和建议，运维人员保留最终决策权。
