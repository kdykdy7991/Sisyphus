{"id":"q-agent-router-model-compat","title":"设计多模型 Agent Runtime 时，如何统一模型协议，同时保留供应商特有能力？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"统一业务契约，同时保留不同模型的能力和流式事件差异。","tags":[],"related":["agent-framework-evaluation"],"stage":"实现机制","source":"本地面试问答与技术知识原稿 Q198；K065、K078、K260；用户提供的第一批面经审核稿","status":"initial","factStatus":"通用原理","updatedAt":"2026-12-03T07:45:01.000Z"}

## 参考回答

我会定义供应商无关的内部模型接口，统一消息角色与内容块、工具声明、tool call ID 和结果关联、流式事件、停止原因、Usage 与错误分类。上层 Agent Loop 只依赖这套语义，具体供应商适配器负责请求和响应转换。

但不能为了统一而取最小公分母。模型的上下文上限、图像支持、工具并行能力、结构化输出和 reasoning 参数不一样，应建立能力描述，在任务启动前校验，明确哪些能力必需、哪些可降级。比如不支持并行工具的模型可以串行化；不支持工具调用且任务必须调用工具的模型，应拒绝该配置，而不是伪装兼容。

流式处理需要把文本增量和工具参数增量按调用 ID 聚合，只有完整且符合 schema 的工具调用才进入执行。错误和用量字段要规范化，同时保留必要的原始信息用于排障。最后通过契约测试和任务级回归验证，不只是判断 API 能否返回 200。

## 深入理解

| 内部统一 | 保留差异 |
|---|---|
| Message / ContentBlock | reasoning effort、视觉能力 |
| ToolCall / ToolResult / call ID | schema 支持范围、并行调用能力 |
| StreamEvent / finish reason | token 计数方式、缓存计费 |
| Usage / Error 分类 | 上下文长度、输出上限 |

OpenAI-compatible 常指接口格式兼容，不代表全部工具、reasoning、错误或 token 语义一致。需要考虑系统消息映射、工具调用多次增量、缺少 Usage、模型截断、空响应、非法 JSON。模型降级属于执行策略变更，必须记录实际使用的模型与配置，不能悄悄绕开冻结策略。

## 项目实践与事实边界

资料记录：平台使用 Pi 的执行底座和本地 vLLM 模型，拥有模型配置、API Key 模型许可与思考强度限制。多供应商完整兼容测试、所有能力描述字段尚未确认。vLLM 是关联依赖而非单独完成的适配层成果。

## 可能追问

**Q1：为什么不全部使用 OpenAI-compatible API？**

可以作为传输协议，但模型行为、工具格式支持和 usage 等语义仍可能不同，需能力校验及测试。

**Q2：如何测试适配器？**

同一契约用例覆盖文本、单/多工具、流式中断、工具错误、输出截断、Usage，并做端到端真实任务回归。

**Q3：工具调用 JSON 错误怎么办？**

聚合完成后解析及 schema 校验；可将结构化错误反馈给模型有限修复，禁止未校验直接执行。

## 参考来源

- [Pi 官方仓库（原 badlogic/pi-mono 跳转至 earendil-works/pi）](https://github.com/earendil-works/pi)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。

## 补充追问

**追问：一个正在运行的任务能直接切换模型吗？**

可以设计路由和 fallback，但必须区分新的 Operation 选择另一模型与原 Operation 中途切换。原任务冻结的模型、工具许可和推理策略应可审计；模型间消息格式、工具调用 ID、上下文窗口、结构化输出能力与隐藏推理状态可能不兼容。安全做法是以已提交的规范化历史或检查点建立新的执行尝试，明确记录实际使用的模型与配置版本，再校验工具、上下文预算和未完成副作用。不要无条件复制某供应商特有的内部状态，不把 fallback 描述为严格复现。

## 补充追问

**追问：本地模型和远程模型如何切换？** 统一消息、工具定义、调用 ID、流式事件、错误和 Usage 的语义，建立 capabilities 描述工具调用、上下文长度、结构化输出等支持情况。保持逻辑 Task 历史不绑定供应商，但各厂商私有 reasoning 或缓存状态不能保证可迁移。切换前校验目标模型能力与上下文预算，按其协议重新构建上下文；记录新模型版本和尝试 ID，禁止用一次无记录的热切换冒充同一冻结 Run。出端政策不允许时不得走云端 fallback。

## 补充追问

模型替换前固定代表性请求和工具模拟结果，对比模型专属 chat template、角色优先级、工具调用格式、停止符、思考模式、结构化输出支持以及上下文限制。通过模型 profile 指定模板 revision，验证任务正确率、工具参数合法率和成本，再灰度发布。时间计算优先使用程序中的 IANA 时区、明确参考时间和 DST 检查；不编造 Phi-4 与 Qwen 的比较结果。生成参数见 [q-interview-141](#/doc/q-interview-141)。

## 补充追问

Responses API 与 Chat Completions 的调用形状、流式 delta、结果关联字段不同，适配层统一内部 ToolCall、ToolResult、Usage 与 StopReason，同时保留协议特有字段和模型所需的历史项。不能直接把 Responses API 的 call_id 当成 MCP id；模型切换前要验证 chat template、parser、schema 子集与多工具调用。回填规则见 [q-react-loop-execution](#/doc/q-react-loop-execution)。

## 补充追问

### 本地/远程切换为什么不是换个 base URL？
适配层需统一消息角色、工具调用 ID/参数、流式事件、Usage、错误类别及能力声明；不同 tokenizer、chat template、上下文限制和工具协议仍需单独处理。用逻辑模型名解析明确 Revision，在 Run 内固定模型；故障时优先同版本副本，跨模型迁移创建明确执行代次，重组已提交历史，禁止复用旧 KV。远程 fallback 必须通过数据出端授权，不能无缝绕过治理。版本升级见 [q-interview-062](#/doc/q-interview-062)。
