{"id":"q-mcp-tool-search-vs-discover","title":"Tool Search 和 MCP 2026 的 `server/discover` 有什么区别？","type":"question","category":"MCP","date":"2026-12-04","summary":"Tool Search 和 MCP 2026 的 `server/discover` 有什么区别？","tags":["MCP"],"related":["mcp-evolution-and-alternatives"],"stage":"技术对比","status":"initial","source":"用户提供的 MCP 面试问答第二批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**面试回答**

`server/discover` 主要用于发现服务端支持的模型上下文协议（MCP，Model Context Protocol）版本、能力和扩展。工具搜索（Tool Search）则是从工具目录中检索当前任务需要的具体工具。

前者是协议能力发现，后者是业务工具发现。即使 Client 已经通过
`server/discover` 知道 Server 支持
Tools，也不意味着已经知道哪一个工具适合当前任务。

专题资料：[MCP 的技术演进与替代调用方式](#/doc/mcp-evolution-and-alternatives)
