{"id":"q-claude-code-runtime-user-boundaries","title":"Claude Code 如何管理上下文、子代理与权限？这些机制在 Agent 系统中各解决什么问题？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"把公开可观察行为与未经核对的内部实现分开。","tags":[],"related":["ctx-memory","agent-sandbox-review","agent-framework-evaluation"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q189–Q193；K271–K281；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03"}

## 参考回答

根据 Claude Code 的公开文档，主会话上下文包含对话历史、读取的文件内容、命令输出、项目指令及按需加载的能力等。长会话通过压缩等机制管理窗口，但压缩后的内容不是原始证据的无损替代，应保存关键规格和原始文件。

子代理的作用是把部分任务委派给具有独立上下文和配置的执行者，例如代码调研或审查；其详细工具轨迹不必全部进入主会话，主会话接收结果或摘要。这有助于控制上下文膨胀，但也可能丢失细节，因此应要求返回证据、文件路径和可验证结论。

权限机制决定工具能否执行以及何时询问用户，不能仅靠项目提示词约束。Hooks 可用于确定性的检查或拦截。需要注意，公开文档描述的是受支持的行为和接口，并不代表我们知道 Claude Code 内部每一步的源码实现。

## 深入理解

| 机制 | 价值 | 代价或边界 |
|---|---|---|
| 按需读取与上下文压缩 | 减少无关内容占用 | 摘要可能丢失细节 |
| Subagent | 独立上下文、委派专项任务 | 交接损耗、额外调用成本 |
| 权限与 Hooks | 执行时控制 | 依赖配置与覆盖范围 |

项目指令是指导模型行为的上下文；权限和执行拦截是更强的运行时约束。子代理也不自动等同于并行执行，权限隔离、调度方式取决于具体配置与版本。

## 项目实践与事实边界

纯专题。与我们的 ReFold/Handoff 和权限管理有概念联系，但不能据此宣称实现了 Claude Code 的子代理或内部压缩算法。

## 可能追问

**Q1：子代理为什么能够减轻主上下文压力？**

执行中间轨迹留在独立上下文，主会话只接收结果；关键证据仍需可回读，不能只传不可靠摘要。

**Q2：CLAUDE.md 能作为安全边界吗？**

不能。它属于模型指令，应配合权限、Hooks、沙箱和服务端授权。

## 参考来源

- [Claude Code — How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [Anthropic — Steering Claude Code](https://claude.com/resources/articles/steering-claude-code-skills-hooks-rules-subagents-and-more)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。
