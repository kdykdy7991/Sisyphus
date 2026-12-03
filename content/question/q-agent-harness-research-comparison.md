{"id":"q-agent-harness-research-comparison","title":"你调研过哪些 Agent Harness？如何从架构和工程边界比较它们，并解释为什么选择 Pi？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用可复现的产品能力与实际任务来比较运行框架和持久化。","tags":[],"related":["agent-framework-evaluation","spec-driven-agent-work"],"stage":"技术对比","status":"initial","source":"本地技术与面试问答原稿 Q110、Q157、Q158、Q161、Q208、Q209；K241–K246、K253–K291、K298；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T06:08:36.000Z"}

## 参考回答

我不会简单比较哪个 Agent 更强，而会先区分产品定位和可作为工程底座的程度。Pi 是可扩展的轻量 Harness，公开仓库提供多模型接口、Agent Core、Coding Agent 及 SDK，适合在现有执行机制上增加自己的业务服务。Hermes 更强调跨会话记忆、技能演化和定时自动化等持续型能力。Claude Code 是成熟的 Coding Agent 产品，公开文档说明了上下文管理、子代理、Skills 和权限控制，但不能把这些用户可见行为直接等同于内部源码实现。DeepSeek Harness 的公开架构基于 Cordis，模型适配器、工具注册、会话日志甚至 Agent Loop 都可通过插件组合和替换。

针对我们的内网告警研判需求，更重要的是能否接入本地模型和 MCP、嵌入自己的业务 API，并由平台控制任务持久化、并发、授权和恢复。我选择复用 Pi 的执行能力，外部建设 Router 与业务治理层，而不是重新开发完整工具调用循环，也不直接把面向交互式编程的 CLI 当企业服务。

如果做进一步选型，会使用同一模型、工具和真实任务集，测试成功率、恢复行为、资源开销、扩展复杂度和权限隔离，而不是用不同默认模型的单次效果判断 Harness 优劣。

## 深入理解

| 对象 | 公开可验证定位 | 工程上重点核查 |
|---|---|---|
| Pi | 可嵌入、扩展的 Agent 工具包 | SDK/API 稳定性、扩展点、权限与部署由谁承担 |
| Hermes | 记忆、技能演化和持续自动化 | 改进机制的发布控制、记忆生命周期 |
| Claude Code | 面向软件工程的成品 Agent | 公开 API/权限/上下文能力与企业接入限制 |
| DeepSeek Harness | Cordis 插件化、可配置组合 | 插件契约、依赖、生命周期、兼容性和隔离 |

插件化并不等于 Agent 每一步都要动态选择插件。插件是宿主组装或扩展能力的机制；运行时选工具或路由子 Agent 是另一层决策。开放源码也不天然意味着安全或易维护。Pi 当前上游仓库的能力和包名可能与项目使用的旧版本不同，须以项目锁定版本为准。

## 项目实践与事实边界

资料记录：我们的平台基于 Pi，增加 Router、MCP 管理、Skills、运行时限制和持久化任务。上述比较为公开资料调研与选型解释，并非四者同条件实测。原题已有 [Super-agent 原型执行说明](https://github.com/deepseek-ai/dsh-superagent-prototype/blob/main/docs/003-execution.md)作为线索；其与 Harness 官方架构的关系及当前版本仍需核实。插件负责装配能力，原型中的任务路由属于另一层决策；不能假定所有部署均启用该路由。

## 可能追问

**Q1：为什么不用 Claude Code 直接做告警 Agent？**

需求核心是内网服务化、业务工具权限和可持久化任务，而不是交互式代码编辑。应比较嵌入能力、离线约束和可控制的治理接口。

**Q2：插件架构有什么代价？**

依赖与生命周期复杂化、接口版本兼容、诊断和安全边界都需要治理；没有稳定契约时，插件只是把耦合从代码移到配置。

**Q3：你做过四者同条件评测吗？**

当前无已确认的对照实验，应明确这是架构调研和自身项目适配经验，不能把结论包装成量化实测。

## 参考来源

- [Pi 官方仓库（原 badlogic/pi-mono 跳转至 earendil-works/pi）](https://github.com/earendil-works/pi)
- [Hermes Agent 官方文档](https://hermes-agent.nousresearch.com/docs)
- [Claude Code — How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [DeepSeek Harness 官方架构](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)
- [DeepSeek Harness — Cordis tutorial](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cordis-tutorial/index.md)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。

## 补充追问

**追问：你最熟悉哪一个 Agent 的内部实现？**

重点回答 Pi，因为它是项目底座。可以从 AgentSession、SessionManager、模型工具循环、扩展事件和压缩边界说明，并进一步解释 Router 为什么每次 Operation 独立创建 Session。其他产品可谈公开文档或公开源码所支持的能力，不把产品行为当作闭源内部实现，也不声称四者同条件性能实测。关联第二批 [q-pi-session-recovery-compaction](#/doc/q-pi-session-recovery-compaction)。

## 补充追问

框架名称本身不单独设题。面试回答应围绕执行协议、上下文、工具扩展、权限、持久化和适配成本比较；项目中以实际采用的 Pi 作为熟悉底座。

## 补充追问

**追问：为何在多 Agent 场景选 LangChain 生态而不是 Semantic Kernel？** 先按现有语言栈、可持久化的任务状态、图/动态委派、工具协议、可观测性、版本与维护成本建立比较矩阵，再实现同一组最小用例，测故障恢复、权限检查、延迟及开发成本。LangChain/LangGraph 生态适用于 Python/JS 的链与图编排；微软生态可结合 .NET/Python、企业集成和既有技术栈选型。不要把 LangChain、LangGraph、Semantic Kernel 当成完全同层的产品。我们的项目复用 Pi 的执行循环与工具会话能力，业务平台层自建，不声称实际使用过其他框架。重复的框架名称题只保留这个考察点；已有框架知识补充继续使用。

## 补充追问

**追问：LangChain 用起来有什么不便？**

如果未实际在项目中使用，坦诚区分调研与生产实践。可从抽象层带来的调用链与调试复杂度、组件版本与迁移成本、状态持久化和自定义执行策略的适配成本讨论；这些是选型时需要验证的维度，不是所有版本或应用都必然出现的问题。框架能降低常规集成成本，但平台特有的生命周期、授权和恢复语义仍需明确。与 Pi 对比时用同一业务 PoC 验证关键接口、扩展点和异常行为，而不是按功能数量排名。
