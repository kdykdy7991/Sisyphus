{"id":"q-agent-mcp-credential-scope","title":"如何设计 Agent 的 MCP 工具与凭据治理？","type":"question","category":"工具调用与能力扩展","date":"2026-12-02","summary":"按调用身份、任务授权和审计范围限制工具与凭据。","tags":[],"related":["mcp-integration-design","agent-sandbox-review"],"stage":"工程实践","status":"initial","source":"本地技术与面试问答原稿 Q121；K029、K083、K088、K297","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

按业务用途和租户声明可见工具，执行端再次校验目标和授权，凭据存服务端、最小作用域、定期轮换并审计。传给模型的是必要工具说明和可用范围，日志应脱敏。高风险写入需要独立确认、幂等与核查。测试包含越权身份、过期凭据、只读降级和错误授权；某个接入环境支持什么鉴权要按实际协议与部署核对。

延伸阅读：[配套资料](#/doc/mcp-integration-design)、[配套资料](#/doc/agent-sandbox-review)。
