{"id":"q-tool-failure-policy","title":"外部工具调用失败后，如何决定重试、熔断或降级？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"先分类再恢复：确定性错误修正重投，瞬时故障有界重试，持续失败熔断隔离，长时间不可用按能力等级降级。","tags":["Agent","工具调用","熔断","优雅降级"],"related":["tool-retry-safety","q-context","agent-robustness-design"],"stage":"工程实践","status":"initial","source":"原问答 Q031/Q033、技术知识库 K072–K075；用户提供的第十批面经审核稿；用户提供的第 12 章《Agent 健壮性设计》12.2 与面试卡片","factStatus":"通用原理；搜索工具案例为教学示例","followups":["q-tool-write-timeout"],"updatedAt":"2026-12-05T03:21:34.000Z"}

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

**熔断的目的不是修复工具，而是保护 Agent 和下游系统。** 它把「等一个已经不可用的依赖」变成「立刻失败并走降级路径」，避免持续冲击故障依赖。Azure Architecture Center 的 Circuit Breaker 模式补充了几条容易漏掉的设计点：Closed 的失败计数按时间周期自动重置，避免偶发失败触发熔断；Half-Open 用连续成功计数判定，任何一次失败立即回到 Open；异常类型可以影响阈值，超时类异常可要求更多样本；不要把多个独立提供方共用一个熔断器；错误响应里已给出应等待时长时可加速熔断；恢复时间极不稳定时提供手动 override。

### 3.4 结构化错误契约

工具执行器不应把异常原样抛给模型，而应返回可分类、可行动的结构化信息：

```json
{
  "error_type": "INVALID_ARGUMENT",
  "retryable": false,
  "message": "end_time must be later than start_time",
  "failed_fields": ["start_time", "end_time"]
}
```

四个字段各承担一件事：`error_type` 供运行时分类，不让模型靠猜；`retryable` 由执行器依据错误性质判断，不由模型决定；`message` 给出具体原因；`failed_fields` 定位到字段，让模型知道该改哪里。分类边界必须固定——限流、参数错误、权限不足不能混入服务故障率，否则熔断阈值会被业务错误触发。

### 3.5 逐级降级阶梯

长时间不可用时，按能力等级依次降级，每一级都要声明能力边界：

| 等级 | 手段 | 适用条件 | 必须声明的边界 |
|---|---|---|---|
| 1 | 同能力的备用工具 | 语义等价且已验证 | 实际使用了哪个工具 |
| 2 | 缓存或已有中间结果 | 结果仍在有效时间窗内 | 数据时间标记与新鲜度 |
| 3 | 部分结果 | 关键证据缺失但仍有可用部分 | 明确列出缺失项 |
| 4 | 只读降级 | 写操作不可安全完成 | 从「执行」降为「查询/建议」 |
| 5 | 转人工 | 无安全降级路径 | 保存任务状态与已确认事实 |
| 6 | 明确失败 | 连最低可交付标准都不满足 | 失败原因与可重试条件 |

### 3.6 统一流程与教学案例

四步串起来就是完整链路：**错误分类 → 局部恢复 → 故障隔离 → 优雅降级**。

教学示例（来自用户提供的第 12 章整理稿）：Agent 调用搜索工具失败。

1. 参数格式错误、权限不足等确定性错误：修正参数、重新授权或直接终止，不能原样重试。
2. 连接超时、HTTP 429 或 HTTP 503 等瞬时故障：在总预算内做有限次数的指数退避和随机抖动重试。
3. 多次重试仍未恢复：打开熔断器，停止继续冲击故障依赖。
4. 熔断后仍长时间不可用：切换备用工具、使用缓存或返回部分结果。
5. 不存在安全降级路径：明确报告工具不可用，保存必要状态并结束调用。

## 项目实践
项目已有限轮次、超时、参数校验及异步任务调度。细化错误分类、熔断与退避属于设计扩展，应按实现和压测结果答辩。写操作的恢复见 [q-tool-write-timeout](#/doc/q-tool-write-timeout)。

## 可能追问
- **限流时增加 Worker 是否有效？** 通常会进一步压垮下游，需要限流、排队和背压。
- **降级就是换一个模型吗？** 不一定，可能是只读替代证据源、部分结果或人工；必须保留语义限制。
- **为什么不能重试所有 5xx？** 服务端可能已完成写入；必须按操作语义与幂等契约判断。
- **熔断能替代并发隔离吗？** 不能。熔断只决定「要不要发起调用」，不限制同时在跑的调用数；限并发要另配 Bulkhead 或信号量。
- **为什么 `retryable` 要由执行器判断？** 模型无法可靠判断错误是否可恢复；由最接近错误发生位置、执行过分类规则的一层决定，模型只负责修正参数。
- **熔断器打开后 Worker 该怎么办？** 快速失败并返回明确状态，不占用执行资源等待；需要较长冷却时持久化 `next_retry_at` 后释放 Worker，Open 期间可记录请求日志待恢复后重放。

## 参考来源
- [AWS：Timeouts, retries and backoff with jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [AWS：Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)
- [Azure Architecture Center：Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)
- [Resilience4j：CircuitBreaker](https://resilience4j.readme.io/docs/circuitbreaker)
- 专题资料：[Agent 健壮性设计：故障识别、恢复与优雅降级](#/doc/agent-robustness-design)
