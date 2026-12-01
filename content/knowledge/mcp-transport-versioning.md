{"id": "mcp-transport-versioning", "title": "MCP 的传输与版本兼容：从 initialize 到请求级元数据", "type": "knowledge", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "区分协议、传输和部署，用两个协议版本解释远程接入与兼容性排查。", "tags": ["MCP", "Streamable HTTP", "版本兼容"], "related": ["tool-call-lifecycle", "mcp-tool-discovery", "q-mcp-transport-choice", "q-mcp-version-compat"]}

## 从哪一层开始排查

MCP 用 JSON-RPC 表达请求、响应和通知。请求的 `id` 用于关联响应，`method` 指定协议操作，例如 `tools/list`。stdio 和 Streamable HTTP 决定这些消息怎样跨进程或网络传送。一个 HTTP 连接成功后，仍要验证端点、协议版本、已实现能力和调用身份。

| 部署 | 常见传输 | 工程检查 |
| --- | --- | --- |
| 桌面应用启动本地子进程 | stdio | 可执行文件、依赖、工作目录、运行身份及文件访问范围。stdout 留给协议帧，普通日志写 stderr |
| 多客户端共享服务 | Streamable HTTP | 端点、网络与超时、身份授权、资源容量、监控及发布兼容性 |

部署位置与传输可独立选。例如本机也可运行 HTTP Server。stdio 下面的工具同样可以访问网络，所以本地启动时还要考虑它实际拿到的数据、凭据及出站权限。 [MCP 2026-07-28 传输概览](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports)

## 三个历史版本里的 HTTP 行为

| 协议版本 | 请求和流式响应 |
| --- | --- |
| 2024-11-05 | 旧 HTTP+SSE 用 SSE 通道接收服务端消息，并告知客户端向哪个端点 POST |
| 2025-11-25 | Streamable HTTP 使用同一个 MCP 端点。POST 可收到 JSON 或 SSE，客户端也可尝试独立 GET 流，服务端可以拒绝该 GET。HTTP 会话标识由服务端按需分配 |
| 2026-07-28 | 标准 Streamable HTTP 以 POST 为主，响应可用 JSON 或请求范围内的 SSE。协议级会话和旧的独立 GET 流退出，订阅另走 `subscriptions/listen` |

因此，抓包看到 `text/event-stream` 时，还应看 HTTP 方法、端点以及它是否属于某次 POST 响应。 [2025-11-25 传输规范](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) · [2026-07-28 发布说明](https://blog.modelcontextprotocol.io/posts/2026-07-28/)

## 版本与能力怎么确认

**握手版本（以 2025-11-25 为例）**。客户端在 `initialize` 提议一个 `protocolVersion` 并声明客户端能力。服务端支持该版本时回相同版本，否则回应它支持的版本，同时声明服务端能力。客户端确认能处理应答版本后，发 `notifications/initialized`，后续按双方声明使用功能。HTTP 后续请求按该版本要求携带版本头，如被分配会话 ID 还要携带该标识。 [MCP 2025-11-25 生命周期](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)

**2026-07-28**。常规请求逐条声明协议版本和客户端能力，HTTP 按绑定要求镜像相关元数据。客户端可以先调用 `server/discover` 看服务端支持的版本及能力，也可以发首个请求并处理不支持版本错误。收到错误的支持列表后，客户端选择自己实际实现的兼容版本。若要回到旧版，需按旧版生命周期建立通信。 [MCP 2026-07-28 版本与兼容](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning)

## 兼容性验收

把协议版本和 SDK 版本分别记下来。用固定的只读测试工具做一次能力声明、列表分页、调用和结果解析，再测缺少可选能力、客户端不支持服务端返回版本，以及权限不足等路径。可选能力缺失时关闭对应功能，核心能力缺失时明确说明不可用。测试结果中区分传输失败、版本不兼容、方法未实现和授权失败。版本一致后仍要验证具体方法。

## 来源

本地 K027、K028、原问答 Q018，以及外部面经 10 第 132 题、12 第 155–156 题。协议细节按上文所列版本核实。面经中“双方交换版本列表”的描述适合提示兼容性方向，握手版的具体交互以单个版本提议与回应为准。
