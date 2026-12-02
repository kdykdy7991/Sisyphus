{"id":"q-claude-code-runtime-user-boundaries","title":"如何从公开文档解释 Claude Code 的上下文、子代理和权限？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"把公开可观察行为与未经核对的内部实现分开。","tags":[],"related":["ctx-memory","agent-sandbox-review","agent-framework-evaluation"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q189–Q193；K271–K281","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

官方资料把工作过程描述为收集上下文、采取行动、验证结果，过程中可以继续补查。会话输入包含指令文件、对话、打开的文件、工具结果等；较长会话可压缩，跨会话自动记忆和当前上下文摘要应分开理解。子代理可在自己的上下文执行，再把总结交回主任务。工具是否执行由权限模式、规则和实际执行环境共同约束。

可以在测试项目分别检查何时加载指令、压缩后保留哪些约束、子代理传回哪些证据以及未授权写入是否被拒绝。公开说明支持这些行为层结论，不能从中推定所有内部类、阈值和存储格式。[Claude Code 工作说明（2026-12-02 查阅）](https://code.claude.com/docs/en/how-claude-code-works)。

延伸阅读：[配套资料](#/doc/ctx-memory)、[配套资料](#/doc/agent-sandbox-review)、[配套资料](#/doc/agent-framework-evaluation)。
