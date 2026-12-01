{"id": "q-mcp-transport-choice", "title": "本地 stdio 和远程 Streamable HTTP 的 MCP 服务怎么选？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "对比部署、依赖、授权和 HTTP 流式响应。", "tags": ["MCP", "工具接入"], "related": ["mcp-transport-versioning"], "stage": "技术选型", "status": "initial", "factStatus": "通用原理", "source": "K027/K028，外部面经 10 第 132 题、12 第 155 题", "followups": ["q-mcp-version-compat"]}

## 参考回答

如果能力跟本地文件、工具链或用户环境绑定，我会优先考虑由客户端启动 stdio 子进程。接入时检查可执行路径、运行依赖、工作目录和文件访问范围。协议走标准输入输出，普通日志走 stderr，避免混入协议消息。

多人共享的知识或业务能力更适合集中部署，用 Streamable HTTP 接入。这样便于统一发布，也要处理网络、超时、认证和授权。Streamable HTTP 的 POST 可以返回 JSON 或 SSE。独立 GET 流是否存在要看协议版本。传输、部署位置和工具实际访问的资源分别判断。
