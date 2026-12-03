{"id":"q-interview-214","title":"Agent 如何并行执行多个工具或子任务，并处理依赖关系、资源冲突和死锁？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第五批面经整理：Agent 如何并行执行多个工具或子任务，并处理依赖关系、资源冲突和死锁？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:27:00.000Z","source":"用户提供的第五批面经审核稿"}

## 参考回答

多个 Agent 或工具可以并行，但前提是调用之间没有尚未满足的数据依赖，也没有不能同时发生的副作用。模型一次生成多个 Tool Call 只是提出一批调用请求，是否真正并行由 Harness 决定。对独立的只读查询，我会使用有上限的并发执行器；对需要上一步输出的调用，用依赖关系组织成 DAG；对同一业务对象的写操作，按资源进行串行化或使用业务事务、版本校验与幂等键。

Runtime 记录每个调用的 ID、依赖、状态、超时和结果，只有依赖满足的节点才可被调度。完成后按调用 ID 关联结果，而不是按完成顺序猜测结果归属。发生部分失败时，独立分支可以继续，依赖失败结果的节点不能直接执行。对于多 Agent 间循环委派和死锁，需要限制委派深度、检测等待依赖环、规定资源获取顺序，并设置全局预算和取消机制。并行提高吞吐，但不能牺牲正确性与可恢复性。

## 深入理解

### 3.1 一个 ReAct Loop 中可以直接并发，不必创建多个 Agent

例如告警工单已确定设备 ST001 和故障时间段，模型可在同一轮请求 `query_network`、`query_power`、`query_ticket_history`。三个查询使用相同的已确认设备 ID，无需等待彼此；查询结果全部返回或达到各自截止时间后，才把这一轮的工具结果交给下一次模型推理。若设备 ID 尚未确定，应先查询设备映射，不能让后面三个调用凭猜测执行。

![故障调查的依赖图](/media/batch05-214-dag.svg)

典型模型 API 返回的多工具调用是一批结构化调用，未必带有 DAG 依赖语义。必须区分两个模式：普通 ReAct 中只并发经执行器判定相互独立的调用；需要显式依赖时，由确定性流程或结构化计划声明依赖，运行时验证后执行。不要靠模型输出顺序推断依赖，也不要假定普通 Tool Call 参数可以自动引用尚未产生的结果。

### 3.2 调度器需要什么数据结构？

下面是扩展的调用计划协议示例，并非 MCP 标准字段。

```json
{
  "run_id": "run-01",
  "nodes": [
    {"id":"a", "tool":"resolve_station", "deps":[]},
    {"id":"b", "tool":"query_network", "deps":["a"], "inputs":{"station_id":{"ref":"a.station_id"}}},
    {"id":"c", "tool":"query_power", "deps":["a"], "inputs":{"station_id":{"ref":"a.station_id"}}},
    {"id":"d", "tool":"summarize_evidence", "deps":["b","c"]}
  ]
}
```

计划进入执行前校验节点 ID、依赖存在性、无环性（拓扑排序）、引用类型和工具权限。每个节点有 `PENDING/READY/RUNNING/SUCCEEDED/FAILED/BLOCKED/CANCELLED` 等状态。入度为零的节点先执行，父节点成功提交后，满足全部必需依赖的后继节点进入 READY。读取前驱的持久化结果并再次校验工具参数。条件分支、允许部分成功的节点，需要显式声明不同的依赖满足规则。

```python
# 伪代码：实际还需持久化、租约、并发队列与资源锁
validate_dag(plan)
while not all_terminal(plan):
    propagate_failed_dependencies(plan)  # 必需依赖失败 => BLOCKED
    for node in ready_nodes(plan, available_slots()):
        claim_and_dispatch(node)         # 原子领取；全局/租户/工具限额
    event = await wait_completion_or_deadline()
    commit_result_if_current(event)      # attempt/version 校验，拒绝迟到提交
    update_dependents(event)
```

这里有两个并发层：Worker 可以并发领取不同 Operation；单个 Operation 内也可并发多个独立工具。前者不自动提供后者的能力。工具并发还应受下游服务限流、连接池、模型并发和预算共同限制。

