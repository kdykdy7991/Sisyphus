{"id":"q-agent-mcp-credential-scope","title":"Agent 平台如何实现 MCP 工具授权与凭据治理？","type":"question","category":"工具调用与能力扩展","date":"2026-12-02","summary":"第十批面经整理：Agent 平台如何实现 MCP 工具授权与凭据治理？","tags":[],"related":["mcp-integration-design","agent-sandbox-review","mcp-protocol-server-practice"],"stage":"工程实践","status":"initial","source":"本地技术与面试问答原稿 Q121；K029、K083、K088、K297；用户提供的第十批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-07T07:36:27.552Z"}

## 参考回答
我的设计是把模型上下文协议（MCP，Model Context Protocol）的连接认证和工具业务参数认证分开。连接认证由平台统一管理，凭据加密存储；业务系统访问所需的敏感参数由调用方按请求提供，运行时按照 Server、Tool 和参数名的绑定规则注入，不将真实凭据传给模型。

任务受理时根据 API 密钥（API Key）确定可使用的模型、Skill、MCP 和工具集合，Run 固化工具版本和授权配置；工具执行前再次校验实时权限、参数和业务限制。模型只看到被授权的工具描述及非敏感参数，实际请求由执行器构造。这样既可以复用 MCP 连接，又避免模型接触 token、不同任务串用凭据，以及通过伪造参数绕过授权。Run 快照保证配置可审计，但不是撤权后的通行证。

## 深入理解
### 3.1 两层身份的边界
![两层认证与信任边界](/media/batch10-credential-layers.svg)

> **工具执行中的凭据隔离**。最上方链路中，模型只接收公开参数定义。执行器在调用时校验权限并注入凭据，再向服务端发送完整请求。下方区分平台调用许可、连接凭据和随业务请求注入的凭据。
>
> 原创示意，协议授权参考 [MCP 官方授权规范](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)。

| 类型 | 示例 | 生命周期 | 模型可见性 |
|---|---|---|---|
| 平台调用身份 | Router API Key | 调用方长期配置，可撤销 | 不可见 |
| MCP 连接认证 | MCP Server 的服务 token | 平台管理、轮换 | 不可见 |
| 工具业务凭据 | 工单系统 authToken | 本次 Operation 请求 | 不可见 |
| 工具业务参数 | station_id、查询时间 | 本次调用 | 经授权可见 |

Router V1 的选择是连接凭据统一由 MCP 管理中心保管，不在每次 Task 请求中接受 connection_credential；工具业务 token 仍按请求提供。这降低接入复杂度。代价是连接身份不能天然代表调用方，业务系统必须通过独立业务身份或平台授权实现隔离，不能仅凭共享连接 token 断言租户身份。

### 3.2 从工具注册到执行
示意注册记录：
```json
{"server_id":"tickets","tool_name":"query_ticket","revision":12,
 "secret_bindings":[{"param":"authToken","source":"operation.tool_credential"}],
 "public_schema":{"type":"object","properties":{"ticket_id":{"type":"string"}},"required":["ticket_id"]}}
```
secret_bindings 是平台自定义字段，不是 MCP 标准字段。公有 schema 从原 schema 投影，删除敏感参数及其 required 项，拒绝模型自行提交这些字段；最终注入后按完整服务端 schema 再校验。Operation 级凭据不应混入跨任务 Session 或 Handoff。用受控 secret store 或短期引用保存；不要将明文写进 Run 快照、日志或工具异常。

```python
def dispatch(call, run, operation):
    tool = run.tool_snapshot.resolve(call.name)
    authorize_now(operation.principal, tool.identity)
    args = validate_public_schema(tool, call.args)  # 禁止额外字段
    check_business_scope(operation.principal, args)
    secret = resolve_secret(operation.id, tool.server_id, tool.name)
    full_args = inject_bound_fields(args, secret, tool.bindings)
    validate_full_schema(tool, full_args)
    result = client_for(tool.server_id).call(tool.name, full_args)
    return sanitize_result(result)  # 包含异常、日志与结构化字段
```

### 3.3 如何避免串权和泄漏
- 实时授权由调用方身份、工具、资源及参数范围共同决定，allowed_tools 只是一层。工具注释或模型判断不能替代授权。
- 加密存储应考虑密钥独立保管、轮换、访问审计；连接池按连接身份与服务端隔离，业务凭据使用局部不可变对象，不修改全局环境变量。
- 对服务端返回内容进行字段投影、敏感信息检测及日志脱敏；不要承诺正则能识别所有泄露。恶意 MCP 服务能接触传入的业务 token，接入需审查、网络限制、最小 scope。
- Run 冻结的是非秘密配置、版本和凭据引用；真正执行时重新检查撤权与有效期。凭据轮换可能改变外部可访问性，审计重放不能保证结果一致。

