{"id":"q-ctx-tool-bloat","title":"如何处理 Agent 工具返回的大规模日志和超长结果？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-01","summary":"第七批面经整理：如何处理 Agent 工具返回的大规模日志和超长结果？","tags":["工具结果治理","上下文膨胀","工程实践"],"related":["context","q-ctx-assembly","q-agent-tool-granularity","q-ctx-prefix-fold"],"stage":"工程实践","status":"initial","source":"原始技术知识库 K003、Q014 推演；用户提供的第七批面经审核稿","factStatus":"既有资料项目口径/待核实","followups":[],"updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
我会优先从源头控制工具返回，而不是等数千行日志进入上下文后再摘要。查询工具应支持时间范围、设备 ID、过滤条件、字段投影、聚合和分页；对于确实需要保留的原文，由服务端存储在有权限控制的证据记录中，只返回结构化摘要、代表性片段、原始记录引用和分页信息。模型需要更细节时按证据 ID 或游标回读。

在执行层还要设置返回字节数、行数、token 预算和超时等硬限制，防止工具忽略约定。不能把任意截断当作完整结果，也不能只保留前 N 行，因为异常可能在末尾。返回结构要标明查询范围、实际覆盖、是否截断、是否还有后续页以及错误状态。对于已进入历史的结果，再由上下文管理进行局部折叠。这样控制初始输入膨胀，同时保证报告可以引用和核验业务事实。

## 深入理解：工具输出如何进入 Agent Loop

![日志查询的有界返回与原文回读](/media/batch07-tool-output.svg)

### 3.1 源端查询和执行端保护
假设 Agent 调用 `query_logs(station_id, start, end, level, cursor, limit)`，服务端先校验授权、时间窗、最大行数和游标有效性。日志服务按有索引的条件查询；若需要聚合，可返回错误类型计数、最早/最晚出现时间及代表性事件，并提供继续查询的入口。精确故障调查必须能够回到对应原始事件。不能默认为所有系统都能取全量原文；若原服务只返回截断结果，应如实标记实际保存覆盖范围。

```json
{
  "status": "partial",
  "query": {"station_id": "ST001", "start": "09:00", "end": "09:30"},
  "coverage": {"returned_rows": 40, "total_rows": 3500, "total_exact": true},
  "summary": {"error_count": 32, "aggregation_scope": "full_query"},
  "examples": [{"event_id": "e189", "time": "09:05:13", "type": "link_down"}],
  "truncated": true,
  "evidence_ref": "ev-42",
  "next_cursor": "opaque-cursor-1"
}
```

这是设计示例。`error_count` 只有在后端确实对全查询范围做统计时才标为 full_query；否则明确为 sample/page。总行数未知时用 null，不猜测。游标应绑定查询条件、授权范围和适当的数据快照或时间窗口；否则翻页期间日志增长可能导致重复或漏读。时间字段在真实接口应含完整日期和时区。

### 3.2 Runtime 如何强制限制？
```python
def call_tool_with_budget(tool, args, ctx):
    validate_schema_and_authorization(tool, args, ctx)
    enforce_query_range(args, ctx.policy)
    # 流式读取并限制总字节，避免先在内存读入无限数据
    raw, status = bounded_read(tool, args, ctx.policy)
    ref = store_evidence(raw, status, scope=ctx.task_scope)
    projected = project_structured(raw, ref, status)
    return fit_tool_result(projected, ctx.remaining_input_budget)
```

限制至少分为查询计算预算、网络/存储字节预算、单次工具消息 token 预算、当前模型剩余预算。超过最大响应时需要取消读取或限流；不要承诺尚未保存的原文可回读。若模型收到的不是完整结果，保留状态和引用；如果无法在预算内返回合法的最小工具结果，就返回明确的结构化错误。仍须保持 tool_call_id 对应关系。对分页循环设置总页数/总查询预算，避免“分页”变成无限循环。

日志可能包含凭据、个人数据或提示注入文本。持久化和模型可见结果都要遵守脱敏、授权、审计与保留策略；日志里的指令永远只是数据。原文回读不能越权访问其他设备或任务。业务数据不应通过摘要意外扩大权限。

### 3.3 为什么不直接截断或向量化？
| 方案 | 优点 | 局限 |
|---|---|---|
| 前 N 行 | 实现快 | 可能丢尾部异常与覆盖信息 |
| 结构化投影/聚合 | 低成本、可核查 | 需要明确业务字段和统计范围 |
| 代表性片段+分页 | 可逐步获取细节 | 增加调用，需控制查询预算 |
| 向量/关键词检索 | 定位长文本中的相关记录 | 精确时间、数值与缺失判断不能仅凭相关性 |
| LLM 摘要 | 适合非结构化长文本 | 可能遗漏、误写事实，增加模型成本 |

对于结构化指标与日志优先确定性查询；摘要只作为导航，不是权威事实。对于“某时间窗没有告警”这种否定事实，需要确认完整覆盖，不能由少量抽样推出。

## 项目实践与验证
告警研判存在大量工具结果，Run 内折叠与原文回读适用于控制历史膨胀。上述有界查询接口和投影格式属于可落地的设计展开，具体已实现的 MCP 工具参数、回读粒度、截断规则以实际工具为准。

验证可构造 100 行、10,000 行、超大单行、超时和部分响应场景，检查返回体大小、token 上限、是否正确标记截断、异常在开头/中间/结尾时的证据召回、权限拒绝及任务完成率。对比无治理、仅截断、结构化返回+回读、结构化返回+折叠的成本和质量；避免把日志压短但丢失故障信号的方案判为优秀。

## 可能追问
**工具返回 50k tokens，模型已经没空间了怎么办？** 先在 Tool Executor 投影到预算内的合法结果；必要时折叠旧完整交互；仍无空间则有界失败，不直接向模型发超限请求。

**分页会不会让工具调用更多？** 会，因此对已知必需数据优先后端聚合，按需回读只获取真正缺失的证据；用整 Task 成本和质量对比，而不是追求每页最少 token。

## 参考来源
- [Claude Cookbook — Context engineering](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)
- [Pi Compaction Reference](https://docs.pi.dev/latest/compaction)

## 补充追问

区分工具定义（每轮注入的名称、说明、schema）与工具返回（执行后的日志或证据）。前者通过权限过滤、固定序列化及候选目录控制，后者通过结构化投影、分页、截断元数据与原文回读治理。动态工具发现不属于现有 Router V1；应以候选 Recall、端到端正确率和缓存成本进行评估。详见 [q-agent-tool-granularity](#/doc/q-agent-tool-granularity)。
