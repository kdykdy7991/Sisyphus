{"id":"q-deepseek-harness-plugin-routing","title":"DeepSeek Harness 的插件结构与 Super-agent 原型是什么关系？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"区分基础能力装配、原型中的任务路由和自己项目的入口分发。","tags":[],"related":["agent-framework-evaluation","agent-protocol-interoperability"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q194、Q195、Q199；K283–K291、K297、K298","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

DeepSeek Harness 的公开文档把 Cordis 作为能力装配框架，工具、模型适配、文件能力及运行循环可按组件接入。Super-agent 原型文档另外区分主会话 Router 与执行者配置。前者是运行时如何组装能力，后者是一次跨会话协作怎样分配任务。不能从原型结构推断所有安装实例都启用了同样的路由。

比较自己项目时，把输入、状态持有者、子任务完成条件和结果回传画出来。普通入口 Router 可能只创建并分发业务任务；主会话 Router 还可持有对话并协调子任务。本人项目是否存在这些行为仍要查代码和 Trace。[Cordis 教程](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/index.md)、[Super-agent 原型执行说明](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/003-execution.md)，均为 2026-12-02 查阅。

延伸阅读：[配套资料](#/doc/agent-framework-evaluation)、[配套资料](#/doc/agent-protocol-interoperability)。
