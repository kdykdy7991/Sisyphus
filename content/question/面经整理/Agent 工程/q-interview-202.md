{"id":"q-interview-202","title":"如何实现 Agent 系统的可观测性？LangSmith 提供了哪些能力？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第四批面经整理：如何实现 Agent 系统的可观测性？LangSmith 提供了哪些能力？","tags":["Agent","LangSmith"],"related":[],"stage":"核心原理","status":"initial","updatedAt":"2026-12-03T05:45:23.000Z","source":"用户提供的第四批面经审核稿","followups":["q-interview-235"]}

## 参考回答

传统后端可观测性关注日志、指标和链路追踪，Agent 还需要记录模型、Prompt/Skill 版本、工具调用、检索证据、上下文变化、token 消耗和最终业务验收。因为一次请求可能经过多次模型推理和工具调用，HTTP 200 并不代表任务成功。

我会建立 Task、Operation、Run 配置与 Trace 的关联关系，把一次执行中的 LLM、MCP 工具、RAG 检索、数据库和验证步骤作为独立 Span，记录耗时、状态、错误分类、模型版本和 usage，敏感内容在采集前裁剪脱敏。跨 Worker 和异步消息通过 trace context 或显式关联 ID 连接，不把整个任务简单当作一个 HTTP 请求。

LangSmith 提供面向 LLM/Agent 的执行追踪、数据集与评测等能力。其 run 表示单个执行单元，多个 run 组成 trace，同一会话的多条 trace 可以归入 thread。可以从线上异常轨迹挑选样本加入离线评测集，通过代码规则、专家审核或经过校准的 LLM Judge 检测失败，修订 Prompt、工具或检索后跑回归测试。对于全内网场景，采用本地自建或符合部署要求的方案，不强制外部 SaaS。

## 深入理解

### 3.1 采集什么？在哪些位置采集？

![Task、Operation 与 Trace/Span 的映射](/media/batch04-trace-tree.svg)

| 层级 | 字段示例 | 作用 |
|---|---|---|
| Task | task_id、租户、状态、创建时间 | 业务目标的生命周期 |
| Operation | operation_id、input_id、attempt、Run 配置引用 | 一次输入与执行尝试关联 |
| Trace/Span | trace_id、span_id、parent、start/end、status | 执行因果、耗时和失败定位 |
| 模型调用 | model、input/output tokens、cache usage、finish reason | 成本、生成耗时、模型失败 |
| 工具/RAG | tool/revision、参数摘要、证据 ID、结果状态 | 工具错误、检索质量、证据链 |
| 验收结果 | schema_valid、review_label、business_outcome | 最终质量与业务指标 |

这里平台 Run 是冻结配置/执行语义，与 LangSmith run（一个观测单元）不是同一实体。日志存储不是业务状态的真值源；Operation 提交成功与取消必须由数据库等权威状态决定，而不是根据 Span 是否成功倒推。

### 3.2 实现跨服务埋点

可通过模型调用包装器、工具执行器、Router、Worker、RAG 服务集中埋点，而不是每个 Skill 手写日志。以 OpenTelemetry 思路举例：

```python
from opentelemetry import trace
tracer = trace.get_tracer("agent-runtime")

def run_tool(tool, safe_args, context):
    with tracer.start_as_current_span("agent.tool") as span:
        span.set_attribute("app.operation_id", context.operation_id)
        span.set_attribute("app.tool_name", tool.name)
        try:
            result = tool.invoke(safe_args)
            span.set_attribute("app.result_status", result.status)
            return result
        except Exception:
            span.set_attribute("app.error_category", "tool_failure")
            raise
```

这里 `app.*` 是示例自定义字段；生产需配置 SDK、Exporter、Collector 与存储，按实际协议获取 trace context。默认不要记录 authToken、原始客户数据、完整消息和异常敏感内容；必要证据单独授权读取。Router 投递任务时将相关追踪上下文随消息传递，Worker 提取；若采用独立 trace，则可用 Span Link 或关联 ID 表达异步因果。重试创建不同 attempt 记录，避免把失败尝试吞掉。

