{"id":"q-agent-session-and-memory","title":"Agent 的多轮状态、上下文窗口和长期记忆怎么配合？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-02","summary":"区分当轮上下文、可恢复进度和跨会话事实。","tags":[],"related":["agent-state-memory","ctx-memory"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q021、Q022、Q023、Q079；K034–K042、K145","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

最近对话和必要证据进入窗口；超过预算时折叠已处理内容，保留目标、约束、新近观测和可回读引用。任务状态持久化已执行步骤、未完成项与验证结果。长期记忆只存经确认、可修订且有跨任务价值的事实或偏好。团队交接优先共享进度、决定和有权限的证据链接，避免共享全部对话。验证中断恢复、旧约束回读、错误记忆撤回及权限隔离。

延伸阅读：[配套资料](#/doc/agent-state-memory)、[配套资料](#/doc/ctx-memory)。
