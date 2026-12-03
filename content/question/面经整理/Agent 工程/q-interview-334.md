{"id":"q-interview-334","title":"Agent 所需的业务数据，应该在执行前预加载，还是由模型按需调用工具获取？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第六批面经整理：Agent 所需的业务数据，应该在执行前预加载，还是由模型按需调用工具获取？","tags":["Agent","智能日历"],"related":[],"stage":"个人项目","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第六批面经审核稿"}

## 参考回答

我会采用混合策略。对于每次任务都需要、体积小、可在受理阶段确定的信息，例如工单 ID、告警时间、设备标识和基础告警内容，应该由程序验证后预先提供给 Agent，避免让模型浪费一次推理去获取已知信息。对于是否需要取决于调查过程、数据量大、成本高或时效性强的信息，例如特定时间段的日志、历史故障和实时通信状态，则提供受控查询工具，由 Agent 根据已有证据按需获取。

这里不是简单地把所有基础数据都放进 Prompt。预加载部分也要做字段投影、权限检查、时间标记和长度限制。工具查询则要通过 Runtime 检查权限、参数与预算，并支持有界返回、分页和证据引用。对于业务必须满足的前置条件，程序应该强制查询或检查，不能依赖模型主动调用工具。

例如终端通信告警，初始上下文提供工单和异常时间窗口；如果基础状态表明某个节点存在异常，Agent 再查询链路日志；如果发现同一时间存在多站异常，则进一步查看公共依赖。路径清楚的常规查询可以直接由程序并行准备，不必让模型逐个发起。最后用相同工单集合对比任务质量、工具调用次数、总 Token、P95 延迟和数据新鲜度，决定哪些数据值得提前准备。

## 深入理解：设计如何落到执行路径

### 3.1 先区分三种机制

| 机制 | 谁决定数据 | 何时获取 | 适用条件 |
|---|---|---|---|
| 预加载（eager loading） | 开发者配置 | 首次模型请求前 | 必需且已知、小体积、低成本 |
| 固定工作流条件查询 | 程序规则 | 满足条件时 | 条件可计算、流程必须可靠 |
| 按需查询（just-in-time retrieval） | 模型提出调用，Runtime 校验 | Loop 内 | 需要依证据动态改变调查路径 |

另有一种机制是按需发现**工具定义**：先给模型少量工具，再根据需要加载其他工具 schema；这不等于查询业务数据。现有 Router V1 只开放已注册且 Run 授权的工具，不假设动态 MCP 注册或工具发现已经实现。

![三种数据获取策略的执行顺序](/media/batch06-334-paths.svg)

### 3.2 用同一条告警贯穿实现

假设工单为「ST001 数据中断」，输入携带 ticket_id、station_id、告警时间。下面是设计示例，不是已确认的实际工具名称。

1. Router 从可信身份和已授权工单系统获取必要字段，拒绝无效 ID，确定本次调查的时间窗口。已提供的工单正文无需重复查询；自由文本仍属于不可信数据。
2. Worker 根据冻结的运行配置构造初始上下文。可由确定性程序并发准备确定必需的只读信息，例如告警详情与设备基本档案；失败时记录缺失状态，而不是伪造默认值。
3. Agent Loop 使用这些上下文选择下一步。例如调用 `query_link_metrics(station_id, start, end)`；工具层必须自行检查对象授权、时间范围、返回量。
4. 若发现多站在同一时间段中断，调用 `query_shared_dependencies`；如果链路正常则改查设备和应用日志。每个分支不必提前全部执行。
5. 报告引用每条证据；验收层校验必要字段和引用合法性。若策略要求必须查询实时状态，则 Runtime 直接阻塞未满足条件的报告或操作，不能相信模型说“已查询”。

初始化上下文的示例：

```json
{
  "ticket_id": "T001",
  "station_id": "ST001",
  "event_time": "2026-12-03T01:00:00Z",
  "window": {"start": "2026-12-03T00:45:00Z", "end": "2026-12-03T01:15:00Z"},
  "evidence": [
    {"ref": "ev-1", "source": "ticket-service", "observed_at": "2026-12-03T01:17:00Z", "summary": "数据流中断"}
  ],
  "missing": ["link_status", "root_cause"]
}
```

`event_time` 是业务事件发生时间，`observed_at` 是观察或获取证据的时间，两者不能互换。实时状态和历史状态也不能混用。如果任务跨轮等待，恢复时要重新判断证据是否过期。

### 3.3 如何实现一个混合数据获取器？

以下为通用伪代码。数据源、策略和身份由程序控制，而不是直接信任模型参数。