### 3.4 验收
使用两个并发 Operation、同名工具但不同 token，捕获测试服务器收到的请求，断言 token 与各自调用者一致；向公开参数伪造 authToken 应拒绝；工具返回 token 的恶意测试不得进入模型或日志；撤权后即使 Run 已冻结也不得再执行。测试使用假凭据。

## 项目实践
已确认设计包括 MCP 凭据加密、请求级敏感参数注入、Server+Tool+参数名绑定、API Key 工具许可和 Run 快照。上面的细粒度资源授权、密钥轮换及恶意输出测试是进一步的设计和验收建议。

## 可能追问
- **为什么不把 token 放 System Prompt？** 模型上下文不是秘密存储，可能通过输出、工具参数、日志或提示注入暴露。
- **OAuth token 能直接转发给下游吗？** 不应默认 token passthrough；验证 audience、scope，按各服务需要使用正确的独立凭据或授权交换。
- **模型看不到必需字段怎么调用？** 公有 schema 与执行 schema 分离，执行器注入后验证完整参数。

## 参考来源
- [MCP Authorization（历史版本）](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- [MCP 2026-07-28 规范演进](https://blog.modelcontextprotocol.io/posts/2026-07-28/)

### 补充回答：在 Agent 平台中，如何实现 MCP 工具授权与敏感凭据治理？

**考察重点**

- 是否理解连接认证、工具授权和业务凭据是不同层次；
- 是否能将 MCP 接入和 Agent 平台运行时治理结合；
- 是否能解释权限如何进入一次具体 Run，而不是只说“做了鉴权”。

**面试回答（结合项目实践）**

我会把它拆成三层。

第一层是平台接入授权。平台通过 API Key
管理调用方可使用的模型、Skills、MCP Server/Tool 和执行策略，并在创建 Run
时冻结配置，避免任务执行过程中权限配置发生漂移。Run 级别还会明确
`allowed_tools`，限制本次执行真正可调用的工具范围。

第二层是 MCP Server 连接凭据。连接外部 MCP Server
所需的认证凭据由平台统一配置和保管，不要求调用方在每次 Task 或 Operation
请求中重复传递连接凭据。

第三层是工具业务敏感参数。比如某个工单查询工具需要业务系统的
`authToken`，它属于工具执行所需的业务凭据，不应直接暴露给模型。调用方按请求提供相应的
`tool_credential`，平台依据 MCP Revision
的参数注入规则，在执行时注入敏感参数，模型只看到普通工具定义和非敏感参数。

这样可以把“谁能接入哪个 Server”“本次 Run 能调用哪些 Tool”和“执行某个
Tool 时使用什么业务身份”分开治理。

**深入理解**

| 层次            | 管理对象                                         | 核心问题                             |
|-----------------|--------------------------------------------------|--------------------------------------|
| 平台授权        | API Key、模型、Skills、MCP Server/Tool、执行策略 | 这个调用方允许使用哪些能力？         |
| Server 连接认证 | MCP Server 的连接凭据                            | 平台如何合法连接外部 MCP Server？    |
| 工具业务凭据    | 请求级 `tool_credential`、敏感参数注入规则       | 本次工具调用以什么业务身份访问数据？ |

**可能追问**

- 为什么不把 Token 直接放在 Tool Schema 中？

  Schema 是模型可见的调用契约。把 Token
  放进去会让模型接触敏感凭据，也会增加日志、上下文和提示注入导致泄露的风险。应由平台在受控执行阶段注入。

- 为什么连接凭据不跟着每次 Task 请求传？

  MCP Server
  的连接身份属于平台管理的接入配置，统一保存和轮换更容易治理；业务调用所需的请求级凭据则按工具和调用场景单独处理，二者不应混为一谈。

- `allowed_tools` 是否足够？

  不够。它解决的是本次 Run 可以调用哪些工具；Server
  仍需验证业务用户、租户、资源范围和操作权限。工具列表可见不代表调用者一定有权访问所有业务数据。

------------------------------------------------------------------------

专题资料：[MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)

## 复习优先级

建议按以下顺序掌握：

1.  **必须能讲清：** MCP 解决什么问题、Host/Client/Server 分工、MCP 与
    Function Calling 的区别。
2.  **必须能讲清：** stdio、旧版 HTTP+SSE、Streamable HTTP 的差异，以及
    2025/2026 协议版本变化。
3.  **必须能展开：** Tool 的
    Schema、结果、错误、Annotations、粒度和安全设计。
4.  **结合项目准备：** 平台授权、Server
    连接凭据、请求级业务凭据注入三层治理。
