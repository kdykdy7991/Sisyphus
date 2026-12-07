{"id":"q-mcp-server-tool-design","title":"MCP Server 的 Tool 应该怎么设计？","type":"question","category":"MCP","date":"2026-12-04","summary":"MCP Server 的 Tool 应该怎么设计？","tags":["MCP"],"related":["mcp-protocol-server-practice"],"stage":"工程实践","status":"initial","source":"用户提供的 MCP 面试问答第一批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**考察重点**

- 是否有真正的工具接口设计经验；
- 是否理解 Schema、错误、注解、粒度和安全之间的关系；
- 能否从“让模型正确使用”而不是“函数能跑”出发。

**面试回答**

我会从六个方面设计模型上下文协议（MCP，Model Context Protocol）的工具接口。

第一是
description，要让模型知道工具做什么、适合什么场景、有哪些边界。第二是
inputSchema，参数尽量少，类型严格，枚举和范围约束尽量写清楚，同时由
Server 再做业务校验。第三是 outputSchema
和结果格式，尽量结构化、稳定，必要时同时提供可读文本。第四是错误处理，区分协议错误和工具执行错误，执行失败时返回可行动的原因，让模型知道如何修正。第五是
Annotations，声明只读、破坏性、幂等性和开放世界交互等行为提示，帮助 Host
决定是否确认。第六是工具粒度和安全边界，既不能把大量步骤拆成碎片，也不能做成职责不清的万能工具；权限、限流、超时、输出清理和审计必须在
Server 端落实。

**深入理解**

- 参数 Schema 是模型调用契约，不是权限系统；
- 输出 Schema 能帮助下游稳定消费，但不能替代结果质量设计；
- `isError: true` 是工具执行错误，不要和 JSON-RPC 协议错误混淆；
- Annotations 是提示，不是授权；
- 高风险操作要由 Host 和 Server 共同控制，不能只依赖模型自觉。

**可能追问**

- 工具粒度如何判断？

  看它是否对应一个清晰的业务能力，以及模型是否需要在中间步骤作决策。确定性的机械步骤可以由
  Server 内部组合；需要模型判断或独立授权的能力则适合拆成独立 Tool。

- 为什么不把所有业务 API 都暴露成 MCP 工具？

  API
  数量不等于模型可用能力数量。暴露太多会增加上下文成本、工具选择干扰和权限治理复杂度。应该根据
  Agent 的任务场景，抽象出稳定、语义清晰、权限可控的业务能力。

- `readOnlyHint` 能阻止工具写数据吗？

  不能。它只是行为提示，Server 仍必须在执行层确保只读，并由 Host
  根据可信程度决定如何使用这个提示。

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)
