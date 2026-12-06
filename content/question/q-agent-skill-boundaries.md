{"id": "q-agent-skill-boundaries", "title": "什么样的能力适合封装为 Agent Skill？如何区分 Skill、Prompt、Tool 和确定性工作流？", "type": "question", "category": "Agent 工程", "date": "2026-12-02", "summary": "将可复用工作方法写成按需加载、可验收的规则；补充自动发现机制、渐进式披露与权限边界。", "tags": ["Agent Skill", "Prompt", "Tool", "工作流", "边界"], "related": ["agent-skill", "q-agent-skill-description-trigger"], "stage": "工程实践", "status": "initial", "source": "本地面试问答与技术知识原稿 Q101、Q102；K140、K143、K145、K255；用户提供的第一批面经审核稿；用户提供的《3 SKILL》章节截图；补充 agentskills.io 规范与 Anthropic 工程博客；核验日期 2026-12-05", "factStatus": "通用原理；机制与字段约束来自官方文档；项目事实依据既有项目记录，未在本批重新核验仓库代码", "updatedAt": "2026-12-05T23:58:00.000Z"}

## 参考回答

Skill 适合封装具有重复使用价值、依赖领域知识或操作经验、但仍需要模型根据上下文调整的任务方法。例如告警研判时的证据收集原则、常见排查路径、输出报告格式和异常处理经验。

Prompt 通常是具体任务指令；Skill 是可发现、可复用的领域方法包，可包含说明、参考材料及辅助脚本；Tool 是执行外部能力的结构化接口；确定性工作流是由代码控制固定步骤和约束。对于严格固定的计算或权限校验，应直接由程序实现，而不是写进 Skill 让模型遵守。

我会把 Skill 的描述和适用条件写清楚，采用渐进式加载，需要时才引入详细文档，降低上下文成本。Skill 也应该版本化、回归评测，并且不得因为 Skill 要求某项动作就自动增加工具权限。

## 深入理解

### 四种形式的适用内容

| 形式 | 适合内容 |
| --- | --- |
| Prompt | 一次性任务目标、指令 |
| Skill | 可复用操作经验、模板、脚本和参考资料 |
| Tool | 结构化查询或操作能力 |
| Workflow | 必须按规则执行的确定性控制流 |

### 自动发现与渐进式披露

Skill 与「一段贴在系统提示里的段落」的本质区别在于它可被发现、可按需加载。三层结构是：

| 层级 | 内容 | 加载时机 |
| --- | --- | --- |
| L1 元数据 | `name` + `description` | 启动时预加载进 system prompt，始终在上下文 |
| L2 指令层 | `SKILL.md` 正文 | Skill 被触发后整篇读入 |
| L3 资源层 | `scripts/` `references/` `assets/` | 按需读取 |

因为只有元数据在触发前可见，**`description` 是唯一触发依据**，「何时使用」必须写在 frontmatter，写在正文里对触发判断无效。触发机制的实现方式是模型发起工具调用读取 `SKILL.md`，宿主执行，而不是宿主主动喂给模型。

官方规范建议主 `SKILL.md` 控制在 500 行以内、引用只保持一层深、超过 100 行的引用文件顶部加目录。Skill 目录可以放进 Git 仓库，团队约定随代码一起版本化。

### 权限边界

`allowed-tools` 在开放规范中标注为实验性，在 Claude Code 侧的语义是「Skill 激活期间可免提示使用的工具」，即**预批准而非限制**，其他工具仍然可以调用。真正做限制的是 `disallowed-tools` 或 Harness 层授权。因此 Skill 指令不能自动扩大工具权限；安装 Skill 也不会建立任何外部连接。

## 项目实践与事实边界

资料记录：平台管理 Skills，Run 冻结相关配置。可以用告警排查方法、证据规范和报告模板举例；具体有哪些已经发布的 Skill、加载策略与版本管理细节仍以代码和实际配置为准。

## 可能追问

**Q1：Skill 能代替 MCP 吗？**

不能。Skill 提供方法与知识；MCP 提供访问外部能力的协议。Skill 可以指导模型选择已授权的 MCP 工具。两个互补的工程做法是：在 MCP Server 文档中附 Skill 链接，让模型知道这个 Server 怎么用、常见坑怎么避；用 Skill 编排多个 MCP Server 的工作流，此时 Skill 只负责顺序与数据传递，不负责数据访问。

**Q2：Skill 如何测试？**

同任务集对比有无 Skill，考察成功率、证据准确性、工具开销和回归风险；固定模型和权限。三个维度分别是触发测试（该触发时触发、不该触发时不触发）、功能测试（输出符合预期、API 正确调用、错误处理、边界覆盖）、性能测试（用户介入次数、API 调用失败次数、Token 消耗是否下降）。官方建议至少建 3 条 eval，每条含 `query`、`files`、`expected_behavior`，并用全新会话测试以避免残留上下文掩盖指令漏洞。

**Q3：Skill、Workflow、Agent 如何组合？**

Skill 提供可复用操作经验；Workflow 用程序控制步骤；Agent 根据反馈动态选择动作。告警系统可用固定 Workflow 做受理和校验，用 Skill 提供排查知识，让 Agent 决定调查路径。三者不是互斥替代关系。

**Q4：什么时候不该用 Skill？**

需要严格保证顺序、重试、必需产物或硬停止的场景，应交给 Hook、脚本、CI 或工作流引擎；只有当模型必须解释具体情况时，判断才留在 Skill 里。另外，模型已经能稳定做对的事也不该写进 Skill——那只会增加 token 成本并稀释关键指令。

## 参考来源

- [Agent Skills 开放规范](https://github.com/agentskills/agentskills)
- [agentskills.io 规范](https://agentskills.io/specification)
- [Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)
- [Anthropic — Steering Claude Code](https://claude.com/resources/articles/steering-claude-code-skills-hooks-rules-subagents-and-more)

> 公开资料核查日期：2026-12-05。项目事实依据既有项目记录，未在本批重新核验仓库代码。本条在原题基础上补充了自动发现机制、渐进式披露与 `allowed-tools` 语义，ID 保持不变。