```python
async def prepare_context(task, run, principal):
    base = await ticket_service.read_authorized(task.ticket_id, principal)
    validate_identity_and_window(base)
    specs = policy.required_reads(run.profile, base.alert_type)
    # 仅对可独立、授权、只读的必需查询并行执行
    results = await bounded_gather([
        executor.read_checked(spec, base, principal) for spec in specs
    ])
    return project_bounded_context(base, results, run.context_budget)

async def execute_query(call, run, principal):
    spec = registry.resolve(call.name)
    require_allowed(spec, run.allowed_tools)
    args = validate_schema_and_scope(spec, call.args, principal)
    check_budget_and_deadline(run)
    raw = await fetch_with_timeout(spec, args)
    # 原始结果按访问策略存储，模型仅接收有界的授权视图
    ref = evidence_store.save_authorized(raw, principal, run.id)
    return {"ref": ref, "summary": project(raw), "truncated": is_truncated(raw)}
```

注意：工具结果的 `summary` 可以是确定性字段提取、统计聚合或有明确来源的摘要，但不能把不完整摘要当作原始证据。若 `truncated=true`，模型需要能够通过受授权的分页或回读工具查询详情。缓存键至少包含数据源、查询参数、权限范围、时间窗和版本/新鲜度策略，避免跨调用方复用私有数据。

### 3.4 成本和延迟如何算？

假设一个任务必需基础信息 400 Token，另有三个可选数据源，每个返回 1,000 Token，只有 30% 的任务需要其中一个，其余任务不需要额外查询。以下是假设演算，仅统计首次注入或新引入的业务数据，不是实际累计 Prompt Token：

- 全量预加载：每任务平均 `400 + 3 × 1000 = 3400` Token。
- 混合：每任务平均 `400 + 0.3 × 1000 = 700` Token。
- 新引入的数据量降低约 79.4%，但不代表端到端 Token 成本也降低同样比例。按需调用会增加模型轮次，历史上下文也可能被重复传入；Prefix Cache 又可能减少实际 prefill 工作。

如果必需数据查询耗时 100 ms，三个可选查询各 200 ms，基础与可选查询可同时执行，忽略模型时间和系统开销时，全量准备关键路径约 200 ms；混合策略在不需要可选数据的任务只等待 100 ms，需要额外数据的任务还会等待一次模型决策、200 ms 工具请求和后续推理。**不能只看减少了多少 Token 就断言按需查询更快。**

![数据量与关键路径之间的权衡](/media/batch06-334-cost.svg)

实际应比较端到端 P50/P95、模型请求次数、缓存读取/实际输入量、外部请求成本、任务成功率与证据覆盖率；固定模型、工具权限、样本与最大预算，避免把模型变化带来的收益误归因于数据策略。

### 3.5 必需信息缺失时如何处理？

| 情况 | 处理 |
|---|---|
| 身份或操作对象不唯一 | 先只读查询，不能可靠补证则澄清 |
| 必需的基础服务不可用 | 有界重试；失败则明确任务不可完成或仅返回部分结果 |
| 可选日志查询失败 | 返回结构化错误，允许 Agent 调整路径 |
| 数据已经过期 | 按策略重新查询，不直接复用缓存 |
| 工具结果过大 | 字段裁剪、分页、统计聚合与原文引用 |
| 模型漏查必需数据 | 程序强制前置条件或拒绝提交不合格结果 |

## 项目实践

我们的告警研判平台通过工单输入、MCP 工具与 RAG 支撑动态调查，工具许可由 API Key 和 Run 级策略控制；上下文优化还涉及局部折叠及 Handoff。可以用这些机制解释为什么需要控制初始上下文和长工具返回。上面的自动预加载器、证据缓存键和必需数据校验器是可落地的扩展设计，不代表项目已实现同名模块。

## 可能追问

**Q：日历两个时间段重叠，是否必须调用模型判断？** 不需要。区间重叠由程序计算：半开区间 `[start, end)` 相交当且仅当 `max(start1,start2) < min(end1,end2)`。只有两个不重叠日程需要考虑跨地点出行且已有信息不足时，才查询必要路程；是否允许改期还要检查权限及用户偏好。无需为地图查询本身引入 Agent。

**Q：什么时候适合循环查询？** 下一次查询对象或参数取决于上一次结果、无法预先列举时。若查询集合固定且无依赖，直接程序并行更合适。

**Q：是不是 RAG 越提前检索越好？** 不一定。初始检索适合提供高相关且稳定的背景资料；随着假设更新，Agent 可进一步检索特定证据。应限制查询与上下文长度，并检查检索的权限和来源。

**Q：预加载的数据是否可以参与 Prefix Cache？** 如果序列前缀完全匹配且服务端支持缓存，有机会复用；动态业务数据通常使前缀变化。将稳定指令和工具定义放在动态内容之前，但不能为缓存命中牺牲时效性或安全。

## 参考来源

- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)
- [Anthropic — Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)
- [Anthropic — Writing effective tools for AI agents](https://www.anthropic.com/research/writing-tools-for-agents)

## 补充追问

### 预加载 vs 按需调用的具体选择
对冲突检测先由程序确定时间重叠或相邻候选，按需查询位置/路径等变化快、成本高的信息；明确事实、时间戳、单位和来源。模型只选择需要的证据或提出方案，最终约束由程序验证。与告警研判的数据预加载策略一致，不需要为面经当事人的日历任务重新建题。
