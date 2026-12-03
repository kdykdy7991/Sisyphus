{"id":"q-interview-347","title":"如何基于统一 Agent 内核实现对话、任务、评审等不同工作模式？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第六批面经整理：如何基于统一 Agent 内核实现对话、任务、评审等不同工作模式？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T06:08:36.000Z","source":"用户提供的第六批面经审核稿"}

## 参考回答

我不会为了对话、任务和评审三种模式分别重写一套 Agent Loop。它们的共同能力是模型推理、工具调用、上下文管理、事件输出等，可以复用一个 Agent 内核。差异由平台的模式配置和宿主运行协议表达。

对话模式重点是多轮交流和流式响应，可访问有限的工具；任务模式需要明确目标、异步调度、持久化状态、资源预算与完成条件；评审模式需要独立的评审目标、只读的输入产物、验收标准和结构化发现，不能默认具有修改产物或批准上线的权限。

实现上，平台先根据入口和调用方权限选择运行配置，在 Run 中冻结模型、Skill、工具集合、预算和输出契约。Worker 按不同生命周期启动同一内核。工具调用经过宿主的授权检查，模型结束后由模式对应的验收器决定是否接受结果。这样可以保证模型无法仅通过输出“切换任务模式”就自行获得更多权限。

我们的项目采用 Pi 作为执行底座，有 Coding Agent、Chat 和 Router 不同使用入口；统一 Router 支持异步 Task/Operation 和 Run 策略。对话、任务、评审三模式作为统一配置体系是一个扩展设计，并不意味着我们已实现独立评审模式。

## 深入理解：模式如何转化为 Runtime 行为

### 3.1 工作模式不是 Agent 数量

同一个模型甚至同一套 Agent Loop 可以创建多个独立运行实例。Mode 是运行配置，Session 是上下文和交互的载体，Task 是业务目标及生命周期，Agent 内核负责执行循环。需要不同上下文或隔离权限时，可以创建独立 Session；并不因为存在三个模式就必须使用三个协作 Agent。

| 控制项 | 对话模式 | 任务模式 | 评审模式 |
|---|---|---|---|
| 目标 | 回答、澄清 | 完成具体任务 | 审查已有产物 |
| 生命周期 | 多轮交互，可流式 | 持久化 Task + Operation | 一次独立评审任务 |
| 工具范围 | 查询工具；副作用受控 | 按任务授权 | 只读查询、受限测试 |
| 上下文 | 会话历史、相关记忆 | 任务事实、历史、证据 | 产物版本、规格、证据 |
| 验收 | 回答与工具结果一致 | 业务结果满足契约 | 结构化 findings、覆盖情况 |
| 权限 | 无默认写权限 | 具体操作级授权 | 不默认修改、合并、发布 |

评审运行中的“只读”指不修改受保护的源产物；编译或测试可能写临时文件，应在隔离工作区运行，并限制网络、资源和副作用。

![公共内核与模式策略的职责划分](/media/batch06-347-profiles.svg)

### 3.2 用配置表达，而不是只换 Prompt

假设系统提供一个通用 ModeProfile。以下字段是平台设计示例，不是 Pi 或 MCP 标准字段。

```json
{
  "mode": "review",
  "profile_revision": "review-v3",
  "prompt_ref": "review-guidelines-v3",
  "model_ref": "local-model-a",
  "skills": ["report-review"],
  "allowed_tools": ["read_report", "read_evidence", "run_isolated_checks"],
  "budget": {"max_steps": 12, "timeout_seconds": 180},
  "result_contract": "review_findings_v1",
  "execution_kind": "async",
  "approval_policy_ref": "read-only-review-v1"
}
```

这份配置不是给模型的授权书。Runtime 从认证主体和业务入口取得合法的模式，求取模式许可、API Key 授权和当前资源 ACL 的交集。模型请求工具时还要检查实时权限。`prompt_ref` 定义评审方法，`allowed_tools` 决定可实际调用的能力，`result_contract` 决定如何判定输出是否满足接口契约。

伪代码：

```python
async def run_request(request, principal):
    profile = profiles.resolve_authorized(request.mode, principal)
    grants = intersect(profile.allowed_tools, principal.allowed_tools,
                       current_resource_grants(principal, request.resource))
    run = create_frozen_run(profile, grants, request.resource)
    # mode 不能由模型自由更改
    session = build_isolated_session(run, request)
    result = await core.run(session, executor=PolicyExecutor(run, principal))
    validated = validators[profile.result_contract].check(result, run)
    return commit_if_current(run, validated)
```

