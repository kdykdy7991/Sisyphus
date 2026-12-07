{"id":"q-mcp-vs-function-calling","title":"MCP 和 Function Calling 有什么区别？二者是否互相替代？","type":"question","category":"MCP","date":"2026-12-04","summary":"MCP 和 Function Calling 有什么区别？二者是否互相替代？","tags":["MCP"],"related":["mcp-protocol-server-practice"],"stage":"技术对比","status":"initial","source":"用户提供的 MCP 面试问答第一批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**考察重点**

- 能否区分模型 API 层与外部服务协议层；
- 是否理解两者在实际 Agent 架构中如何配合；
- 能否避免“MCP 就是 Function Calling”的错误表述。

**面试回答**

函数调用（Function Calling）解决的是模型如何表达工具调用意图：模型根据提供的工具定义，输出工具名称和参数，但真正执行函数仍然需要应用完成。

模型上下文协议（MCP，Model Context Protocol）解决的是 AI
应用如何以统一协议发现、连接和调用外部能力。它不仅定义工具调用，还涉及工具发现、资源、提示模板、传输和协议能力等。

二者不是同一层的技术，也不互相替代。实际应用中，Host 可以把 MCP Server
的工具定义转换成模型 API 所需的 Function Calling
Schema；模型产生工具调用后，再由 Host 通过 MCP Client 调用对应的
Server。

**深入理解**

可以记住两个动作：

- 模型侧：产生 Tool Call；
- 应用侧：把 Tool Call 路由到具体执行端。

如果外部工具是 MCP Server，Host 就可以通过 MCP Client
执行；如果是本地函数，也可以由应用直接调用。MCP
是可选的标准化接入层，不是所有函数都必须包装成 MCP Server。

**可能追问**

- MCP Server 的 Tool 最终是不是也会变成模型能调用的工具？

  通常是。Host 会把 Server 提供的工具描述映射为模型 API
  可理解的工具定义，但具体暴露哪些工具由 Host 的策略决定。

- 只有一个 Agent、几个内部函数，有必要上 MCP 吗？

  不一定。如果工具只在一个应用内部使用，直接函数调用可能更简单。多个
  Agent 或应用需要复用同一套能力、或者希望独立部署和治理时，MCP
  的价值更明显。

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)
