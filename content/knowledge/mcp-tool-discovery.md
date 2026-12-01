{"id": "mcp-tool-discovery", "title": "MCP 工具发现与动态更新：从 tools/list 到实际执行", "type": "knowledge", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "讲清列表分页、授权范围内的缓存与变更后的安全收敛。", "tags": ["MCP", "工具发现", "Schema"], "related": ["tool-injection", "tool-call-lifecycle", "mcp-transport-versioning", "q-mcp-tool-refresh"]}

## Host 如何把工具交给模型

MCP Server 可发布 Tools、Resources 和 Prompts。Tools 表达可请求的操作，Resources 提供可读内容，Prompts 提供可复用的交互模板。Host 组织用户交互与模型调用，使用 MCP Client 对接 Server。模型侧的 [Function Calling](#/doc/tool-call-lifecycle) 负责表达调用意图。Host 根据调用名定位对应 Server，经 Client 发起 `tools/call`。

发现工具时读取 `tools/list`，跟随 `nextCursor` 直到列表完整。多个 Server 都叫 `search` 时，用 Host 配置中的稳定来源标识消歧，并保留模型工具名与原协议名称的映射。声明 `inputSchema` 说明参数结构，执行时还要验证业务约束和用户授权。Annotations 可帮助应用理解行为，写操作由执行层策略控制。 [MCP 2026-07-28 Tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)

## 列表变化怎样同步

| 版本 | 更新机制 |
| --- | --- |
| 2025-11-25 | 服务端声明 `tools.listChanged` 后可发 `notifications/tools/list_changed`。客户端收到后重新列举 |
| 2026-07-28 | 列表支持按 `ttlMs` 和 `cacheScope` 缓存。声明支持变更通知的服务端可通过客户端选择接收该通知的 `subscriptions/listen` 流传送 |

变更通知适合做失效信号。重新分页拉取工具定义，再形成新的列表快照。无法订阅时按版本和缓存约束刷新，重连、权限变化、调用发现工具失效等情况也应复核。缓存遵循服务端声明的作用域，授权相关的工具集避免在不同用户或身份之间复用。 [2025-11-25 Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) · [2026-07-28 发布说明](https://blog.modelcontextprotocol.io/posts/2026-07-28/)

## 正在推理的调用碰到更新怎么办

以教学情景为例。某轮向模型提供了旧版可用工具，模型输出后，执行器发现该工具已删除，或同名定义的参数已经变更。在发起调用前核对当前授权和参数契约。接口不兼容时返回明确的工具不可用或参数变更结果，让 Host 在下一轮提供刷新后的工具集。对于已有副作用的调用，先确认执行状态，再决定恢复方式。 [重试与幂等边界](#/doc/tool-retry-safety)

可分别验证工具发现、模型注入及实际执行。测试可覆盖分页后才出现的工具、重名工具、列表更新通知丢失、权限变化以及模型使用旧参数等情况。按任务筛选模型能看到的工具和列表刷新是两步。注入顺序与提示缓存的取舍见 [工具定义如何进入上下文](#/doc/tool-injection)。

## 来源

整理自本地 K025、K026、K029、K030 与原问答 Q018、Q019。版本行为以上文链接为准，示例为通用教学情景。
