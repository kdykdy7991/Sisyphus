{"id":"q-mcp-tool-refresh","title":"MCP 工具如何发现、注册、路由及刷新？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：MCP 工具如何发现、注册、路由及刷新？","tags":["MCP","工具接入"],"related":["mcp-tool-discovery","tool-injection","q-ctx-prefix-fold","mcp-protocol-server-practice"],"stage":"工程实践","status":"initial","factStatus":"通用原理","source":"原问答 Q019、K029/K030；MCP Tools 规范；用户提供的第十批面经审核稿","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答
模型上下文协议（MCP，Model Context Protocol）的服务端工具定义变化后，客户端需要重新发现并更新自己的工具目录，模型不会因为服务端新增工具就立即知道。Host 还需要将更新后的工具按权限和任务策略转换为模型 API 可接受的定义，只有后续使用新定义的推理请求才能看到变化。

我会把发现、审核发布、运行（Run）快照和实际执行分开。对外名称使用稳定且唯一的映射，绑定 Server、原始工具名和目录修订版本（Revision）。当前运行保留已冻结配置，不随全局目录无条件变更；如果工具被撤权或删除，应阻止调用或按明确策略终止，不能为了兼容偷偷切换到另一版本。Router V1 不采用 Run 中任意动态接入 MCP 的方式。

## 深入理解
![目录版本与运行快照](/media/batch10-mcp-refresh.svg)

> **工具目录刷新到模型可见的过程**。从左到右依次是服务端变更、客户端发现、宿主审核发布和下次模型请求载入工具定义。图下方的存量运行仍按冻结配置执行，实际调用前继续检查撤权。
>
> 原创流程图，协议通知部分参考 [MCP 官方工具目录变更说明](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture#subscribing-to-changes)。

### 3.1 发现与刷新协议
2025-11-25 及相关历史版本：Client 通过 `tools/list` 查询；若 Server 声明 `tools.listChanged` 能力，可发送 `notifications/tools/list_changed`，Client 接收后重新查询。不是所有服务都支持通知。2026-07-28 版引入 `subscriptions/listen`，客户端通过相应过滤器订阅工具列表变化，收到事件后刷新；不应把旧连接上的主动通知机制当成新版默认行为。无订阅支持时可在注册、显式刷新或目录缓存有效期（TTL，Time to Live）届满后重新查询，按服务能力和版本处理。缓存列表时应考虑权限身份和版本，避免共享越权结果。

### 3.2 目录结构与路由
```json
{"public_name":"tickets__query_alerts","server_id":"srv_17","remote_name":"query_alerts",
 "revision":12,"schema_hash":"sha256:...","permission":"alerts.read","credential_binding_ref":"cb_3"}
```
`public_name` 由 Host 生成并符合模型 API 名称约束；同名工具来自多个 Server 时显式去冲突，不能直接按名称搜索所有服务。原始定义常见字段 `name`、`description`、`inputSchema`，还可有 `title`、`outputSchema`、`annotations` 等，具体以协议版本为准。annotations 是提示，不是可信安全承诺。

```python
def publish_catalog(server, pages):
    tools = normalize_and_validate(pages)
    diff = compare(active_revision(server), tools)
    candidate = store_immutable_revision(server, tools)
    review_schema_permissions_and_secrets(diff)
    atomic_publish(candidate)

def resolve_tool(run, name):
    binding = run.allowed_snapshot[name]  # 不查全局最新名称
    assert authorized_now(run.principal, binding)
    return binding
```
若远程 Server 原地替换 schema，平台冻结旧定义并不能冻结远端代码；需要版本化部署、能力探测、兼容检查，或让当前调用明确失败并要求新 Run。对于被删除的工具，不能继续使用缓存定义绕过实时限制。

![新目录与存量 Run 的可见性](/media/batch10-mcp-revisions.svg)

> **工具版本发布与运行快照**。目录发布第 13 版后，已有运行 A 仍引用第 12 版，新运行 B 选择第 13 版。旧快照能保留配置引用，但远端原地替换后仍需确认旧实现是否可用。
>
> 原创示意，展示题中平台的目录发布与运行快照。

### 3.3 何时模型能看到变化
Server 变化 → Client 重新发现 → 新 Revision 审核发布 → 新 Run/允许刷新边界 → 下次模型请求注入新 tools。已有模型请求无法被后台改写。目录更新与执行过程可通过事件 ID、schema hash 和 Revision 关联审计。

### 3.4 验收
模拟两个 Server 的同名工具；删除工具后旧 Run 调用应明确失败或按版本策略执行旧部署；新增工具不自动扩大 API Key 权限；变更参数类型后新 Run 使用新 schema；接收重复通知不重复发布；跨租户缓存不得泄漏工具定义。

## 项目实践
V1 的已确认约束是预注册 MCP、API Key 配置、Run 级 allowed_tools 与冻结快照；动态通知自动刷新、审核发布和远端版本化部署是可选扩展，不是当前已实现能力。

## 可能追问
- **为什么不每轮 tools/list？** 会增加延迟、造成上下文不稳定与授权竞态；按版本刷新并在执行时校验更可控。
- **新增 Server 能否立即让所有 Agent 调用？** 不行，还需授权、schema 适配、凭据绑定和 Run 策略。
- **删除工具后如何处理历史重放？** 记录旧定义和结果；真实重跑需新授权和兼容环境。

## 参考来源
- [MCP Tools 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
- [MCP TypeScript SDK 协议版本](https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions)
- [MCP 订阅机制](https://php.sdk.modelcontextprotocol.io/run/subscriptions/)

### 补充回答：MCP 工具如何发现、调用和动态更新？

**考察重点**

- 是否理解工具目录不是模型凭空知道的；
- 是否能说清 `tools/list` 与 `tools/call`；
- 是否理解动态更新、缓存和权限过滤。

**面试回答**

MCP Client 通过 `tools/list` 获取 Server
当前可用的工具列表。每个工具包含名称、描述、输入 Schema，还可以包含输出
Schema 和行为注解。Host
再根据任务、权限和上下文预算决定向模型暴露哪些工具。

模型选中某个工具后，Host 将工具名称和参数交给 MCP Client，由 Client 发送
`tools/call` 请求。Server 执行后返回结果。

如果工具目录发生变化，Server 可以声明 `listChanged`
能力，并在目录变化时发送通知；Client
收到通知后重新获取工具目录。新版本还提供列表缓存提示，Client 可以根据
TTL 和缓存范围决定何时刷新。

**深入理解**

需要区分三个环节：

1.  **发现：** `tools/list` 获取工具定义；
2.  **调用：** `tools/call` 请求执行指定工具；
3.  **刷新：** 目录变化通知、重新拉取和缓存失效。

动态发现不等于每次推理前都必须重新拉取全部工具。对于工具较多的
Agent，Host
可以维护工具目录缓存，再结合权限过滤、按需选择和缓存更新机制控制上下文开销。

**可能追问**

- 工具列表变化后，模型会自动知道吗？

  不一定。Server 发出通知后，还需要 Client
  订阅并处理通知、重新拉取目录，再由 Host
  更新模型可见的工具定义。是否自动更新取决于完整实现链路。

- 多个 Server 都有一个 `search` 工具怎么办？

  聚合多个 Server 工具时需要避免名称冲突，例如在内部路由名中加入 Server
  标识，或者使用命名空间映射。

- 工具目录是否可以按用户权限不同而不同？

  可以。Server
  可以根据每次请求携带的授权信息返回该调用方有权使用的工具集合，但必须保证
  `tools/list` 和 `tools/call` 的授权判断一致。

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)
