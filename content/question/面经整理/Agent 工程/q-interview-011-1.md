{"id":"q-interview-011-1","title":"如何限制 Coding Agent 的代码修改范围并保障多人协作？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第二批面经整理：如何限制 Coding Agent 的代码修改范围并保障多人协作？","tags":["Agent"],"related":[],"stage":"异常与边界","status":"initial","updatedAt":"2026-12-03","source":"用户提供的第二批面经审核稿"}

## 参考回答
我会把代码范围控制分成任务规格、执行环境、提交门禁三个层次。规格明确允许改动的模块、非目标及接口契约；执行层让 Agent 在独立工作区运行，并通过沙箱、只读挂载和工具授权约束可写范围，不能仅靠提示词。最后由 Git diff、CI、CODEOWNERS 与受保护分支控制合并，涉及其他团队的接口变更必须显式申请并由相应负责人评审。

Git worktree 能隔离工作目录，但不是安全沙箱，也不能防止两个分支改到同一行。真正的安全边界依赖操作系统权限和执行器；真正的协作边界依赖代码所有权、变更审查和集成测试。

## 深入理解：从任务到合并
例如让 Agent 修改告警页面中的筛选逻辑，只允许 `frontend/src/alerts/`，共享接口与后端可读不可写。

```json
{"repo":"console","base_commit":"abc123","writable_paths":["frontend/src/alerts/"],"protected_paths":[".git/",".github/","backend/","shared/"],"network":"deny_by_default","merge":"human_review"}
```

这是平台自定义任务策略示意。调度器创建独立 checkout/worktree，利用 OS 级只读挂载约束其他目录；文件工具执行前校验规范化后的路径，考虑符号链接、路径穿越和删除/重命名；Shell、子进程、网络及 Git 操作也必须继承隔离约束，否则模型可通过 Shell 绕过 edit 工具。工作区如果允许安装依赖，应独立授权依赖缓存与构建目录，不授予宿主凭据或 Git 管理目录写权限。

![代码范围控制的多层门禁](/media/batch02-code-scope.svg)

Agent 完成后，可信宿主程序比较指定 base 与提交内容，检查所有变更路径（包括 rename 的源和目标、未跟踪文件等），执行测试，再创建 PR。CODEOWNERS 结合必需审批与分支保护约束合并；仅有 CODEOWNERS 文件不会阻止本地写文件。若分支基线已变化，应重新集成和验证，而非强推覆盖他人修改。

## AI 在大型项目的能力边界
AI 擅长局部实现、测试补充、代码导航、重复改造和基于明确契约的修复。对于跨团队架构决策、业务定义、数据迁移和高风险发布，模型可以收集信息和提出方案，但不能代替明确责任人和授权。项目越大，越需要可验证规格、模块边界、可重现构建及集成测试。第一批 [q-agent-sdd-deliverable](#/doc/q-agent-sdd-deliverable) 专门讨论规格和验收。

## 可能追问
**Q：白名单之外确实需要改动怎么办？** 输出最小越界变更请求，说明原因、路径和影响，取得授权后扩大范围并重新验证；不擅自写入。

**Q：两个 Agent 都改允许目录怎么办？** 独立分支避免覆盖未提交文件，但仍可能冲突。使用明确任务所有权、基线版本、合并队列和 CI，必要时串行修改共享模块。

**Q：仅在最终检查 diff 是否足够？** 不足。Agent 可能在过程中读取秘密、修改外部系统或执行不可逆动作，必须有执行前控制；diff 是提交阶段的第二道门。

## 参考来源
- [Git worktree](https://git-scm.com/docs/git-worktree)
- [GitHub CODEOWNERS](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
- [GitHub Protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
