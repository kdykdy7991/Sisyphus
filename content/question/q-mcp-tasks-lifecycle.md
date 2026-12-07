{"id":"q-mcp-tasks-lifecycle","title":"MCP Tasks 扩展和 Agent 的长任务有什么关系？","type":"question","category":"MCP","date":"2026-12-04","summary":"MCP Tasks 扩展和 Agent 的长任务有什么关系？","tags":["MCP"],"related":["mcp-evolution-and-alternatives"],"stage":"实现机制","status":"initial","source":"用户提供的 MCP 面试问答第二批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**面试回答**

当一次模型上下文协议（MCP，Model Context Protocol）请求耗时较长时，Tasks 扩展定义了如何异步返回任务句柄、查询状态、补充输入和取消任务。它可以成为
Agent 长任务执行的底层机制之一，但不等于完整的 Agent 工作流引擎。

Agent Runtime
仍需要管理任务目标、多个步骤、跨轮上下文、重试、恢复和最终报告；Tasks
主要管理某个协议请求对应的异步执行生命周期。

专题资料：[MCP 的技术演进与替代调用方式](#/doc/mcp-evolution-and-alternatives)
