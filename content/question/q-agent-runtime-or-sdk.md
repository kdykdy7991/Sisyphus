{"id":"q-agent-runtime-or-sdk","title":"什么情况下直接用模型 SDK，什么情况下值得引入 Agent 框架？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"按模型调用、检索组件和可恢复状态编排的实际需求选型。","tags":[],"related":["agent-framework-evaluation"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q027、Q028、Q029；K061–K066","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

简单问答和一次工具调用用模型 SDK 加本地校验就能验证。知识检索需要可替换的数据与索引组件，若出现暂停恢复、状态分支和人工确认，再评估具备持久状态的编排层。比较 LangChain、LangGraph、LlamaIndex 等生态时先明确正在比较的组件和版本；用一个真实但可控的任务测恢复、成本及迁移难度，避免按产品名称推断能力。

延伸阅读：[配套资料](#/doc/agent-framework-evaluation)。
