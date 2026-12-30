{"id":"q-token-cost-evaluation","title":"怎么评估整条链路的 Token 消耗并持续优化？","type":"question","category":"评测与可观测性","date":"2026-12-23","updatedAt":"2026-12-23T09:53:44.000Z","summary":"从用量统计、消耗归因、针对性优化与优化评测四方面说明 Token 治理：在 Task/Operation/单次模型调用层记录输入、输出与缓存命中，结合执行轨迹定位高消耗环节，通过工具结果裁剪、上下文压缩、跨会话状态传递、减少无效工具调用及 Refold/Handoff 降耗，部分长工具轨迹累计 Token 较初始基线降低约 65%～68%，同时兼顾任务完成率、报告可用率与执行耗时。","tags":["Agent Harness","Token 消耗","用量统计","消耗归因","Prompt Cache","Refold","Handoff"],"related":["record-company-a-1","q-agent-project-evaluation","q-ctx-eval","q-agent-completion-vs-usability","q-context-memory-layering","q-history-recall-refold-handoff","q-agent-fault-triage","q-prompt-compression-cache","q-agent-tool-calling-optimization"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答","factStatus":"三层用量统计、消耗归因与优化方法来自用户口述；部分长工具调用轨迹累计 Token 降低约 65%～68% 与既有专项口径 65.6%～67.7% 一致，属于特定长轨迹场景，不能外推至所有任务；通用对照实验方法见 q-ctx-eval"}

## 考察意图

这是一道工程实践与评测结合的开放题。面试官关注能否对 Agent 全链路的 Token 消耗建立可度量、可归因、可优化的闭环，而不是只做单点压缩。回答宜按「用量统计 → 消耗归因 → 针对性优化 → 优化效果评测」组织，并强调不能单纯追求 Token 降低而损害任务完成质量。

## 参考回答

我主要从用量统计、消耗归因和优化评测三个方面开展。

- **用量统计：** 在 Task、Operation 和单次模型调用层面记录 Token 消耗，区分输入、输出以及缓存命中情况。
- **消耗归因：** 结合执行轨迹，分析 Token 消耗主要来自系统提示词、历史消息、工具定义还是工具返回结果，定位高消耗环节。
- **针对性优化：** 通过工具结果裁剪、上下文压缩、跨会话状态传递、减少无效工具调用等方式降低消耗，同时关注 Prompt Cache 的利用率。

在我们的 Harness 平台中，工具查询结果及其在后续多轮推理中的重复输入，是主要的 Token 消耗来源。因此我们重点实现了两种上下文管理机制：

- **Refold：** 对历史上下文进行渐进式折叠，保留关键信息，同时支持原文回读。
- **Handoff：** 在跨 Session 执行时传递关键结论、证据引用和任务状态，减少历史工具调用轨迹的重复传递。

优化后，部分长工具调用轨迹的累计 Token 消耗较初始基线降低了约 65%～68%。

评估优化效果时，我还会同时关注任务完成率、报告可用率和执行耗时，避免单纯追求 Token 降低而损害 Agent 的任务完成质量。
