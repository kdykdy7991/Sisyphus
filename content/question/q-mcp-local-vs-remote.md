{"id":"q-mcp-local-vs-remote","title":"本地 MCP Server 和远程 MCP Server 有什么区别？如何选择？","type":"question","category":"MCP","date":"2026-12-04","summary":"本地 MCP Server 和远程 MCP Server 有什么区别？如何选择？","tags":["MCP"],"related":["mcp-protocol-server-practice"],"stage":"技术选型","status":"initial","source":"用户提供的 MCP 面试问答第一批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**考察重点**

- 是否理解部署位置与传输方式的关系；
- 是否能从性能、资源、复用和安全角度权衡；
- 是否避免“本地没有安全机制”的错误结论。

**面试回答**

本地服务端实现模型上下文协议（MCP，Model Context Protocol），通常由宿主（Host）在本机启动子进程，通过标准输入输出（stdio）
进行通信，适合访问本地文件、开发环境和本机工具。它不需要 HTTP
网络往返，部署简单，但会占用本机资源，也需要处理进程权限、凭据和执行隔离。

远程 MCP Server 独立部署，通过 HTTP 访问，适合多个 Agent
或用户共享业务能力，也便于集中管理、审计和扩缩容。代价是网络延迟、服务可用性和认证授权治理要求更高。

选择时主要看工具是否依赖本地环境、是否需要跨应用复用、是否需要集中治理，以及安全边界在哪里。

**可能追问**

- 本地 Server 一定比远程快吗？

  通常少一次网络往返，但仍要看本地进程启动、工具自身执行和本机资源竞争。不能只根据传输方式判断整体耗时。

- 本地 Server 是否不需要认证？

  不能这么说。它可能继承当前用户的操作系统权限，访问本地文件和命令。仍需限制可访问目录、命令范围、环境变量和进程权限。

- 远程服务端一定要使用 OAuth 2.0（基于访问令牌的授权框架）吗？

  不一定。MCP 的 HTTP 授权规范提供 OAuth
  相关机制，但具体使用取决于服务的安全模型。生产部署仍需做好
  传输层安全协议（TLS，Transport Layer Security）、认证、授权、网络访问控制和审计。

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)
