{"id": "q-mcp-role", "title": "MCP 解决了什么问题？Host、Client、Server 各负责什么？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "区分应用运行、协议连接、外部能力提供和模型工具调用。", "tags": ["MCP", "工具接入"], "related": ["mcp-tool-discovery", "tool-call-lifecycle"], "stage": "基础定义", "status": "initial", "factStatus": "通用原理", "source": "原问答 Q018，K025/K026"}

## 参考回答

MCP 统一了 AI 应用接入外部工具和数据的协议。比如不同应用要查同一个文档库，可以共用实现了统一接口的 Server。Host 负责组织用户和模型交互、决定向模型提供哪些能力。MCP Client 负责和 Server 做协议通信。Server 接到请求后访问底层系统，提供工具、资源或提示模板。

如果模型用 Function Calling 提出查文档的意图，Host 会校验并映射到相应 MCP 工具，再由 Client 发出请求。标准化能减少重复接入工作，业务适配、身份权限和故障处理仍由应用和服务承担。
