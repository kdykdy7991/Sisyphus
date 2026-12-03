{"id":"q-interview-006","title":"如何保证长程 Agent 任务的可靠性？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第二批面经整理：如何保证长程 Agent 任务的可靠性？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:12:33.000Z","source":"用户提供的第二批面经审核稿"}

## 参考回答
长程任务可靠性不等于让模型持续运行几个小时。关键是任务长时间运行后仍能控制成本、保持目标与证据、处理故障，并提供正确的完成语义。我的设计分为四部分：持久化任务与恢复、模型执行护栏、上下文管理、结果验收。

任务通过 Task/Operation 持久化，由 Worker 原子领取；Run 冻结执行配置。Worker 异常时，根据已提交的 Turn 判断恢复报告还是等待重试。取消先写入事实，迟到结果不得覆盖取消。模型执行时限定授权工具、校验参数和敏感凭据，设置轮次及超时限制。上下文管理采用局部折叠与 Handoff，保留历史证据以便回读。输出结构化研判报告，业务侧人工审核，不把模型自由输出当作自动处置命令。

通用 Coding Agent 也具备长任务能力，区别不是谁可以运行更久，而是我们的服务必须面向外部调用方，保证任务生命周期、权限和状态语义，并适配具体业务验收。

## 深入理解：一个故障场景贯穿护栏
假设工单调查已查询多个系统，模型正在生成报告，此时 Worker 被杀掉；工单系统随后取消该任务。

1. 受理时先持久化任务与输入，生成 Operation ID，避免业务请求一断就失去任务。
2. Worker 在短事务内 `FOR UPDATE SKIP LOCKED` 领取工作项并变更领取状态。查询锁只覆盖事务，不持有到整个模型运行结束。
3. Run 根据冻结配置初始化工具与 Session；模型调用只通过授权执行器，超时/轮次由 Runtime 检查。
4. 如果 Turn 已提交，恢复路径从已提交事实重建报告；若未提交，进入等待重试，不把半截流式文本当有效历史。
5. 用户取消后，持久化取消事实，执行器停止发起新动作；已发出的外部操作不保证撤销。最终提交必须服从状态条件，迟到结果不能反转取消。

![任务生命周期和护栏](/media/batch02-reliability.svg)

推荐补充的强健实现示例（条件更新和执行代际为设计示意，不声称现有表结构）：

```sql
UPDATE operations SET status = 'succeeded', result = :report
WHERE id = :op_id AND status = 'running'
  AND attempt = :attempt AND cancel_requested = false;
```

更新行数为 0 时，旧执行不能提交成功。`attempt` 是每次重新领取递增的执行代际，可避免已经失去执行权的 Worker 提交。若将来允许带副作用的工具，工具侧还需用同一业务操作的幂等键或状态核对来处理“已成功但响应丢失”。数据库状态条件无法独立解决外部副作用。

## 如何验证可靠性
| 注入故障 | 验收行为 |
|---|---|
| 两个 Worker 同时领取 | 一个执行所有者，不重复领取同一尝试 |
| 模型流式响应中断 | 不执行不完整工具参数，不提交半截 Turn |
| Worker 在提交前/后崩溃 | 分别检查重试与已提交报告恢复 |
| 取消与成功提交并发 | 以已定义的事务先后语义为准；取消成功后迟到结果不得覆盖 |
| 工具反复请求或超时 | Runtime 在预算内结束并给出明确原因 |
| 压缩丢失关键证据 | 回读或拒绝下结论，检查引用与事实一致性 |

项目已具有行锁领取、Turn 恢复分支、取消语义、调用轮次/超时等机制；每工具 checkpoint、租约代际、细粒度故障注入和上述完整测试矩阵属于可进一步强化的设计，不能一概说已实现。

## 可能追问
**Q：任务完成率高就代表可靠性高吗？** 不够。还要看错误结果率、重复副作用、越权率、取消一致性、恢复时间与证据准确率。

**Q：是否所有失败都应重试？** 否。权限错误、非法输入等应拒绝或修复；瞬时故障才有限重试。详见 [q-agent-model-service-failure](#/doc/q-agent-model-service-failure)。

**Q：怎么避免无限运行？** 时间、轮次和资源硬限制加无进展检测，详见 [q-agent-loop-stop](#/doc/q-agent-loop-stop)。

## 参考来源
- [Anthropic — Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)
- [PostgreSQL SELECT（SKIP LOCKED）](https://www.postgresql.org/docs/current/sql-select.html)

## 补充追问

**追问：怎样保持系统持续运行？** 区分进程可用性（服务管理、重启、健康检查）与任务可靠性（状态持久化、恢复、幂等、取消、验收）。服务进程恢复并不代表中断任务已恢复；需要基于已提交事实决定继续、重试或失败终止。大规模扩展另见本批 [q-interview-047-1](#/doc/q-interview-047-1)。

## 补充追问

### 优化 Agent 时如何定位瓶颈
区分端到端任务成功率、工具调用次数、检索证据覆盖率、模型延迟和成本。对比相同任务集，固定模型或固定其余变量，逐一比较上下文压缩、工具策略和检索优化，避免将多个同时变更的组件收益都归因于某一个机制。上下文评测见 [q-ctx-eval](#/doc/q-ctx-eval)，RAG 评测见 [q-interview-082](#/doc/q-interview-082)。