### 3.3 怎样从 Trace 找到真实瓶颈？

![一次执行的耗时瀑布图（示意）](/media/batch04-trace-waterfall.svg)

假设工单从入队到报告返回共 12 秒：队列等待 2 秒；第一次模型推理 3 秒；两个并行工具耗时 4 秒、1 秒；第二次模型推理 2 秒；报告验收 1 秒。端到端时间为 2+3+max(4,1)+2+1=12 秒，不是 13 秒。总工具耗时可用于资源统计，关键路径才决定这次延迟。若队列等待很长，应查看吞吐、调度、GPU 容量；若工具慢则分析下游服务；若上下文长度增加导致推理慢，则检查 token 数和缓存。

指标同时考虑任务成功率、耗时 p50/p95/p99、队列积压、每任务 token、重试率、工具失败率、人工介入率、业务可用率等。以任务 ID 作为日志与 Trace 的属性即可，不能把高基数的 task_id 当作所有时序指标标签，否则会导致时间序列数量爆炸。聚合应按租户（合理规模）、模型、工具、错误类型等维度。

### 3.4 LangSmith 与评测如何形成闭环？

![线上追踪到离线回归的闭环](/media/batch04-trace-eval-loop.svg)

LangSmith 的 tracing 用于查看嵌套执行单元和会话；datasets/examples 用于维护输入与参考目标；evaluators 可通过程序、人工或模型评估结果；experiments 用于比较不同实现配置在数据集上的表现。线上评测可从生产 Trace 按规则抽样。不是所有 Trace 都要保存完整输入输出，采样和脱敏取决于业务与治理要求。产品还包含其他开发/部署能力，但不是此题重点。

以研判报告为例，筛选「工具失败后仍报告成功」或「关键结论没有证据」的轨迹，脱敏后纳入回归集；先由业务规则校验 JSON、权限和证据引用，再由领域专家评价根因与建议，记录错误标签。改动前后保持数据、指标、模型/工具版本口径一致，比对质量、成本与延迟；在线 shadow 验证不直接影响生产动作。评测分数是质量观测，不能代替真实业务验收。

## 项目实践

现有平台使用 Task/Operation/History/Usage 多维查询及按 API Key 聚合，Run 冻结配置有利于定位版本差异；全内网离线部署约束决定不能直接依赖外部 SaaS。可以沿现有结构增加统一 span 埋点、局部采样、异常筛选及回归数据集。没有证据表明项目已经接入 LangSmith 或完整 OpenTelemetry 链路，因此面试应讲清现有能力与扩展方案，不声称已接入。

## 可能追问

**Trace 与日志有什么区别？** 日志是事件记录，Trace 表达跨组件执行的因果与时间关系；指标用于聚合趋势，三者可用 ID 关联。

**为什么 HTTP 成功率不等于任务成功率？** 请求可能只是入队成功，最终执行可能失败或报告不可用，应该以终态与业务验收口径计算。

**日志采样会不会丢失关键错误？** 采用错误优先的 tail sampling 或独立关键审计事件；保留状态和计费事实不能依赖可丢弃采样的 Trace。异步导出需考虑队列背压，不能阻塞关键任务路径。

**如何知道 Prefix Cache 优化有效？** 记录模型服务实际 cache usage、请求 prompt tokens、TTFT、端到端时间与正确性，在同一模型和任务上对照；不能仅凭压缩比例推出缓存命中和总延迟收益。

## 参考来源
- [LangSmith Observability Concepts](https://docs.langchain.com/langsmith/observability-concepts)
- [LangSmith Evaluation Types](https://docs.langchain.com/langsmith/evaluation-types)
- [OpenTelemetry Traces](https://opentelemetry.io/docs/concepts/signals/traces/)