### 3.3 为什么并发不是越多越好？

假设网络查询 0.8s、电源查询 1.2s、工单查询 0.6s，串行工具阶段耗时约 2.6s，理想并行约 1.2s；不包括模型推理、排队、连接和汇总开销。若三项共享一个限流服务，则实际收益可能很小。

![串行和并行的耗时示意](/media/batch05-214-timing.svg)

对写操作，先通过平台工具元数据声明读写资源及是否支持并发，运行时解析真正资源 ID。两个调用写同一设备时，可按资源锁串行，或通过数据库事务和乐观锁（版本一致才允许写入）保护；锁本身不能解决外部系统已完成操作但回包丢失的问题，仍需要业务幂等键和结果查询。不同资源的操作也可能因全局约束冲突，例如同一账户额度，资源范围必须由业务定义。

### 3.4 循环调用、死锁和无进展是三类问题

| 问题 | 例子 | 处理 |
|---|---|---|
| 依赖环 | A 等 B 完成，B 又依赖 A | 提交计划时拒绝有环 DAG；动态委派时检查祖先/等待图 |
| 资源死锁 | A 持有设备锁等待工单锁，B 反向等待 | 统一锁顺序、缩小事务、锁超时并撤销安全的等待者 |
| 逻辑循环 | A 委派给 B，B 不断把同一任务委派回 A | 委派深度、任务指纹、调用预算与无进展检测 |

超时只表示调用方停止等待，不代表远端操作已取消。取消应先持久化意图，传播给正在执行的子任务；不可撤销的副作用标记为待对账，不能把失败等同于没执行。对于阻塞式工具，异步协程包装不必然使它并发，需使用适当的 I/O 客户端或独立线程/进程，并控制并发数量。Python `TaskGroup` 的结构化并发便于一组任务的生命周期管理；若业务允许部分失败，要在子任务内部捕获可预期异常并返回结构化结果，而不是默认一项失败就取消整组。

## 项目实践

我们的 Router 已采用 PostgreSQL `SKIP LOCKED` 与多 Worker 实现 Operation 级并发领取，并有取消、迟到结果保护及工具权限控制。上述单 Operation 内通用 DAG 调度和跨 Agent 等待图是兼容的扩展设计，不应说已经全部实现。实际告警调查以单 Agent 为主要执行主体，也不需要为了并行查询创建多个子 Agent。

## 验证与可能追问

- 构造三个独立只读工具和一个依赖全部结果的节点，检查时间线、结果 ID、关键路径和最大在途数。
- 构造循环依赖、同设备并发写、依赖失败与取消后迟到回包，检查无重复副作用、后继不误执行、任务能终止。
- **是否每次工具失败都重试？** 不。按可重试错误分类、剩余预算和幂等能力决定；不可确认写入结果先查询或对账。
- **多个工具并行完成后，模型收到结果顺序重要吗？** 协议要求每个结果与原调用 ID 正确对应；可用稳定提交顺序避免非必要的上下文差异，但不能把到达顺序当依赖顺序。

## 参考来源

- [OpenAI Function calling](https://developers.openai.com/api/docs/guides/function-calling)
- [OpenAI Agents SDK: Running agents](https://openai.github.io/openai-agents-python/running_agents/)
- [Python 3.12 asyncio Tasks / TaskGroup](https://docs.python.org/3.12/library/asyncio-task.html)

## 补充追问

本批新题的 3.4 已完整吸收死锁、依赖环和逻辑循环。模型切换部分分流至 [q-agent-router-model-compat](#/doc/q-agent-router-model-compat) 与 [q-agent-model-service-failure](#/doc/q-agent-model-service-failure)，不需要重复创建混合题。

## 补充追问

并行 tool call 需按稳定 call ID 关联，不以工具名或结果到达顺序匹配（同一工具可被调用两次）。将每个调用的状态和结果写入映射；对于普通批次执行，收齐结果或生成明确失败后按模型协议回填，依赖任务用 DAG 调度。超时或取消后迟到结果不能覆盖已经终止的任务；有外部副作用时使用独立业务幂等键，不拿 RPC id 或模型 call ID 代替。
