{"id":"q-interview-033","title":"如何设计跨代码仓库的自动修复、集成测试与验收流程？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第二批面经整理：如何设计跨代码仓库的自动修复、集成测试与验收流程？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","followups":["q-interview-033-2","q-interview-036-2","q-interview-372-4"],"updatedAt":"2026-12-03T06:26:05.000Z","source":"用户提供的第二批面经审核稿"}

## 参考回答
我会把跨仓库修复作为一个整体变更任务，而不是让多个 Agent 分别修完各自仓库就宣布成功。先复现问题、定位涉及的服务与接口，记录各仓库基线 commit 和依赖关系，明确需要修改的范围及验收条件。为每个仓库建立隔离工作区，在可控权限内完成变更；如果存在接口依赖，先确定兼容契约，再进行各模块实现。

验证包括单元测试、契约测试、集成测试和端到端测试。测试环境必须部署同一变更集中的确定版本，而不是混用各仓库最新代码。所有仓库的提交 SHA、构建产物、测试结果和 PR 关系都应记录。通过验证后进行人工审阅与协调合并或发布，必要时采用向后兼容的变更顺序；失败时保留诊断证据并回到对应阶段。修复耗时应实际测量并分解，不凭经验报固定数字。

## 深入理解：一个 API 变更例子
工单称前端未展示告警原因。涉及 `console` 前端、`ticket-api` 后端及 `contracts` 接口定义。先通过复现确认后端缺少字段或前端解析失败，然后确定兼容契约，例如新增可选的 `reason` 字段，旧客户端不受影响。分别修改允许仓库与路径，执行单元测试并构建，使用变更集固定的产物启动临时环境。端到端测试应真实提交一张测试工单、等待报告出现并验证显示内容。

```yaml
change_id: fix-123
repos:
  contracts: {base: a111, candidate: a112}
  ticket-api: {base: b111, candidate: b112}
  console: {base: c111, candidate: c112}
acceptance:
  - legacy client can read the existing response
  - new client displays the reason
  - error state is visible when report is unavailable
```

这是编排器维护的变更集示意，不是 Git 原生的跨仓库事务。构建产物应进一步记录镜像 digest 或制品哈希，环境配置、种子数据和测试版本也应固定。

![跨仓库修复流程](/media/batch02-multi-repo.svg)

| 测试层次 | 在该场景中验证什么 |
|---|---|
| 单元测试 | 前端渲染、后端序列化等局部行为 |
| 契约测试 | 生产者和消费者对 API schema、语义的约定 |
| 集成测试 | 后端、数据库、消息链路之间真实协作 |
| E2E | 从工单提交到最终页面的业务流程 |

契约测试不能代替完整 E2E；E2E 也不应承担所有边界值检查。CI 判断必须绑定候选 commit/制品，不能拿旧版本的绿色测试作为新版本的验收。

## 合并、失败和耗时
跨仓库 PR 一般没有天然的原子合并。推荐兼容变更先发布服务端，再发布消费者，最后在确认所有调用方迁移后清理旧接口；数据库迁移考虑 expand-contract（先扩展兼容结构、完成迁移后再收缩旧结构）。不兼容变更需要明确协调窗口、回滚和流量切换策略。回滚代码也不能保证撤销已发生的数据迁移或外部副作用。

耗时统计拆成定位、生成修改、构建、测试、重试和等待资源，报告 P50/P95 以及成功率；多仓库并行时按实际关键路径计算端到端耗时，不简单相加。可用不同复杂度真实任务测量，人工评审等待可单列。没有这类项目实测时，应直接说明这是设计方案而不是已上线能力。

## 可能追问
**Q：测试失败时 Agent 应如何继续？** 将结构化错误、失败步骤和相关日志反馈给 Agent，限次修复；若是环境问题先由编排器恢复环境，不允许模型擅自删除失败测试。

**Q：多个 Agent 怎么避免接口不一致？** 以共享版本化契约为事实源，先确定接口，再分配任务；依赖改动必须重新触发联合验证。

**Q：为什么不用一个 Agent 串行改所有仓库？** 小任务串行更简单；独立任务才值得并行。并行会增加协调和合并成本，安全性依赖执行范围和验证门禁。

## 参考来源
- [Git worktree](https://git-scm.com/docs/git-worktree)
- [GitHub Reusing workflow configurations](https://docs.github.com/en/actions/concepts/workflows-and-actions/reusing-workflow-configurations)
- [Anthropic — Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)

## 补充追问

**追问：修改、编译、测试的顺序由谁决定？何时算完成？** 先复现并固定验收条件，再修改候选版本，按依赖图构建，运行单元、契约、集成和 E2E 测试。失败返回日志，限次修复；全部必要验收通过且候选版本一致才能标记成功。模型输出 final answer 或轮次耗尽只代表 Loop 停止，不等于业务验收成功。跨仓库有不同构建依赖，不能机械串行。验证 Agent 的角色见本批 [q-interview-072](#/doc/q-interview-072)。

## 补充追问

局部修复后运行有针对性的单测、类型检查或构建，快速阻止错误扩散；最终提交前再执行跨模块集成测试、端到端验收和完整变更审查。验证计划由 Harness 根据改动范围、依赖图和验收规格制定最低硬约束，Agent 可以补充测试。验证子 Agent 可审查覆盖缺口、分析失败和提出补测，不能代替真实编译/测试结果。若执行成本很高，使用增量测试加最终全量门禁，不能让每一步都重复跑完整 CI。最终必须满足明确验收条件，不靠 LLM 宣称完成。
