{"id":"q-interview-002","title":"介绍你的 Agent 平台：业务需求、架构、个人贡献与实际价值","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第二批面经整理：介绍你的 Agent 平台：业务需求、架构、个人贡献与实际价值","tags":["Agent"],"related":[],"stage":"个人项目","status":"initial","updatedAt":"2026-12-03T05:45:23.000Z","source":"用户提供的第二批面经审核稿"}

## 参考回答
我负责建设的是面向卫星物联网告警研判的企业 Agent 平台。以前工单到达后，运维人员需要在测运控、卫星参数、PaaS 节点及终端通信等系统间查询信息，根据经验定位原因，调查链路随故障而变化，固定流程很难覆盖所有证据组合。平台希望把多源信息调查和初步研判自动化，向工单系统返回原因、证据和处置建议，由人员审核与分派，而不是由模型直接执行高风险操作。

技术上我采用 Pi 作为基础执行底座，内网部署 vLLM 与本地模型；在底座之外建设统一的 Router 服务，通过 Task/Operation 抽象接收异步任务，采用 PostgreSQL 持久化和多 Worker 调度。平台统一管理模型配置、Skills、MCP、凭据与工具权限，并冻结 Run 配置、记录执行历史，控制工具调用、超时和取消。我还围绕长工具轨迹设计上下文局部折叠与跨 Operation 的 Handoff，减少重复传输历史并保留证据回读能力。

我的核心贡献不是从头训练通用大模型或重写整个 Agent Loop，而是将现成执行能力扩展为可接入业务、可控制权限、可恢复和可追溯的内网 Agent 服务。业务效果应通过真实工单、专家评审和人工辅助研判时间来衡量，而不是仅展示模型生成报告的能力。

## 深入理解：架构如何支撑需求
![平台分层](/media/batch02-platform.svg)

| 需求 | 对应设计 | 为什么不能只用 CLI |
|---|---|---|
| 外部业务持续提交工单 | Router API、Task/Operation | 单次交互 CLI 不提供稳定业务任务契约 |
| 长时间调查 | PostgreSQL + Worker | HTTP 请求不应长期占用执行连接 |
| 内网数据与模型 | 本地 vLLM、内网 MCP | 满足部署及数据边界 |
| 调用方授权 | API Key 策略、Run allowed_tools | Prompt 不能承担授权 |
| 证据可信与追溯 | 工具结果、历史、结构化报告 | 仅最终文本不能解释研判依据 |
| 长历史 | Run 内压缩、跨 Operation Handoff | 模型窗口和资源有限 |

关键业务链路：工单系统提交任务 → Router 认证和持久化 → Worker 领取 → Pi Session 依据授权查询 MCP/RAG → 报告提交 → 工单系统取得结果并人工审核。

为什么叫平台？核心不在 Web 页面数量，而在统一任务协议、复用执行底座、可配置工具/Skill/模型和运行时治理。不同告警场景可以组合不同的工具与 Skill，不必复制整套调度器。但不要把这种架构复用能力说成已经建设了多个独立 Copilot 产品。

## 实际价值如何表达
建议准备三类证据：

- 业务：专家判定报告可用性、证据准确性、人工辅助研判耗时；说明样本、人工审阅标准及对照基线。
- 工程：任务恢复、取消竞态、工具越权拦截、并发领取等测试。
- 性能：长轨迹累计 Token、任务完成率、缓存命中与延迟；必须说明测量场景，不能把特定轨迹结果推广至全部业务。

用户问“与普通 XX 相比改了什么”时，选择一条因果清晰的机制深入讲：原问题 → 方案 → 如何验证 → 代价。具体上下文优化答辩见 [q-interview-030-1](#/doc/q-interview-030-1)。仅有架构设计或测试计划的指标不要报成实测。

## 可能追问
**Q：如果有多个业务团队要用 Agent，如何复用？** 将任务调度、模型适配、权限、日志和工具执行作为公共底座，业务侧配置 Skill、工具集合、报告 schema 与验收策略；配置隔离不等于完整多租户隔离。

**Q：你自己做的与 Pi 提供的分别是什么？** Pi 提供基础 Agent 执行机制，平台建设业务接口、异步任务、治理、持久化以及上下文优化等；对具体改动用模块和验证证据回答。

**Q：为什么不用 Claude Code、Codex？** 不是否定其长任务能力，而是业务接入、内网本地模型和平台控制边界不同。参见 [q-agent-platform-build-or-extend](#/doc/q-agent-platform-build-or-extend)。

## 关联题
[q-agent-workflow-boundary](#/doc/q-agent-workflow-boundary)、[q-agent-router-runtime-roles](#/doc/q-agent-router-runtime-roles)、[q-interview-021-3](#/doc/q-interview-021-3)、[q-interview-006](#/doc/q-interview-006)。

## 补充追问

**追问：Agent 系统与传统后端架构有哪些不同？** 常规后端的身份认证、事务、数据一致性、限流、监控仍适用；新增的难点是模型非确定性、动态工具路径、长上下文、提示注入、Token 预算、结果证据与语义验收。架构上把 LLM 决策置于确定性 Runtime 内；业务状态以数据库/工具服务为准，模型输出不能直接改变权限或宣告验收成功。项目实际采用 Pi 执行底座、多 Worker 调度，不把它等同于多 Agent 协作。关联 [q-interview-006](#/doc/q-interview-006)、[q-interview-061](#/doc/q-interview-061)、[q-interview-072](#/doc/q-interview-072)。

## 补充追问

**追问：你的项目采用什么 Agent 架构，是单 Agent 还是 Multi-Agent？**

核心场景是卫星物联网告警工单的自动研判。Router 接收业务系统提交的任务并实施 API Key 授权，Worker 领取任务，使用 Pi Agent 执行模型推理和 MCP 工具调用，最终生成结构化研判报告并持久化。每次 Operation 使用独立 Session，不应把多 Worker 并发误称为多 Agent 协作。除非实际实现了任务内的子 Agent 委派、独立上下文及结果汇总，否则按单 Agent 执行模型描述。平台负责复用模型、工具、Skill、调度与审计能力；业务目标和验收标准由领域定义。
