{"id":"q-mcp-agent-identity-delegation","title":"MCP 为什么需要 Agent 身份和权限委托？","type":"question","category":"MCP","date":"2026-12-04","summary":"MCP 为什么需要 Agent 身份和权限委托？","tags":["MCP"],"related":["mcp-evolution-and-alternatives"],"stage":"核心原理","status":"initial","source":"用户提供的 MCP 面试问答第二批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**面试回答**

当 Agent 从用户交互式调用变成后台工作负载，或者主 Agent 将任务委托给子
Agent
时，单纯依赖用户登录授权就不够了。系统需要知道当前执行主体是谁、代表谁执行、被委托了哪些权限，以及权限何时失效。

合理方向是使用 Agent
自身身份、短期且受众受限的凭据、最小权限委托和完整审计链。需要注意，模型上下文协议（MCP，Model Context Protocol）
官方在 2026 年路线图中仍将 Agent
身份和委托作为重点推进方向，不能把未来目标说成已经全部标准化。

专题资料：[MCP 的技术演进与替代调用方式](#/doc/mcp-evolution-and-alternatives)

## 面试复习方法

建议按三道主问题练习：

1.  **谈 MCP 理解：** 重点讲清统一接入的价值，以及 MCP 与 Agent
    其他技术的分工。
2.  **谈 MCP 局限：**
    重点讲接入维护成本、工具上下文膨胀、多轮交互延迟和治理边界。
3.  **谈替代方案：** 重点讲 Tool Search、Code Mode、Skills
    的差异，以及它们与 MCP 的组合关系。

如果面试官继续追问，优先准备：

- Tool Search 的检索、缓存和权限过滤；
- Code Mode 的执行架构与沙箱安全；
- Skills 的文件结构和渐进式加载；
- Tasks 的异步生命周期；
- Agent 身份、最小权限和委托链。
