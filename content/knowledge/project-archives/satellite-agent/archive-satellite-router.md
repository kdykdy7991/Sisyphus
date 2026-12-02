{"id":"archive-satellite-router","title":"Router：Task／Operation、租约与接入验收","type":"knowledge","category":"项目档案","archiveProject":"satellite-agent","date":"2026-12-02","summary":"记录从受理到多轮执行的契约、冻结配置、并发提交和取消边界。","tags":["PostgreSQL","异步任务","能力快照"],"related":["archive-satellite-agent","archive-satellite-context","agent-service-operations","tool-retry-safety"],"source":"skdy-agent-acceptance；核对提交 9ad39c8 和 2026-11-24 至 11-26 的记录","factStatus":"实现与验收边界见正文"}

## 从历史入口到 Router

旧 Integration 和旧 AaaS 在早期样本中处理过告警及工单，Router 是后续独立的任务入口。Router 用 Task 承载可持续追踪的业务事项，每次提交或追加形成 Operation，相同 Task 下按序处理。外部调用可以先取得标识再查询状态和事件，无需把整个模型运行绑在原 HTTP 请求上。2026-11-24 的交接核查记录了实际创建与追加，不能由此断言旧入口已经退役。

![Router 将外部受理、PostgreSQL 任务占用和 Pi 运行分开，Worker 完成后按当前令牌回写](/media/archive-router-task-flow.svg)

## 从受理、领取到回写

受理时校验 Key、请求体和幂等头，持久化输入并绑定能力快照。冻结后的模型、工具授权和上下文协议沿该轮执行；后续管理配置调整有自己的生效边界。领取在数据库事务中先锁 Task，跳过已锁任务，检查未取消、没有其他 Operation 占用、有排队项；随后取该任务队头、验快照和截止时间，再登记 Worker 身份、租约与递增令牌。

每个 Operation 写入者再次锁同一 Task，核对当前占用、Worker 身份和令牌。旧 Worker 即便稍后返回，也不能用失效占用覆盖当前状态。取消同时影响持久状态和底层 Abort 路径，并拒绝继续追加。取消不等于已经产生的外部动作被撤销。源码未证明所有过期的旧操作自动重跑，租约与旧写入隔离也不能替代下游幂等。

| 已记录的接入验收 | 观察 |
| --- | --- |
| 部署主机走局域网代理 | 创建 201、追加 202，两轮模型调用均完成 |
| 幂等 | 重放返回原标识和 duplicate 标记，同键不同正文返回 409 |
| 事件与分页 | 十进制游标能续读，非法值返回 400 |
| 取消 | 重复取消保留原取消时间，新的追加返回 409 |
| MCP 与 Usage | 授权范围影响发现结果，缺少必要凭据被拒；成功轮次可读取用量 |

这些请求从部署主机发出，交接报告明确监控平台自身节点尚待实测。隔离 PostgreSQL 的 Worker 退出脚手架另外观察正常退出、强制退出和失联等锁证据；其空库实验不包含在途 Operation，不能拿来证明业务终态已结算。

## 来源

- `runtimes/pi/packages/server/src/orchestration/router-runtime.ts` 的 claim、withActive、取消路径。版本对照 `9ad39c8`。
- `runtimes/pi/packages/server/src/orchestration/router-operation-execution.ts`、`router-operation-credentials.ts` 和 `specs/002-router-v1/contracts.md`。
- `specs/002-router-v1/evidence/router-api-handoff-verification.md`、`evidence/worker-exit/README.md`。历史验证环境与当前运行状态分开。
