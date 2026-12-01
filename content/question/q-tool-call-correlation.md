{"id": "q-tool-call-correlation", "title": "模型同时请求两个工具，响应乱序时如何回填结果？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "按调用 ID 回配，区分模型调用、协议请求和业务操作标识。", "tags": ["Agent", "工具调用"], "related": ["tool-call-lifecycle", "q-tool-write-timeout"], "stage": "异常与边界", "status": "initial", "source": "技术知识库 K014/K019 延伸，OpenAI Function Calling 文档与 MCP 2025-11-25", "factStatus": "通用原理", "parent": "q-tool-call-lifecycle"}

## 参考回答

我会在执行前记住每个调用 ID，执行结果按 ID 归档。比如日志先返回、指标后返回，两份结果各用自己的调用 ID 回填。若一个查询失败，也要保留它对应的错误结果，让模型知道缺的是哪段证据。流式响应先拼齐每个调用的参数，再校验执行。

Chat Completions 的 `tool_call_id` 对应助手消息中的工具调用 ID，Responses API 的结果通过 `call_id` 对应。一次模型调用可能引出多次 MCP 请求尝试，MCP 的 JSON-RPC ID 管的是协议请求。写操作跨尝试去重另有业务幂等键。
