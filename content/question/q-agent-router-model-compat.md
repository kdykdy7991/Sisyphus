{"id":"q-agent-router-model-compat","title":"让 Agent 兼容多个模型时，适配层应统一什么？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"统一业务契约，同时保留不同模型的能力和流式事件差异。","tags":[],"related":["agent-framework-evaluation"],"stage":"实现机制","source":"本地面试问答与技术知识原稿 Q198；K065、K078、K260","status":"initial","factStatus":"通用原理"}

## 参考回答

适配层统一消息、工具描述、调用 ID、结果匹配、用量和错误类别；用能力表标记哪些模型支持流式工具调用、并行工具、结构化输出和视觉。不能把不支持的功能默认为可用，选择明确降级或提前拒绝。固定模型版本、最大上下文和预算作为任务配置。

用相同样本验证多轮配对、参数解析、超时与取消。切换时若已有副作用，应先核对业务状态，按检查点恢复；模型请求重试不等同于重执行工具。

详见[配套文章](#/doc/agent-framework-evaluation)。