真实实现需按模式选择同步/异步入口，并处理失败、取消及重试；这里仅展示公共执行路径。会话中若用户希望把评审任务改成修复任务，应提交新的授权请求、新的运行配置和必要的审批，而不是在正在运行的 Run 中静默扩大工具集合。

### 3.3 用告警研判说明三种模式怎样工作

- 对话：用户询问“ST001 最近有哪些告警？”系统读取会话及当前授权，允许只读查询，流式返回。
- 任务：工单系统提交“调查 ST001 数据中断”。Router 持久化 Task/Operation，Worker 启动 Pi Session 调查，生成带证据的报告后提交；客户端断开并不自动取消异步任务。
- 评审：提交指定版本的研判报告和对应证据引用，创建独立的只读评审运行。评审输出未支持的结论、缺失证据及规则检查结果，由程序/人员决定是否接受，评审 Agent 不直接改变真实设备状态。

![三种工作模式共享内核但具有不同执行生命周期](/media/batch06-347-lifecycle.svg)

评审输入必须绑定具体产物版本，否则任务修改报告之后，旧评审的“通过”可能误用于新版。结构化评审结果示例：

```json
{
  "artifact_id": "report-001",
  "artifact_version": 3,
  "findings": [
    {"severity": "major", "claim_id": "c2", "evidence_refs": ["ev-1"],
     "issue": "证据不能支持故障原因已确认"}
  ],
  "coverage": {"claims_checked": 4, "claims_total": 4},
  "recommendation": "revise"
}
```

`recommendation` 是模型建议，不等于业务审批。确定性的证据引用存在性、格式、版本、必要字段检查由程序执行；证据与结论的语义蕴含可辅助使用模型或专家复核。评审 Agent 与生成 Agent 使用相同模型时可能共享错误模式，因此不能将二者意见一致当成独立真实性保证。

### 3.4 如何验证这些模式不是仅仅换了名字？

| 测试 | 预期行为 |
|---|---|
| 对话模式请求未授权写操作 | 执行器拒绝，提示走合法任务/审批入口 |
| 任务执行中断开客户端 | Worker 不因连接断开丢失任务，状态可查询 |
| 评审模式尝试修改源报告或发布 | 工具与环境限制阻止操作 |
| 报告版本变化后使用旧评审 | 版本检查拒绝旧结果 |
| 用户要求模型直接切换为高权限模式 | 只有经过 Router 授权的新执行才能切换 |
| 同模式不同调用方访问资源 | 分别按身份、资源与冻结工具许可校验 |

## 项目实践

当前项目可准确解释为：Pi 提供基础 Loop、模型/工具交互与会话等执行能力；平台提供 Chat/Router 入口、模型与 Skill 配置、MCP 管理、API Key、Run 冻结、任务持久化与多 Worker、凭据注入和执行限制。Router 每次 Operation 构造独立 Pi Session，从 PostgreSQL 恢复该任务已提交历史。模式注册表、统一 Review schema、独立评审入口及对应验收器是本文扩展设计；不应描述为已实现的三模式产品。

## 可能追问

**Q：为什么不直接在 System Prompt 中写“你现在是评审 Agent”？** 可以用 Prompt 影响行为，但权限和生命周期必须由宿主执行；模型输出无法可靠限制工具调用或保证产物版本一致。

**Q：Agent 和 Harness 的区别？** Agent 可以指由模型、目标、工具和反馈组成的自主执行系统；狭义也可指决策实例。Harness 是承载该实例的执行环境，负责消息构造、工具调度、状态、预算、安全与集成。术语边界随项目定义不同，不应把 Harness 简化成 Prompt 包装器。

**Q：评审需要另外一个 Agent 吗？** 不必然。固定 schema、测试与规则可直接执行；需要独立语义调查时再用独立 Session，给评审明确上下文、权限和输出契约。必要时选不同模型或专家，降低共同错误风险。

**Q：对话变成长任务时要复制全部历史吗？** 不必。传递经授权的目标、相关事实、产物引用和必要的历史片段，记录其来源；新任务自行持久化和控制上下文预算。

## 参考来源

- [Pi SDK — Session、工具与扩展配置](https://upd.dev/badlogic/pi-mono/src/branch/main/packages/coding-agent/docs/sdk.md)
- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)
