{"id":"archive-satellite-agent","title":"卫星物联网告警研判 Agent：项目概况与证据索引","type":"knowledge","category":"项目档案","archiveProject":"satellite-agent","date":"2026-12-02","summary":"从真实告警、工单分析出发，定位 Router 执行、取证和上下文实验证据。","tags":["告警研判","Router","项目档案"],"related":["archive-satellite-router","archive-satellite-operations","archive-satellite-context","archive-local-vllm"],"source":"skdy-agent-acceptance；核对提交 9ad39c8 和 2026-11-24 至 11-26 的记录","factStatus":"实现与验收边界见正文"}

## 项目解决的实际问题

已有告警或工单给出了症状，值班人员仍要确定对象、事件窗、指标及历史处置，才能说明影响范围和可能原因。项目通过任务入口接收问题，经代理运行时调用运维 MCP，整理为可追溯的研判报告。使用边界以查询、分析与交付为主；历史工单中的现场动作是人员或外部系统的记录。

用户确认全面负责本项目。该口径说明整体职责；使用的 Pi 运行时、依赖能力和每一项已实施业务行为以实际代码和记录界定。

## 三条可以从证据回看设计的主线

| 主题 | 能查证的实现或结果 | 去向 |
| --- | --- | --- |
| 接口演进与执行状态 | 旧 Integration、旧 AaaS 与 Router 在历史记录中并存；Router 将 Task 与 Operation 分离，具有冻结配置、任务占用和取消 | [Router 调度与接口边界](#/doc/archive-satellite-router) |
| 真实告警取证 | 2026-11-26 前的开发库有接口、模型报告和 MCP 审计，覆盖卫星与平台侧告警；个别记录存在证据缺口 | [告警和工单研判](#/doc/archive-satellite-operations) |
| 长任务上下文 | ReFold 与 Handoff 有独立执行机制，留有隔离真模型对照、版本迁移及开发服务验收 | [上下文实现与实验](#/doc/archive-satellite-context) |

推理试验使用的本地模型参数、权重和缓存容量见[推理部署档案](#/doc/archive-local-vllm)。业务 MCP 与通用 RAG MCP 都是服务接入，但没有从本项目记录推定两者已在生产任务中串联。

## 证据状态

提交基线为 `9ad39c8`。调查时 Router 凭据、契约等文件存在未提交改动，档案中的稳定口径以已提交版本和可追溯验收为准。历史联调不是生产 SLA。当前没有监控平台实际调用节点的验证记录或生产上线规模、长期正确率、人工节约量。正式简历原件未找到；项目名称与全面负责的口径由用户确认。
