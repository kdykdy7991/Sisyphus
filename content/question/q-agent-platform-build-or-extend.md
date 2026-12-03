{"id":"q-agent-platform-build-or-extend","title":"企业为什么要基于已有 Agent 执行底座扩展自己的平台？哪些能力应该复用，哪些应该自建？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"按可复用能力和自己必须控制的业务边界做成本对照。","tags":[],"related":["agent-framework-evaluation","spec-driven-agent-work"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q054–Q057；K107、K108、K116–K118、K262；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03"}

## 参考回答

我会先区分 Agent 执行底座与企业业务平台。前者负责模型调用、工具循环、上下文构造等通用能力，后者负责业务接入、租户或调用方授权、任务持久化、调度、运行时策略、审计和交付协议。

如果只是为开发者提供个人编码自动化，现有 Coding Agent 的 CLI、SDK、Skills 或扩展通常已经足够。若需求变成多个业务系统调用、异步执行、统一凭据、权限隔离、失败恢复以及结果可审计，仅靠交互式 CLI 就很难满足，需要平台化能力。自建并不意味着从零写 Agent Loop，可以复用成熟底座，通过稳定适配接口接入自己的 Router 与治理层。

我们的取舍就是复用 Pi 的执行能力，自建面向业务的 Task/Operation、任务调度、工具授权与运行配置管理。代价是维护适配层、跟踪上游版本变化和承担可靠性测试，因此应避免直接侵入式修改上游核心，先用扩展点或清晰接口解决需求。

## 深入理解

| 可优先复用 | 可按需求自建 |
|---|---|
| LLM 消息/工具协议、基础 Loop | 业务 API、异步任务状态机 |
| 基础会话与上下文构建 | 持久化策略、租约、取消与恢复 |
| Skills 与扩展机制 | 业务权限、凭据注入、审计与配额 |

判断是否值得平台化：是否有多个调用方、重复需求、统一治理要求、明确可靠性 SLA；比较长期维护成本而不是首版开发速度。不要因“自主可控”而重复造轮子，也不要把已有工具的局部能力误认为端到端平台保证。

## 项目实践与事实边界

资料记录：项目采用 Pi Coding Agent、发布 Chat 与 Router，Router V1 面向通用 AaaS，支持 API Key 级策略及已注册 MCP 接入；具体多租户隔离强度未确认，不宜称全面多租户平台。

## 可能追问

**Q1：什么时候必须 fork 上游？**

扩展 API 无法表达关键机制，且收益足以覆盖长期合并成本时；先尝试适配器、插件或向上游贡献接口。

**Q2：怎么验证自建平台的收益？**

比较业务接入成本、任务恢复率、权限违规拦截、可观测覆盖和维护成本；使用相同模型和任务对比。

## 参考来源

- [Pi 官方仓库（原 badlogic/pi-mono 跳转至 earendil-works/pi）](https://github.com/earendil-works/pi)
- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。
