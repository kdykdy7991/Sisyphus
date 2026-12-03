{"id":"q-agent-sdd-deliverable","title":"如何通过 Spec-Driven Development（SDD）与验收机制，提高 Coding Agent 长任务的交付可靠性？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用明确变更范围、阶段状态和可执行验收控制返工。","tags":[],"related":["spec-driven-agent-work"],"stage":"工程实践","status":"initial","source":"本地技术与面试问答原稿 Q077、Q078、Q104、Q124；K137–K145、K202；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03"}

## 参考回答

我会把任务从“让 Agent 实现一个功能”转成一个有明确输入、输出、约束和验收标准的工程任务。首先澄清需求与非目标，明确 API、数据约束、异常行为、兼容性和安全要求，并将可验证的行为写成验收条件。然后基于现有代码制定最小变更方案，拆分能够独立验证的步骤。

执行阶段让 Agent 每完成一个阶段就运行针对性测试、记录差异与未完成项；对高风险改动设置人工评审点。最后通过自动化测试、实际运行、必要的集成测试和代码审查验证验收条件，而不是以模型说“已完成”为准。

对于长任务，规格和决策记录还应作为跨上下文恢复的事实源，避免压缩后遗失关键约束。需求变动要显式更新规格并重新评估受影响的测试。SDD 的价值是降低需求歧义和验收不确定性，并不能保证模型自动写出正确代码。

## 深入理解

示例验收：“重复 POST 请求使用同一幂等键时返回同一业务对象；取消提交后，旧 Worker 的迟到成功结果不得覆盖终态。”比“保证系统稳定可靠”更可执行。

建议用规格→计划→实现→验证→交付证据串联；每条验收条件对应测试或检查结果。TDD 是测试先行的开发方式，与 SDD 可以配合，但不等同。验收测试不要让 Agent 为通过测试而擅自修改期望行为；应保留独立验证和人工判断。

## 项目实践与事实边界

纯专题题。可举 Router 接口与取消语义的规格作为例子，但未确认项目采用某个名为 SDD 的正式流程或工具。

## 可能追问

**Q1：长任务中上下文压缩后如何恢复？**

从版本化规格、决策记录、当前提交、测试结果和待办重建上下文，必要时回读原文。

**Q2：如何避免 Agent 一直修到测试通过却偏离需求？**

固定验收标准、做独立测试、检查代码差异与异常路径，并禁止未经批准降低测试要求。

## 参考来源

- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)
- [Anthropic — Steering Claude Code](https://claude.com/resources/articles/steering-claude-code-skills-hooks-rules-subagents-and-more)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。
