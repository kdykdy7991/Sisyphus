{"id":"q-agent-platform-build-or-extend","title":"什么时候应该扩展现成 Coding Agent，什么时候值得自建平台？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"按可复用能力和自己必须控制的业务边界做成本对照。","tags":[],"related":["agent-framework-evaluation","spec-driven-agent-work"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q054–Q057；K107、K108、K116–K118、K262","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先试用现成工具或扩展验证任务。若只是流程知识、输入校验和接工具，优先复用现有接口。必须独立控制租户权限、队列、长任务状态、可审计的副作用、部署环境和验收时才评估自建。明确哪些能力由底层模型或框架提供，哪些是业务平台的增量。用同一组任务比较集成、维护、迁移及失败恢复成本，通用模型升级时重新检验自建价值。

延伸阅读：[配套资料](#/doc/agent-framework-evaluation)、[配套资料](#/doc/spec-driven-agent-work)。
