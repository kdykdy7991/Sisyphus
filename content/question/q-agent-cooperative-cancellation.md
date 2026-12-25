{"id":"q-agent-cooperative-cancellation","title":"如果 Agent 跑了 20 分钟还没结束、用户等不及要取消，你的系统怎么响应？取消后已经在执行的工具调用怎么处理？任务状态怎么回滚？","type":"question","category":"Agent 工程","date":"2026-12-25","summary":"区分整项 Task 取消与单轮 Operation 取消，解释如何停止在途工具、隔离迟到结果、处理 Handoff 和补偿外部写入。","tags":["协作式取消","AbortController","MCP","Fencing Token","Handoff","业务补偿"],"related":["q-agent-project-architecture","q-agent-harness-runtime-architecture","q-tool-failure-policy","q-agent-infinite-loop"],"stage":"异常与边界","status":"initial","source":"用户提供的面试题及设计稿；skdy-agent-acceptance a7b88cd，Pi Server 的 router-runtime.ts、router-operation-execution.ts、publishing/mcp/secure-client.ts 和 router-runtime.test.ts。","factStatus":"现有公开接口永久取消 Task。单轮取消、同 Task 续查及外部业务补偿为设计方案。"}

## 参考回答

用户等了 20 分钟点取消，我会先让他知道**取消已经生效，还有哪些工作正在清理**。我们用协作式取消，用户不用等最后一个工具返回。

目前取消的是整个 Task。Router 先在数据库里记录取消，取消排队中的 Operation，再通知本机正在执行的 Worker。接口会告诉用户任务已取消，资源是否还在清理。其他实例上的 Worker 也会在轮询时发现取消，通过 AbortController 把信号传给模型请求和工具调用。

最麻烦的是已经发出去的请求。比如查告警，晚到的结果可以丢弃。如果是创建工单，请求刚发出去用户就取消了，客户端即使没收到响应，工单也可能已经建好了。这时我会先用业务请求号查结果，确认创建成功、业务允许撤销，再做补偿。

平台内部保留之前完成的结果和本轮轨迹。提交时要检查任务有没有取消、Worker 是否仍有执行权，防止迟到的报告把取消状态改回成功。**如果用户只想停这一轮，稍后接着查，我会另做单轮取消接口。** 现有的整项取消会永久关闭这个 Task。

## 用户发起取消后，系统怎么响应？

当前调用 `POST /api/aaas/v1/tasks/{id}/cancel`。响应中的 `status: "canceled"` 表示 Task 已关闭，`cleanup_pending: true` 表示仍有执行实例占用资源。前端可以显示“任务已取消，正在清理”，再查询 Task 的 `cleanup_status`。重复取消保留首次取消时间。清理完成只说明平台已释放占用，远端写入结果要另行核实。

如果要支持**只取消当前 Operation**，我会这样设计：

1. Router 按 Operation ID 校验归属和状态。排队中的直接取消，运行中的写入 `cancelling`，提交后立即回应。已完成的保留原结果。
2. 通知持有执行权的 Worker，同时保留数据库轮询，避免通知丢失。Worker 通过 `AbortController` 中止本轮 Agent Loop 和模型请求。
3. 停止派发新工具，尝试取消在途调用。对无法及时停止的请求，隔离返回值，记录需要核对的外部操作。
4. Worker 清理本轮资源，校验执行权，写入 `cancelled` 并释放占用和租约。清理未确认时保留占用，避免下一轮过早启动。

![单轮取消时序。Router 持久化取消意图后先回应用户，Worker 尝试停止工具并隔离迟到结果，最后提交取消终态](/media/q-agent-cooperative-cancellation.svg)

*图 1　Agent 异步任务的协作式取消与状态收敛流程（设计方案）。*

## 已经在执行的工具调用怎么处理？

**客户端停止等待、远端停止执行、业务操作撤销**是三个独立的结果。前两个取决于调用链对取消信号的支持，第三个取决于业务规则。

| 工具所处状态 | 处理方式 |
| --- | --- |
| 尚未发出 | 派发前复查取消状态，停止新调用 |
| 支持中止的 HTTP 请求 | 通过 `AbortSignal` 中止本地请求，远端可能仍在处理 |
| 普通 MCP 请求仍在执行 | 可用原请求的 `requestId` 发送 `notifications/cancelled`，无需等待取消回执 |
| 不支持取消的只读查询 | 停止等待，迟到结果不再送回模型 |
| 写操作已发出，结果未知 | 保留请求号，查询业务系统核对结果，避免盲目重试或撤销 |

项目的 MCP 客户端会向 `callTool` 传入信号。[MCP 取消规范（2025-11-25）](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/cancellation)将普通请求取消定义为可选通知。通知发出时，服务端可能已经完成了调用。

### 取消和报告生成同时发生，谁说了算？

看数据库里的提交顺序。若该轮结果已成功提交，之后取消 Task 仍保留这份报告。若取消先提交，即使模型随后返回完整报告，当前 Worker 也要按取消处理。另一个风险是旧 Worker 在失去执行权后回来写结果。平台还会核对占用标记、Worker 身份、Task 的 Fencing Token 和本轮租约令牌，拒绝失效执行者回写。

## 任务状态怎么回滚？

**执行记录。** 保留历史 Operation、工具事件和执行日志。当前 Task 永久取消后，再追加输入会收到 `409 TASK_CANCELED`。需要继续调查时只能新建 Task。

**Agent 上下文。** 取消轮次不提交成功 Handoff，未完成的结论不进入正式报告。若将来支持单轮取消，可以在原 Task 下新建 Operation 和独立 Session，从上一次成功交接恢复。取消轮次里值得复用的证据要单独核验来源和时效，再按引用补入。

**外部业务状态。** 只读查询通常无需回滚。下面是写工具的补偿设计，具体动作要满足权限和业务条件。

| 已发生的操作 | 可采取的措施 |
| --- | --- |
| 修改设备配置 | 核对当前版本仍是本次写入的版本，再恢复旧值，避免覆盖他人的新变更 |
| 创建业务工单 | 按请求号查到工单，核对处理进度，允许撤销时再撤销 |
| 数据库事务尚未提交 | 由持有该事务的执行方回滚 |
| 通知已经送达 | 无法收回时发送更正通知 |

对不可逆操作，我会把人工确认放在执行前，用幂等键防止重复提交。补偿失败时保留待处理记录，交给人工核对，不能把任务已取消当作补偿成功。
