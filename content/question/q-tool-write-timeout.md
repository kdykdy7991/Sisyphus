{"id":"q-tool-write-timeout","title":"具有外部副作用的工具调用超时后，如何安全重试并验证幂等性？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：具有外部副作用的工具调用超时后，如何安全重试并验证幂等性？","tags":["Agent","工具调用"],"related":["tool-retry-safety","q-agent-task-recovery"],"stage":"异常与边界","status":"initial","source":"原问答 Q034、技术知识库 K075/K233；用户提供的第十批面经审核稿","factStatus":"通用原理","parent":"q-tool-failure-policy","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
创建工单超时后，我不会直接让模型再创建一次，因为有可能服务端已创建成功，只是响应在网络中丢失。首先根据工具的副作用和服务端幂等契约判断是否允许重试。对于同一次逻辑业务操作，在第一次发出请求前就持久化稳定幂等键，后续重试沿用相同键与相同业务参数；服务端通过唯一约束与事务识别重复请求，并返回原有业务结果。

如果下游没有幂等能力，则应先通过业务关联 ID 查询确认。如果既不能确认又不能安全重试，就将结果标记为未知并交给人工或对账流程。评测时要专门模拟远端提交成功后丢弃响应的故障，验证重试不会创建第二张工单。

## 深入理解
幂等性：同一个逻辑操作执行一次或重复多次，业务最终效果相同。不表示请求只发送一次。业务操作身份不能简单用参数哈希生成，因为用户可能有意提交两次相同内容；也不能只用模型 tool call ID，因为崩溃恢复后模型可能生成新的 ID。

![远端已提交但响应丢失时的幂等重试](/media/batch10-write-timeout.svg)

### 3.1 三类 ID 分开
| ID | 用途 | 重试规则 |
|---|---|---|
| model_call_id | 模型工具请求与结果回填关联 | 同一模型请求内稳定，重推理可能变化 |
| rpc_request_id | 一次 MCP/JSON-RPC 请求与响应关联 | 每次传输请求可不同 |
| idempotency_key | 同一次业务写操作去重 | 所有重试必须稳定 |

在发送前写入 `tool_invocations(invocation_id, operation_id, logical_action_id, idempotency_key, args_hash, state)`。logical_action_id 来自持久化工作项或明确的业务意图身份，不能用每次模型生成的新 ID 替代。参数变化应视作不同请求或拒绝同键不同参数，避免重试静默改变目标。

### 3.2 服务端如何保证幂等
简化关系数据库设计：`idempotency(tenant_id, key, args_hash, result_id, UNIQUE(tenant_id,key))`，业务工单表持久化 ticket_id。事务中先插入/竞争幂等记录，再创建工单并写入 result_id；重复请求读取已有结果并验证 args_hash。唯一约束必须覆盖并发竞争，不能先查后插而无事务保护。如果操作还会调用外部服务，该远端仍需幂等或事务消息，单表唯一不能覆盖全部副作用。

```text
首次请求 K, hash H:
  BEGIN
  INSERT idempotency(tenant,K,H) ON CONFLICT DO NOTHING
  若已存在：锁定/读取该记录；H 不同则拒绝；返回已提交结果
  若新建：创建工单、记录结果 ID
  COMMIT
  返回工单 ID
```
实际实现应处理事务回滚、并发等待、结果保留期和合法重试窗口。幂等记录过期后重复请求可能再创建，必须与业务重试期匹配。远端“查不到”不代表未提交，可能存在延迟一致性或仍在处理。

### 3.3 未知结果处理决策
![超时后的决策分支](/media/batch10-write-decision.svg)
已确认成功 → 直接返回；已确认未执行且无正在处理请求 → 按策略重试；未知但支持稳定幂等 → 同键重试或查询；未知且无幂等 → 停止自动重复操作，持久化 UNKNOWN、对账或人工确认。不同目标、不同参数不得沿用同一个键。

### 3.4 故障注入测试
模拟服务端提交工单后、返回响应前断开连接（在 mock Server 或测试代理实现，不在生产执行破坏测试）。第一次调用超时，恢复后以相同 key 与参数再次请求。验证 HTTP 请求次数可能为 2，但数据库工单数=1、返回原工单 ID、审计存在两个尝试；还应测试并发 10 个同键请求、同键不同参数、首次事务回滚、客户端崩溃后重启、幂等记录过期、跨租户同键隔离。

```python
key = persisted_intent_key(case)
mock.drop_response_after_commit_once = True
assert call_create(key, payload).is_timeout
result = recover_and_retry(key, payload)
assert db.count_tickets_for(key, tenant) == 1
assert result.ticket_id == db.ticket_for(key, tenant).id
```

## 项目实践
告警平台主要做调查与报告回传；幂等键可用于报告交付以及可能具有副作用的工单写入。此处创建工单例子是工程设计，不代表已有工具一定支持服务端幂等。现有平台取消不能撤销已经提交的外部副作用。

## 可能追问
- **请求 ID 和幂等键一样吗？** 不一定，传输重试是新的请求，但业务意图相同。
- **能保证 exactly-once 吗？** 跨系统通常通过至少一次尝试和幂等接收实现一次业务效果，需具体契约；不能单靠客户端保证。
- **如果远端只有查询接口？** 以唯一业务关联 ID 对账，避免凭暂时查无结果盲重试；必要时人工确认。

## 参考来源
- [AWS：Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)
