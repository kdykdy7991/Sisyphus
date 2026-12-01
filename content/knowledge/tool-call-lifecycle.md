{"id": "tool-call-lifecycle", "title": "Function Calling：从模型请求到工具结果回填", "type": "knowledge", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "拆解调用闭环、多个结果的关联、错误归因与终止条件。", "tags": ["Function Calling", "MCP", "Harness"], "related": ["tool-injection", "context", "tool-retry-safety", "q-tool-call-lifecycle", "q-tool-call-correlation", "q-tool-call-eval"]}

## 一次调查如何完成

以教学场景“查询某设备过去十分钟是否掉线”为例。应用把设备范围、时间窗和当前可用的工具定义交给模型。模型产出工具名和参数，应用运行时（Harness）解析完整调用，按工具契约验证参数，再依据当前用户身份、设备归属和操作类型作授权判断。执行器可以调用本地函数，也可以通过 MCP Client 发送 `tools/call`。

执行器把结果归一化为模型能使用的证据，例如事件时间、查询窗口、数据来源和状态。空结果应保留查询窗口与数据完整性信息，避免把“查不到”解释为“确认未掉线”。结果回填后，模型可生成回答、补查另一来源或请求澄清。单次调用并在下一轮直接总结需要两次模型请求。工具走远程服务时还会有独立的工具请求，后续继续取证还会增加模型轮次。

## 三种标识各管一段

| 标识 | 作用 | 使用边界 |
| --- | --- | --- |
| 模型工具调用 ID | 将每份工具结果关联到触发它的模型调用 | Chat Completions 用 `tool_calls[].id` 对应 `tool_call_id`，Responses API 用 `call_id` |
| MCP JSON-RPC 请求 ID | 在协议层关联请求与响应 | 由 MCP 客户端管理，属于另一层请求 |
| 业务幂等键 | 下游识别同一逻辑写操作的重试 | 生命周期跨网络尝试及 Worker 恢复，有作用域和有效期 |

下面是 Chat Completions 下一轮 `messages` 的三个条目。模型发出的助手消息保留工具名和原始参数，结果通过调用 ID 回配。实际请求还应带上相关历史和模型配置。数据均为教学示例。

```json
[
  {"role":"user","content":"示例设备 A 在 10:00 至 10:10 UTC 是否掉线？"},
  {"role":"assistant","content":null,"tool_calls":[
    {"id":"call_events","type":"function","function":{"name":"find_events","arguments":"{\"device\":\"A\",\"from\":\"10:00Z\",\"to\":\"10:10Z\"}"}}
  ]},
  {"role":"tool","tool_call_id":"call_events","content":"{\"status\":\"ok\",\"disconnect_at\":\"10:03Z\",\"source\":\"event_store\"}"}
]
```

模型可以在同一轮提出多个调用。用 ID 映射结果，避免日志查询先返回时把它错配给指标查询。独立查询可以并发，有前置依赖的步骤按依赖执行，涉及同一业务对象的写入另需并发控制。流式输出先按调用索引累积增量，等该调用参数完整再解析和执行。

## 从哪一层定位失败

| 观测 | 首先检查 |
| --- | --- |
| 选错工具或遗漏必要工具 | 候选集、工具职责、用户意图和任务状态 |
| 参数类型正确但设备选错 | 参数语义、前置查询和设备授权 |
| 没发现工具或请求协议报错 | 注册、协议版本、工具名和客户端适配 |
| 工具执行出错 | 下游错误类型、是否有副作用和重试契约 |
| 工具成功但结论错误 | 结果配对、覆盖时间、证据完整性和模型判断 |

以 MCP 2025-11-25 为例，工具内部执行错误通常随结果以 `isError: true` 表达。未知工具等协议层问题使用 JSON-RPC 错误。声明 `outputSchema` 时按该版本约定校验 `structuredContent`，模型能看到什么仍由 Host 的映射决定。

执行循环要有任务时限、调用上限和失败退出条件。模型响应没有工具调用时，结合结束状态和任务证据判断是否可交付。截断、拒绝、关键取证失败均可能产生没有待执行调用的响应。评测按模型决策、执行轨迹和工具实现分别定位，详见 [工具调用怎么评测](#/doc/q-tool-call-eval)。

## 来源与适用范围

- 本地技术知识库 K014、K019、K026，以及外部面经 13 第 161-5 题、25 第 361 题。示例重新构造，字段分别按接口文档核对。
- [OpenAI Function Calling 指南](https://developers.openai.com/api/docs/guides/function-calling)
- [MCP 2025-11-25 Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
