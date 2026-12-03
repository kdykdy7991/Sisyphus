{"id":"q-agent-task-recovery","title":"Worker 在报告生成后、回传业务系统前崩溃，如何恢复任务？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：Worker 在报告生成后、回传业务系统前崩溃，如何恢复任务？","tags":["Agent","工具调用"],"related":["tool-retry-safety","q-tool-write-timeout","q-context"],"stage":"个人项目","status":"initial","source":"原问答 Q150、技术知识库 K237/K239，基于告警研判项目阶段稿推演；用户提供的第十批面经审核稿","factStatus":"设计推演","updatedAt":"2026-12-03T07:45:01.000Z"}

## 参考回答
我不会把 Worker 内存中“已经生成报告”当作任务完成，而以数据库中已提交的 Turn 或结果为准。若崩溃前结果已提交，恢复时直接读取报告并继续交付，避免重复推理；如果结果尚未提交，则按重试策略重新执行。任务领取、状态变更和结果提交要通过持久化状态机和条件更新，避免多个 Worker 同时写入最终状态。

外部回传与本地数据库不在同一事务中，所以还要区分报告生成成功和回传成功。可以在保存报告的事务中写出待交付记录，再由发送器独立重试。回传携带稳定的业务幂等键；如果远端成功但响应丢失，就用同一键查询或重试，而不是重新生成报告。取消和迟到结果要通过状态版本或执行令牌进行保护。

## 深入理解
![报告持久化与交付恢复时序](/media/batch10-recovery-sequence.svg)

### 3.1 四个崩溃窗口
| 崩溃位置 | 持久化事实 | 恢复行为 |
|---|---|---|
| LLM 生成前 | 无完成 Turn | 重试执行 |
| 生成后、事务提交前 | 无已提交报告 | 重新执行，注意工具副作用 |
| 报告事务提交后、发送前 | 报告已存、交付待完成 | 只发送报告 |
| 外部提交后、收到响应前 | 本地交付结果未知 | 查询远端或同键重试 |

不要只用一个 SUCCESS 表示全部阶段。可以将 Operation 的计算状态与 Delivery 的交付状态分开：前者是运行事实，后者记录外部传递结果。示意结构 `operations(id, status, attempt, version)`、`reports(operation_id UNIQUE, content, hash)`、`outbox(event_id UNIQUE, operation_id, status, attempts, next_retry_at)`。

### 3.2 领取、提交与恢复
已确认项目使用 PostgreSQL 行锁和 `SKIP LOCKED` 领取工作项。领取事务应尽快提交，不在长时间推理期间持有数据库锁。若引入 lease（租约），Worker 定期续约，回收过期执行；需要 fencing token（单调递增的执行代次）防止旧 Worker 在重新领取后仍能提交。示意：
```sql
BEGIN;
UPDATE operations SET status='RESULT_READY', version=version+1
WHERE id=:id AND attempt=:attempt AND status='RUNNING';
-- 必须检查影响行数为 1，否则回滚：取消或旧执行已失效
INSERT INTO reports(operation_id, content) VALUES (:id,:report);
INSERT INTO outbox(event_id, operation_id, status)
VALUES (:delivery_key,:id,'PENDING');
COMMIT;
```
上述为扩展方案的事务伪代码，报告、outbox 必须一起提交。不能先 commit 状态再单独 insert 消息。Outbox（事务发件箱）解决本地状态和待发送事件的一致性，不保证外部只被调用一次；发送器也需要领取、重试及远端幂等支持。

![计算与交付状态分离](/media/batch10-recovery-states.svg)

### 3.3 取消与异常
取消先持久化，不允许迟到推理结果覆盖已取消状态；提交前检查状态与执行代次。若回传已发生，取消不能抹去外部事实，应标记已交付或执行补偿；若取消时发送器已经发出请求，仍需对账。模型历史是否继续使用，只以已接受并提交的交互为依据，不能把失败的部分结果直接污染后续 Operation。

### 3.4 验收设计
对四个窗口逐一注入进程退出，检查已提交报告不重复生成、待交付事件可恢复、外部记录只有一个（要求接收方幂等）、取消状态不被覆盖。再模拟旧 Worker 恢复后提交，断言条件更新失败。监控恢复耗时、积压时间、重复发送率和重复业务副作用率，不能只检查 HTTP 200。

## 项目实践
平台已有多 Worker、PostgreSQL 锁领取、取消优先和「已提交 Turn 则恢复报告，否则等待重试」的崩溃恢复语义。Outbox、租约及外部交付幂等键是与该结构兼容的进一步设计，不将其称为已上线功能。

## 可能追问
- **为什么不能用 SKIP LOCKED 实现 exactly-once？** 行锁只能协调领取事务，不能跨进程崩溃或跨远端服务事务保证一次效果。
- **本地报告已经提交但回传一直失败？** 保持计算成功，交付进入重试或人工处理；不要把报告删除再跑 Agent。
- **重放会重复工具操作吗？** 默认回放历史结果；需要真实调用时按读写风险隔离，写操作走幂等/沙箱。

## 参考来源
- [PostgreSQL SELECT / SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
- [AWS：Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [AWS：幂等 API](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)

## 补充追问

### 异步任务完成如何通知业务系统？
结果先持久化并提交，再投递通知；可设计事务 Outbox 与报告同一数据库事务提交，投递者按 event_id 重试，工单系统按业务幂等键去重。客户端也可 GET task/operation 查询最终状态或通过 SSE 接收进度；断线后按事件游标补读，不依赖某次 WebSocket 送达作为唯一事实。若外部回调超时，查结果或重发同一事件，而非重新运行整个 Agent。Outbox 属于扩展设计，现有任务查询接口和回传逻辑按真实实现回答。
