{"id":"q-tool-failure-policy","title":"外部工具调用失败后，如何决定重试、熔断或降级？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：外部工具调用失败后，如何决定重试、熔断或降级？","tags":["Agent","工具调用"],"related":["tool-retry-safety","q-context"],"stage":"工程实践","status":"initial","source":"原问答 Q031/Q033、技术知识库 K072–K075；用户提供的第十批面经审核稿","factStatus":"通用原理","followups":["q-tool-write-timeout"],"updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
我会先区分失败发生在哪一层，再根据错误是否可恢复、操作是否有副作用以及剩余预算决定策略。参数错误应让模型修正参数，权限错误通常直接拒绝；网络短暂异常、限流或可恢复的服务端错误，可以在操作安全的前提下有限重试，并使用指数退避和随机抖动。如果服务持续异常，则通过熔断器快速失败，避免大量任务继续占用资源。

降级也必须符合任务语义。例如实时设备状态查询失败，历史状态只能作为带时间标记的辅助证据，不能当成实时事实。如果关键证据缺失，就返回部分结果或拒判。对于有写操作的超时，不能直接走普通重试，需要先判断远端是否已提交，并使用幂等或对账机制。

## 深入理解
### 3.1 错误策略矩阵
| 错误 | 例子 | 策略 |
|---|---|---|
| schema/业务参数错误 | start 晚于 end | 返回可修正错误，有限模型纠正 |
| 无权限 | 403、资源不可访问 | 拒绝；401 可按授权流程有限刷新，非盲重试 |
| 限流 | 429 | 尊重 Retry-After，退避、限并发 |
| 短暂读失败 | 网络异常、部分 5xx | 有界重试，检查剩余 deadline |
| 写操作响应丢失 | 创建工单超时 | UNKNOWN，幂等查询或同键重试 |
| 依赖持续不可用 | 窗口内失败率过高 | 熔断、合法降级或人工处理 |
| 结果业务失败 | HTTP 200 但无有效状态 | 解释失败；按业务错误分类 |

### 3.2 谁负责重试
Executor 处理同一次逻辑调用的传输级恢复；Agent Loop 处理参数修正、替代工具或证据路径；任务调度层处理 Worker 崩溃、执行中断。各层需要共享 deadline 和预算，避免三层各重试三次导致最多 27 次尝试（简单嵌套上限示意）。模型不决定熔断阈值，也不能重置硬预算。

指数退避示意 `delay=random.uniform(0,min(cap,base*2**attempt))`（full jitter）。若服务要求 Retry-After，应至少遵守该等待要求并检查 deadline，不能超过任务允许时间。重试次数、单次超时、队列等待和模型生成都计入总任务预算。

### 3.3 熔断器如何实现
![熔断器三态](/media/batch10-circuit-breaker.svg)
Closed：正常请求，滚动时间窗统计特定可恢复故障；超过阈值且样本足够转 Open。Open：快速失败直到冷却期；Half-open：仅允许少量探测，成功后关闭、失败后重新打开。按下游服务/操作/租户合理隔离，避免某个租户触发全局故障。限流和业务参数错误不能混入服务故障率；熔断不替代并发隔离和限速。

```python
def call_with_policy(call, ctx):
    for i in range(ctx.max_attempts):
        ctx.require_time_and_budget()
        breaker.before_call(call.dependency)
        try:
            result = execute_with_deadline(call, ctx.deadline)
            breaker.record_success(call.dependency)
            return result
        except ToolError as e:
            breaker.record_classified_failure(call.dependency, e)
            if e.outcome_unknown and call.mutates:
                return reconcile_or_pause(call, e)
            if not safe_retry(call, e):
                return typed_error(e)
            sleep_with_budget(backoff(i, e.retry_after), ctx)
    return typed_error("RETRY_BUDGET_EXHAUSTED")
```
示例未展示熔断打开后的返回分支；实际实现需要处理 breaker.before_call 的拒绝，不应循环等待占用 Worker。若需长时间等待，持久化 next_retry_at 后释放执行资源。

## 项目实践
项目已有限轮次、超时、参数校验及异步任务调度。细化错误分类、熔断与退避属于设计扩展，应按实现和压测结果答辩。写操作的恢复见 [q-tool-write-timeout](#/doc/q-tool-write-timeout)。

## 可能追问
- **限流时增加 Worker 是否有效？** 通常会进一步压垮下游，需要限流、排队和背压。
- **降级就是换一个模型吗？** 不一定，可能是只读替代证据源、部分结果或人工；必须保留语义限制。
- **为什么不能重试所有 5xx？** 服务端可能已完成写入；必须按操作语义与幂等契约判断。

## 参考来源
- [AWS：Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [AWS：Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)
