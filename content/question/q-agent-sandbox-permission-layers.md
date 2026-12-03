{"id":"q-agent-sandbox-permission-layers","title":"Agent 的沙箱、工具授权和人工审批分别解决什么风险？为什么不能互相替代？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"分清进程隔离、服务授权和用户确认，并验证拒绝确实生效。","tags":[],"related":["agent-sandbox-review"],"stage":"核心原理","status":"initial","source":"本地技术与面试问答原稿 Q035–Q040、Q122、Q136、Q210–Q212；K081–K090；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03"}

## 参考回答

我将这三种机制看成不同层次的纵深防御。沙箱限制代码进程能够访问哪些文件、网络、进程和资源，控制执行环境的影响范围。工具授权决定调用方或 Run 可以调用哪些业务能力，以及允许访问哪些资源和参数。人工审批用于需要人确认意图和风险的高影响操作，比如设备重启、删除或对外发送。

三者不能互相替代。即使 Shell 被隔离，已授权的 MCP 工具仍可能修改外部系统；即使工具有 allowlist，如果模型能够通过通用 Shell 绕过约束，权限也失效；人工批准一次操作也不代表应该开放整个环境。因此所有工具执行入口都要做服务端权限检查，凭据最小化，审批绑定具体操作、参数和有效期，并记录审计事件。

我们的平台以 bwrap 限制受限脚本执行环境，已注册 MCP 工具按配置授权，工具敏感参数在执行端注入而不暴露给模型。人工审批作为高风险操作的治理方案，是否已有完整审批流程需要区别说明。

## 深入理解

| 机制 | 保护对象 | 不能单独保证 |
|---|---|---|
| Sandbox | 文件系统、网络、进程、资源 | 已授权外部 API 的业务安全 |
| Tool authorization | 工具、参数、资源与身份 | 任意代码执行环境隔离 |
| Human approval | 特定高风险动作的确认 | 全局权限、沙箱安全或自动撤销 |

MCP 是接入协议，不天然提供端到端业务授权。提示词也不是强制权限控制。审批应绑定规范化工具参数、调用者、目标资源及短时效，执行前再次验证，防止审批后参数被替换。还需防止工具输出中的提示注入；外部数据不能提升权限。bwrap 的安全性取决于具体命名空间、挂载、继承 FD、能力和宿主配置；CPU/内存硬限制通常还需 cgroups 等。

![Agent 机制示意图](/media/batch01-security.svg)

## 项目实践与事实边界

资料记录：Router sandbox 的 bwrap 禁网络、只读挂载，Python/Node 首验通过；MCP 凭据加密、敏感参数按 Server+Tool+参数名注入，Run allowed_tools。未确认完整人工审批、所有资源限制和网络隔离边界的安全测试。

## 可能追问

**Q1：模型不知道 Token，是否就一定安全？**

不是。工具仍拥有凭据对应的能力；应最小权限、参数校验、限制输出和审计，防止间接滥用。

**Q2：工具 allowlist 为什么不够？**

合法工具可能被用于不合法资源或参数，例如操作其他设备；需要资源级和参数级权限。

**Q3：沙箱能不能防止 prompt injection？**

不能消除。它只能限制攻击成功后的影响范围；还要隔离不可信内容、服务端授权和必要审批。

## 参考来源

- [Claude Code — How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [Anthropic — Steering Claude Code](https://claude.com/resources/articles/steering-claude-code-skills-hooks-rules-subagents-and-more)
- [OpenAI — Computer use 工具指南](https://developers.openai.com/api/docs/guides/tools-computer-use)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。

## 补充追问

**追问：用户要求删除被保护的资源怎么办？** 先区分“允许但须确认/审批”与“业务策略明确禁止”。对后者，服务端策略拒绝，即使用户确认或模型要求也不能绕过；对前者，审批绑定具体资源、动作、参数和有效期，执行前重新验证。合法工具不代表有权操作所有资源。
