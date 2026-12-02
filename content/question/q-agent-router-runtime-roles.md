{"id":"q-agent-router-runtime-roles","title":"事件 Router、Worker 和 Agent Loop 的职责如何划分？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用请求生命周期区分入口分发、任务调度和执行决策。","tags":[],"related":["agent-runtime-loop","agent-service-operations"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q118、Q145、Q147；K193、K219、K223、K237","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

网关统一入口身份和限额，负载均衡分流可用实例，部署编排管理实例生命周期；业务 Router 决定事件应进入哪个任务和优先级。队列和 Worker 持久化推进任务状态，Agent Loop 根据观察决定下一步。最终提交由有权限的业务接口或固定工作节点执行。术语在不同项目会重叠，答辩时最好用一条真实请求标出每层输入与故障责任。

延伸阅读：[配套资料](#/doc/agent-runtime-loop)、[配套资料](#/doc/agent-service-operations)。
