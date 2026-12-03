{"id":"q-interview-102","title":"最近关注了哪些 AI 技术？如何学习和验证新技术？","type":"question","category":"求职与项目经历","date":"2026-12-01","summary":"第十二批面经整理：最近关注了哪些 AI 技术？如何学习和验证新技术？","tags":["Agent"],"related":[],"stage":"个人项目","status":"initial","updatedAt":"2026-12-03T08:04:14.000Z","source":"用户提供的第十二批面经审核稿"}

## 考察意图
判断候选人是否能理解前沿工作背后的技术问题，并将阅读转化为可验证的工程判断，而不是只会复述榜单或模型发布消息。

## 参考回答
我比较关注长程 Agent 的 Harness 设计、上下文管理和执行可靠性。这类问题与我的项目很接近：模型可以完成一轮推理，但跨多轮工具调用或跨会话的任务仍需要持久化状态、证据保留和可验收的完成条件。

例如 Anthropic 的 Effective harnesses for long-running agents 讨论跨上下文窗口的持续工作，通过初始化阶段和分阶段执行留下可供下一轮使用的工件。2026 年的 Scaling Managed Agents 则讨论 Session、Harness 与 Sandbox 之间的接口解耦。值得借鉴的是职责分离和恢复边界，而不一定要照搬具体的 Coding Agent 流程。

我的学习方法是先定位真实问题，再读论文、官方文档和关键代码，提取可落地的设计；接下来做最小原型和对照实验，最后判断是否值得引入。例如评估上下文压缩时，同时看任务完成率、证据回读能力、累计 Token 和延迟，而不是只看压缩比例。

## 如何真正准备这类题
| 层次 | 应回答的内容 |
|---|---|
| 问题 | 论文/报告试图解决什么失败模式？ |
| 方法 | 其核心机制是什么？依赖什么环境与模型？ |
| 证据 | 作者如何评估，有什么边界？ |
| 迁移 | 与我的项目哪些问题类似、哪些不同？ |
| 验证 | 如果引入，需要做什么对照与验收？ |

推荐候选材料（是备选阅读资料，不应在读完前称自己已经研读）：
- [Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)，2025-11-26。跨上下文窗口的长期工作与交接工件。
- [Harness design for long-running application development](https://www.anthropic.com/research/harness-design-long-running-apps)，2026-03-24。长程应用研发中的 Harness 设计、评价与复杂度取舍。
- [Scaling Managed Agents with stable interfaces](https://www.anthropic.com/research/managed-agents)，2026-04-08。Session、执行循环与 Sandbox 的接口分离。

这些材料并不声称是最新三篇；面试前选择真正读过、能复述并与当前项目关联的 1～2 篇。日常技术跟踪可从官方发布、Hugging Face Daily Papers、GitHub 项目和论文原文筛选，避免仅凭社媒摘要下结论。

## 可能追问
**你是否真正复现了该方案？** 区分阅读、最小验证、引入项目三个层次。若只了解思想，就直说，展示你准备怎样设计实验。

**能讲一个负结果吗？** 参考 [q-ctx-eval](#/doc/q-ctx-eval)：例如压缩减少单轮上下文不一定减少整个任务 Token，需要统计额外摘要、回读及推理成本。具体实验结论以自己记录为准。
