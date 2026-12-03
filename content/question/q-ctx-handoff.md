{"id":"q-ctx-handoff","title":"跨 Operation 的 Handoff 如何实现，与普通对话摘要有什么区别？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-01","summary":"第七批面经整理：跨 Operation 的 Handoff 如何实现，与普通对话摘要有什么区别？","tags":["Handoff","长任务","跨会话"],"related":["ctx-memory","ctx-compaction","q-context"],"stage":"核心原理","status":"initial","source":"既有题 Q120、项目专项 P5；原始技术知识库 K190；用户提供的第七批面经审核稿","factStatus":"既有资料项目口径/待核实","followups":[],"updatedAt":"2026-12-03T06:51:58.000Z"}

## 参考回答
我们的 Router 将 Task 作为持久任务，Operation 作为一次输入的执行。每次 Operation 使用独立 Pi Session，由 PostgreSQL 中的已提交历史重建上下文。Handoff 用来把前一次有效执行的任务状态传递给下一次 Operation，而不是让新的 Worker 依赖旧 Session 的内存。

普通对话摘要更关注叙述发生了什么，Handoff 更关注下一次执行必须知道什么，包括当前目标、约束、已确认事实及证据引用、未解决问题、已执行动作和后续建议。它是供恢复和继续决策使用的有损视图，原始历史仍保留。Handoff 应跟有效 Operation 结果一起形成可追溯的提交边界，失败、取消或迟到的执行不得覆盖已生效状态。下一次 Operation 读取最新有效状态和用户的新输入，但要重新检查权限、证据时效和外部操作状态；不能把上一轮计划中的工具调用直接重放。这样既减少跨轮次传入的上下文，又能维持任务连续性。

## 深入理解

![跨 Operation 的独立 Session 与 Handoff](/media/batch07-handoff-sequence.svg)

### 3.1 传递哪些信息？
下面是解释机制的建议结构，不是项目实际数据库 schema：

```json
{
  "task_id": "T1",
  "from_operation_id": "O1",
  "history_revision": 12,
  "run_config_ref": "run-snapshot-01",
  "goal": "调查 ST001 断流",
  "confirmed_facts": [{"fact": "09:05 上行中断", "evidence_ref": "ev-42", "observed_at": "2026-12-03T09:07:00+08:00"}],
  "hypotheses": [{"claim": "网关异常", "status": "unconfirmed"}],
  "completed_actions": [{"action": "query_metrics", "ref": "tool-18"}],
  "open_questions": ["网关日志是否存在重连"],
  "constraints": ["只读研判"],
  "suggested_next_steps": ["查同一时间窗网关日志"]
}
```

已确认事实和假设必须分开；下一步建议不是授权指令。记录源 Operation、历史版本和证据引用，避免误将其他 Task 的信息继承进来。外部写操作应保存业务操作 ID、执行结果和幂等键或不确定状态，不直接根据摘要判断是否已执行。

### 3.2 如何实现提交和恢复？
设计上可将已完成的 Turn 及 Handoff 作为同一版本的有效状态提交，或者通过事务内 outbox 记录需生成的 Handoff，生成后用版本条件发布；关键是只有与当前有效历史一致的 Handoff 可以被下一次 Operation 使用。下面是建议的同步提交伪代码：

```python
with db.transaction():
    task = lock_task(task_id)
    assert task.active_operation_id == op.id
    assert task.history_revision == op.base_revision
    assert not task.cancelled
    save_committed_turn(op.result, op.evidence_refs)
    save_handoff(op.handoff, source_revision=task.history_revision + 1)
    advance_history_revision(task)
    finish_operation(op)
```

实际若已提交 Turn 后进程崩溃，则应复用有效历史生成/恢复报告，而不是再次执行具有副作用的工具。取消先落事实，旧 Worker 的迟到结果不能覆盖取消状态。执行中到达的新输入按平台当前策略排队到下一 Turn。Handoff 失败时可根据已提交的权威历史重建，或退回有界原始上下文；不能用无关旧版本继续。事务内不做慢模型推理，摘要在事务外生成，再验证版本并短事务提交。

下一次 Operation 读取最新有效历史与 Handoff，附上用户新输入，创建独立 Pi Session。根据当前运行策略解析相应配置快照，不擅自继承上一轮已变更的授权。若上一轮判断 09:05 断流，而新输入要求调查 10:30，旧证据只能作为历史背景，不能当作当前状态。

![有效 Handoff 的提交与失效条件](/media/batch07-handoff-commit.svg)

## Handoff 与其他机制区别
| 机制 | 作用域 | 重点 |
|---|---|---|
| Run 内 Folding | 当前执行 | 缩减已完成交互的模型可见表示 |
| 对话摘要 | 会话 | 概括历史内容 |
| Handoff | 同 Task 跨 Operation | 可继续执行的任务状态与来源 |
| Checkpoint | 运行时 | 保存可恢复的执行状态，未必是自然语言 |
| 长期记忆 | 跨 Task / 会话 | 未来有价值的持久事实、偏好或经验 |

Handoff 可以作为 checkpoint 内容之一，但不能替代调度锁、事务和外部操作幂等；也不是完整进程快照。普通摘要若能满足上述状态契约也可承担 Handoff 职责，差别不在是否叫 summary，而在用途与提交语义。

## 可能追问
**为什么不直接 resume Pi Session？** 现有 Router 以持久 Task/Operation 管理业务生命周期；每次独立 Session 有利于隔离运行时配置与执行过程，权威历史由数据库控制。Pi 的 Session 恢复不能单独保证业务提交、取消、并发和副作用语义。

**失败 Operation 的有用证据要不要继承？** 可保留审计记录并经独立校验后显式引用，但不能自动混入已提交任务状态；当前项目口径是成功结果进入后续 History。

**Handoff 是长期记忆吗？** 不是。它服务同一 Task 的执行延续，不能无条件跨任务、跨用户复用。

## 参考来源
- [Pi Compaction Reference](https://docs.pi.dev/latest/compaction)
- [LangGraph Persistence](https://docs.langchain.com/oss/python/langgraph/persistence)

## 补充追问

在安全边界提交已完成步骤、待办、证据引用、结果版本与原始目标；重新创建可执行上下文，不复用过期工具授权或未提交动作。若原操作已造成外部副作用，先检查权威业务状态而非盲目重试。原历史可回读，Handoff 不是全量备份的替代品。
