{"id":"q-claude-code-runtime-user-boundaries","title":"Claude Code 如何管理上下文、子代理与权限？这些机制在 Agent 系统中各解决什么问题？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"上下文、子代理与权限分别作用在模型输入、执行单元和工具执行三层，只有最后一层是运行时强制。","tags":["Claude Code","上下文管理","子代理","权限边界"],"related":["ctx-memory","agent-sandbox-review","agent-framework-evaluation","q-agent-sandbox-permission-layers","q-agent-skill-boundaries","q-agent-sliding-window-summary-compaction"],"stage":"实现机制","status":"verified","source":"本地技术与面试问答原稿 Q189–Q193；K271–K281；用户提供的第一批面经审核稿","factStatus":"官方文档公开行为；内部实现未公开；示例为教学或验证方案","updatedAt":"2026-12-05T15:26:00.000Z"}

## 考察知识点

- 上下文预算：什么会进入窗口，压缩保留什么、丢失什么，以及为什么压缩不等于保存证据。
- 子代理的隔离边界：独立窗口里有什么、没有什么，结果如何回传，轨迹存在哪里。
- 执行强制：权限规则求值顺序、权限模式、Hooks 和沙箱各自拦什么，谁优先。
- 指令层与执行层的区别：为什么 CLAUDE.md、Skill、Prompt 不能当安全边界。
- 事实边界：哪些是官方文档写明的行为，哪些属于未公开的内部实现。

## 参考回答

这三件事作用在不同层：上下文决定模型这一轮能看到什么，子代理决定哪些工作搬到独立窗口做，权限决定工具调用能不能真正执行。前两件影响效果和成本，只有权限是运行时强制。

上下文：窗口里是对话历史、读过的文件、命令输出、CLAUDE.md、自动记忆、Skill 和系统指令。接近自动压缩窗口时会压成摘要，保留请求和关键代码片段，早期细节指令会丢，所以持久规则要写进 CLAUDE.md，用 `/context` 看占用、`/compact` 带焦点压缩。压缩只折叠历史，不保存证据。

子代理：有独立窗口、自己的系统提示、可收窄的工具集，并继承主会话的权限规则。默认从零开始，只拿到一段委派说明，跑完只回摘要，工具轨迹留在自己的 transcript 里。它省的是主窗口 token，代价是交接损耗和额外请求，所以要证据就得让它给文件路径和可回读结论。

权限：由 Claude Code 强制执行，不由模型执行。规则按 deny → ask → allow 求值，先匹配者生效；权限模式决定“不问你能做什么”；Hooks 做确定性拦截，退出码 2 在规则求值前就拦掉，但 hook 返回 allow 不能绕过 deny 和 ask。Bash 规则只匹配命令文本，文件系统和网络要靠沙箱。CLAUDE.md 是模型指令，不是安全边界。

## 深入理解

### 一次工具调用怎么走完

模型输出一次工具调用后，剩下的步骤都由 Claude Code 完成，模型没有否决权。

1. **PreToolUse Hook 先跑**：脚本从 stdin 拿到含 `tool_input` 的 JSON，退出码 2 表示拦截，stderr 内容回给模型。这一步在权限规则求值之前，所以能拦住被 allow 规则放行的调用。
2. **权限规则求值**：按 deny → ask → allow 顺序，先匹配者生效，规则写得多具体都不改变顺序；任一层的 deny 都不能被其他层的 allow 覆盖。deny 写裸工具名（如 `Bash`）会把工具从模型上下文里移除，写成 `Bash(rm *)` 则工具仍在，只拦匹配的调用。
3. **执行**：Bash、PowerShell 这类命令受沙箱的文件系统与网络限制；MCP 工具走服务端自己的授权。
4. **结果回灌**：执行输出或拒绝原因写回上下文窗口，进入下一轮循环。

![一次工具调用的执行链：模型只做决策，执行由 Harness 强制](/media/claude-code-tool-call-boundaries.svg)

所以“模型决定调用”和“调用被允许执行”是两件事：前者受 CLAUDE.md、Skill 和提示注入影响，后者只受 Hook、权限规则和沙箱约束。权限模式只是改变这条链上“询问用户”的频率：Manual 多数操作都问，acceptEdits 放开文件编辑，plan 只读探索，auto 交给后台分类器，dontAsk 对会触发提示的调用直接拒绝，bypassPermissions 全部跳过，只适合容器或虚拟机。

### 上下文怎么被填满，又怎么被压回去

Claude Code 的循环是收集上下文、采取行动、验证结果，每一步工具结果都回灌窗口，用户可以随时打断或补充上下文。

![Claude Code 的 agentic loop：Gather context、Take action、Verify results 循环，直到任务完成](/media/claude-code-agentic-loop-official.svg)
*图：Claude Code 官方文档 How Claude Code works 的 agentic loop 示意图。*

窗口内容分三批进入：启动即加载（系统提示与输出风格、CLAUDE.md、自动记忆、MCP 工具名、Skill 描述）；工作中累积（每次读文件、随文件加载的路径规则、PostToolUse hook 输出、命令输出）；按需加载（Skill 正文、MCP 工具定义）。

接近自动压缩窗口时，Claude Code 把对话历史换成结构化摘要。压缩后仍然生效的是从磁盘重新注入的部分：系统提示与输出风格、项目根 CLAUDE.md 与不带 `paths:` 的规则、自动记忆、Skill 描述、plan 文件；并重读最多 5 个最近修改的已读或已改文件，超过 5,000 token 的只回路径引用；已调用的 Skill 正文重新注入，单个上限 5,000、总上限 25,000 token，超出先丢最旧的。被摘要掉的是带 `paths:` 的规则、子目录 CLAUDE.md（下次读到触发文件时再加载）、早期 hook 注入的上下文和对话细节。

![上下文窗口怎么被填满，又怎么被压回去](/media/claude-code-context-compaction.svg)
*图：依据官方文档 Explore the context window 的阶段与示例 token 自绘；示例数字随配置和文件长度变化。*

因此压缩是历史的有损折叠，不是证据保存：跨压缩要生效的规则写进项目根 CLAUDE.md，关键规格和原始文件留在磁盘上。主动手段有 `/compact` 带焦点、`/rewind` 选消息摘要、`/autocompact` 调阈值、`/clear` 换任务，用 `/context` 看真实占用。如果单个文件或工具输出大到压缩后立刻又满，Claude Code 会在几次尝试后停止自动压缩并报错，而不是无限循环。

### 子代理把过程搬到哪里

委派时主会话写一段委派说明，子代理在独立窗口里从零开始。初始上下文只有自己的系统提示与环境信息、这段委派说明、CLAUDE.md 层级、git 状态快照和 `skills` 预加载内容；看不到对话历史、已读文件、已调用的 Skill、输出风格和主会话自动记忆。内置 Explore、Plan 连 CLAUDE.md 和 git 快照都不加载，为的是快和便宜。窗口大小按它自己的模型计算，所以换小模型既降本也缩小窗口。

跑完只把结果摘要回主会话，工具轨迹留在 `~/.claude/projects/{项目}/{会话}/subagents/agent-{id}.jsonl`，主会话压缩不影响这些文件，默认 30 天清理；需要细节时用 SendMessage 加 agent ID 恢复，完整历史还在。fork 是例外：继承完整对话、相同的系统提示、工具和模型，并复用父会话的 prompt cache，首个请求更便宜，但只有最终结果回来，且不能再 fork。

工程约束：默认至少 20 个并发、最多三层嵌套，子代理描述合计超过 15,000 token 会启动告警；子代理自己也会自动压缩，可用 `autoCompactWindow` 提前压；`isolation: worktree` 给它独立的仓库副本，子代理内的 `cd` 不跨调用保留，也不影响主会话目录。

### 容易答错的边界

| 常见说法 | 实际边界 |
|---|---|
| CLAUDE.md 写了“不许删”就删不掉 | 指令层只影响模型意图，执行由权限规则、Hook 和沙箱决定 |
| 有了 Bash deny 规则就安全 | 规则按命令文本匹配，拦不住 `/bin/rm`、`bash -c 'rm …'`、`git -C . push`；文件系统和网络靠沙箱 |
| Hook 返回 allow 就能放行 | deny、ask 规则照样生效；退出码 2 的拦截优先于 allow 规则 |
| 子代理等于隔离 | 它继承主会话权限规则，`tools` 只收窄工具；执行隔离靠 worktree 或沙箱，来自代理的消息也不算用户批准 |
| 压缩后规则都还在 | 只有从磁盘重新注入的部分还在，路径规则和对话细节会被摘要掉 |
| 项目配置一定生效 | `permissions.allow` 与 `additionalDirectories` 需要工作区信任；`claude -p` 和 SDK 不弹信任对话框，但仓库里的 hooks、`env`、`apiKeyHelper` 仍会执行 |

另外，Checkpoints 只快照 Claude 编辑过的文件，Esc 两次可回退，与 git 无关；数据库、API、部署这类远端动作无法回滚，只能靠权限模式和规则控制。

## 项目实践与事实边界

纯专题，不涉及我们的实现。可对应的概念是：ReFold 压缩与 Handoff 交接对应“压缩和交接有损，证据必须可回读”；bwrap 沙箱、MCP 工具授权和 Run allowed_tools 对应“执行层强制”。不能据此宣称实现了 Claude Code 的子代理、压缩算法或权限分类器。压缩提示、摘要格式和 auto 模式分类器属于未公开的内部实现；auto 模式、fork 模式的默认行为和若干设置键有最低版本要求，回答时说明依据的是核查当时的官方文档。

## 可能追问

**Q1：子代理为什么能够减轻主上下文压力？**

执行过程留在独立窗口，主会话只接收结果摘要，工具轨迹存在子代理自己的 transcript 里，主会话压缩也不影响。代价是细节只在子代理侧，所以要显式要求文件路径、行号和可验证结论，必要时用 SendMessage 恢复该子代理读原始历史。

**Q2：CLAUDE.md 能作为安全边界吗？**

不能。权限规则由 Claude Code 强制执行，prompt 和 CLAUDE.md 只影响模型想做什么，不改变规则。要配合权限规则、Hooks、沙箱和服务端授权。

**Q3：子代理等于安全隔离吗？**

不等于。它继承主会话的权限规则，`tools` 字段只是收窄可用工具；需要执行环境隔离时用 `isolation: worktree` 或沙箱，来自代理的消息也不能当作用户批准。

**Q4：压缩和子代理都能省上下文，怎么选？**

压缩折叠已经发生的历史，有损且不能选择保留哪一段；子代理把还没发生的高输出工作搬到另一个窗口，可以并行、换模型、收窄工具。需要长期生效的规则写进 CLAUDE.md，需要过程隔离用子代理，需要硬边界用权限和沙箱。

## 参考来源

- [Claude Code — How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [Claude Code — Explore the context window](https://code.claude.com/docs/en/context-window)
- [Claude Code — Create custom subagents](https://code.claude.com/docs/en/sub-agents)
- [Claude Code — Configure permissions](https://code.claude.com/docs/en/permissions)
- [Anthropic — Steering Claude Code](https://claude.com/resources/articles/steering-claude-code-skills-hooks-subagents-and-more)

图示来源：`claude-code-agentic-loop-official.svg` 取自官方文档 How Claude Code works 的 agentic loop 示意图；`claude-code-tool-call-boundaries.svg` 与 `claude-code-context-compaction.svg` 为自绘，后者阶段与示例 token 依据官方文档 Explore the context window。

> 公开资料核查日期：2026-12-05，核查对象为上述官方文档页面。项目事实依据既有项目记录，未重新核验仓库代码。
