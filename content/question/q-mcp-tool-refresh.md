{"id": "q-mcp-tool-refresh", "title": "MCP Server 新增或删除工具后，客户端和模型何时能看到变化？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "区分重新发现、模型注入和执行前校验，并处理旧 Schema。", "tags": ["MCP", "工具接入"], "related": ["mcp-tool-discovery", "tool-injection", "q-ctx-tools"], "stage": "工程实践", "status": "initial", "factStatus": "通用原理", "source": "原问答 Q019、K029/K030；MCP Tools 规范"}

## 参考回答

我会把工具发现、模型可见和执行分三步。先按所用协议版本刷新 tools/list，分页拉齐。如果支持变更通知，把通知当作列表失效信号。支持列表缓存时遵守有效期和作用域，授权相关内容不能跨用户共享。

Host 从新列表里重新选择可注入的工具，通常到下一次模型请求才会看到变化。已经在推理的调用即使按旧定义生成了参数，执行前仍要核对工具是否存在、参数契约和权限是否有效。旧工具不可用时反馈错误并刷新，避免把同名新工具当成兼容替代。
