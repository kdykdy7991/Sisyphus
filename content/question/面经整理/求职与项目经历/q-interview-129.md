{"id":"q-interview-129","title":"你如何使用 AI 编程工具，并保证最终交付质量？","type":"question","category":"求职与项目经历","date":"2026-12-01","summary":"第十二批面经整理：你如何使用 AI 编程工具，并保证最终交付质量？","tags":["求职与项目经历"],"related":[],"stage":"工程实践","status":"initial","updatedAt":"2026-12-03T08:04:14.000Z","source":"用户提供的第十二批面经审核稿","followups":["q-interview-395-4"]}

## 考察意图
判断 AI 编程工具是否真正提升候选人的工程能力，候选人是否能控制变更、定位错误、独立判断并承担交付责任。

## 参考回答
我会把 AI 编程工具当作研发协作者，而不是最终质量负责人。对于明确的局部修改，我可以直接让工具分析代码并实现；复杂任务则先明确需求、模块边界、约束和验收条件，再分阶段实现。

我会让 Coding Agent 先只读调查，确认当前代码路径、现有测试及影响范围；评审计划后再进入实现阶段。执行时限制可改动的文件、工具权限和外部访问，完成后检查 diff、执行测试并对关键行为进行人工验收。涉及数据库状态机、权限控制和并发语义时，不会仅凭模型给出的总结判断正确性。

Codex 是我实际使用过的工具之一。我比较关注这些工具能否利用仓库上下文、理解项目规范、执行测试和持续处理长任务。评价工具时，我会更关心真实任务完成率、修改质量、人工返工和资源成本，而不是单看代码生成速度。

## 具体工作方式（可用于现场说明）
以新增一个异步任务接口为例：
1. 需求：定义 API 输入、状态变化、幂等约束和验收用例。
2. 调查：只读分析现有路由、数据库表、任务执行路径；找出兼容接口和事务边界。
3. 计划：明确改动文件、迁移方案、失败场景以及不应该改的功能。
4. 实施：生成局部 patch，查看 diff，运行单元测试、集成测试及异常用例。
5. 验收：并发提交、取消、Worker 崩溃、异常输入等用例不通过就不接受；测试无法覆盖的行为由人工审查。

这里的工作方式是可用于项目的设计和验收流程，不表示所有项目都已经使用同一套自动化审批机制。与第一批 [q-agent-sdd-deliverable](#/doc/q-agent-sdd-deliverable)、第二批 [q-interview-011-1](#/doc/q-interview-011-1) 相互关联。

## 可能追问
**GitHub Copilot 的 instructions 文件是什么？** 它可以为模型提供项目约定、编码规范等持久指导，例如命名、测试命令、禁止改动范围；但指令不是安全边界，仍需要权限控制、代码审查和测试。

**Chat / Plan / Edit / Agent 应如何选？** 从能力区分：问答与解释、先规划再修改、限定范围编辑、较自主的多步实现。不同 IDE、版本的实际模式和授权能力会变化，以当前官方文档为准。不要声称所有模式在所有 IDE 中都一致。

**哪个工具最好？** 先讲自身实际用过的工具，按任务类型、长任务管理、权限、成本和团队协作需求比较。未使用的 GitHub Copilot 等工具可以讲公开机制，但不要假称做过实测。

## 参考来源
- [GitHub Copilot 自定义能力速查](https://docs.github.com/en/copilot/reference/customization-cheat-sheet)
- [GitHub Copilot Plan mode](https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-plan-mode)
- [GitHub Copilot Agent mode](https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/use-copilot-agents/use-agent-mode)
