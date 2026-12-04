{"id":"q-agent-queue-claim-and-commit","title":"如何设计基于数据库的任务领取、租约与结果提交机制，避免重复领取和迟到 Worker 覆盖结果？","type":"question","category":"编程与计算机基础","date":"2026-12-02","summary":"用持久受理、租约与条件写入控制重复、取消和迟到结果。","tags":[],"related":["agent-service-operations","database-async-foundations","tool-retry-safety"],"stage":"实现机制","status":"needs-research","source":"本地技术与面试问答原稿 Q119、Q140、Q148、Q149、Q151、Q205；K233、K234、K237","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:32:55.000Z"}

## 参考回答

受理先持久化任务和幂等键再确认。Worker 在短事务内原子领用并记录租约，业务 I/O 放在事务外。超时重领后，用递增版本或持有者检查阻止旧 Worker 提交；取消同样记录状态并拦截晚到结果。外部写入需下游幂等或对账。数据库适合能与任务状态共事务的中等负载；专用消息队列或编排器可支持更复杂的吞吐、重试和长工作流，仍要处理重复交付。验证存前崩溃、提交后回执丢失和取消竞争。

延伸阅读：[配套资料](#/doc/agent-service-operations)、[配套资料](#/doc/database-async-foundations)、[配套资料](#/doc/tool-retry-safety)。
