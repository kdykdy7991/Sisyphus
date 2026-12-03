{"id":"q-agent-skill-boundaries","title":"什么样的能力适合封装为 Agent Skill？如何区分 Skill、Prompt、Tool 和确定性工作流？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"将可复用工作方法写成按需加载、可验收的规则。","tags":[],"related":["spec-driven-agent-work"],"stage":"工程实践","source":"本地面试问答与技术知识原稿 Q101、Q102；K140、K143、K145、K255；用户提供的第一批面经审核稿","status":"initial","factStatus":"通用原理","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答

Skill 适合封装具有重复使用价值、依赖领域知识或操作经验、但仍需要模型根据上下文调整的任务方法。例如告警研判时的证据收集原则、常见排查路径、输出报告格式和异常处理经验。

Prompt 通常是具体任务指令；Skill 是可发现、可复用的领域方法包，可包含说明、参考材料及辅助脚本；Tool 是执行外部能力的结构化接口；确定性工作流是由代码控制固定步骤和约束。对于严格固定的计算或权限校验，应直接由程序实现，而不是写进 Skill 让模型遵守。

我会把 Skill 的描述和适用条件写清楚，采用渐进式加载，需要时才引入详细文档，降低上下文成本。Skill 也应该版本化、回归评测，并且不得因为 Skill 要求某项动作就自动增加工具权限。

## 深入理解

| 形式 | 适合内容 |
|---|---|
| Prompt | 一次性任务目标、指令 |
| Skill | 可复用操作经验、模板、脚本和参考资料 |
| Tool | 结构化查询或操作能力 |
| Workflow | 必须按规则执行的确定性控制流 |

Agent Skills 规范描述了渐进披露：先发现元数据，需要时加载 Skill 正文，额外资源按需访问。不要把所有知识都装进一个巨大的 SKILL.md；不要将工具凭据放进 Skill 文本。

## 项目实践与事实边界

资料记录：平台管理 Skills，Run 冻结相关配置。可以用告警排查方法、证据规范和报告模板举例；具体有哪些已经发布的 Skill、加载策略与版本管理细节仍以代码和实际配置为准。

## 可能追问

**Q1：Skill 能代替 MCP 吗？**

不能。Skill 提供方法与知识；MCP 提供访问外部能力的协议。Skill 可以指导模型选择已授权的 MCP 工具。

**Q2：Skill 如何测试？**

同任务集对比有无 Skill，考察成功率、证据准确性、工具开销和回归风险；固定模型和权限。

## 参考来源

- [Agent Skills 开放规范](https://github.com/agentskills/agentskills)
- [Anthropic — Steering Claude Code](https://claude.com/resources/articles/steering-claude-code-skills-hooks-rules-subagents-and-more)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。

## 补充追问

**追问：Skill、Workflow、Agent 如何组合？** Skill 提供可复用操作经验；Workflow 用程序控制步骤；Agent 根据反馈动态选择动作。告警系统可用固定 Workflow 做受理和校验，用 Skill 提供排查知识，让 Agent 决定调查路径。三者不是互斥替代关系。

## 补充追问

Skill 与 MCP 不存在普遍的优劣关系：Skill 提供可复用任务方法、步骤、规则、示例和资源，MCP 提供标准化能力接入，Function Calling 是模型表达动作的机制，实际执行由 Harness/工具服务承担。OpenAPI 测试生成例子：Host 提供已允许的 Skill 元数据；模型或程序选择 API 测试 Skill，加载正文与按需引用；读取 OpenAPI，生成正常、边界、非法参数及权限测试，调用测试工具执行并产出报告。Skill 指令不能自动扩大工具权限；执行验收以实际测试结果为准，而不是 Skill 文字。不要把 A2A Agent Card 中的 skills 描述和 SKILL.md 实现强行等同。
