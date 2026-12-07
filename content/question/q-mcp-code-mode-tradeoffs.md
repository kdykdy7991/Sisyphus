{"id":"q-mcp-code-mode-tradeoffs","title":"Code Mode 为什么能减少模型往返？它的主要风险是什么？","type":"question","category":"MCP","date":"2026-12-04","summary":"Code Mode 为什么能减少模型往返？它的主要风险是什么？","tags":["MCP"],"related":["mcp-evolution-and-alternatives"],"stage":"工程实践","status":"initial","source":"用户提供的 MCP 面试问答第二批","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答

**面试回答**

使用模型上下文协议（MCP，Model Context Protocol）逐步调用工具时，每执行一步就把结果返回模型，由模型决定下一步。程序化工具调用（Code Mode）把确定性的循环、分页、过滤和计算组织成脚本，由执行环境连续完成，减少中间结果进入模型上下文和模型重复推理的次数。

它的主要风险是模型生成代码的执行安全。需要使用隔离沙箱、最小权限工具代理、网络访问控制、凭据隔离、资源配额和审计；对于高风险写操作还需要独立授权或人工确认。

专题资料：[MCP 的技术演进与替代调用方式](#/doc/mcp-evolution-and-alternatives)
