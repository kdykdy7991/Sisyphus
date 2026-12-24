{"id":"q-tool-result-message-structure","title":"Agent 调用工具后，返回结果的消息结构怎么设计？为什么需要单独的 Tool Message？","type":"question","category":"工具调用与能力扩展","date":"2026-12-24","summary":"以 Pi SDK ToolResultMessage 为例说明工具结果消息的四类字段、统一内部结构与 Provider 适配层，并从角色区分、调用关联、上下文管理、异常处理、执行追踪五方面解释为何需要独立 Tool Message。","tags":["Tool Message","ToolResultMessage","调用 ID","消息结构","Pi SDK","Agent Loop"],"related":["q-react-agent-core-flow","q-react-loop-execution","q-tool-result-offloading-truncation","q-harness-understanding","q-agent-system-core-modules","q-agent-tool-calling-optimization","q-pi-session-tree-recovery-compaction"],"stage":"实现机制","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿的归纳框架，不是本人面试记录；Pi SDK ToolResultMessage 字段示例为面经当事人所述版本口径，具体字段名与厂商协议随版本变化，回答本人项目时须以实际实现为准。","updatedAt":"2026-12-24T08:14:58.000Z"}

## 考察意图

这是一道 Agent 消息协议与运行时设计题。面试官想看候选人是否把「工具结果如何回填给模型」当作一个需要认真设计的工程问题：能否说清消息应包含哪些字段、为什么要与用户消息和模型输出分开、调用 ID 在并行与乱序场景下起什么作用，以及统一内部结构如何与不同模型厂商的协议适配。它也是理解工具结果卸载、上下文压缩与轨迹评测的基础。

## 参考回答

在 Agent Loop 中，模型生成工具调用请求，Harness 执行工具，并将执行结果封装为独立的工具结果消息，加入上下文，供模型进行下一轮推理和决策。

不同框架和模型厂商的消息结构存在一定差异，但核心设计是一致的，通常包含以下信息：

- 消息角色：标识该消息属于工具执行结果。
- 调用 ID：关联原始工具调用请求与执行结果。
- 结果内容：承载工具返回的数据，支持文本、图片等内容。
- 扩展信息：根据框架设计，可以包含工具名称、错误状态、时间戳等信息。

以我们使用的 Pi SDK 为例，其内部采用 ToolResultMessage：

```json
{
  role: "toolResult",
  toolCallId: "call_001",
  toolName: "query_power_status",
  content: [
    {
      type: "text",
      text: "UPS 输出电压为 0V"
    }
  ],
  details: {},
  isError: false,
  timestamp: 1798080000000
}
```

Pi 内部维护统一的消息结构，再通过 Provider 适配层转换为不同模型厂商所要求的消息格式。

![Agent 工具结果消息结构与独立 Tool Message 的必要性：流程、Pi SDK 字段、五项价值与并行关联](/media/q-tool-result-message-structure.svg)

为什么需要单独的 Tool Message？

- **角色区分**：明确区分用户指令、模型输出和工具执行结果。
- **调用关联**：通过调用 ID 精确匹配请求与结果，尤其是在并行工具调用场景下。
- **上下文管理**：支持针对工具结果进行截断、卸载、压缩和原文回读。
- **异常处理**：将工具执行失败的信息反馈给模型，使其能够调整后续行动。
- **执行追踪**：建立工具调用与执行结果之间的关联，便于问题排查和轨迹评测。

核心设计思想是将工具执行结果作为独立、结构化、可关联的消息进行管理，从而建立模型决策与外部环境反馈之间的执行闭环。

## 深入理解

### 四类字段各自解决什么问题

| 字段类别 | 作用 | 若缺失会出现的问题 |
| --- | --- | --- |
| 消息角色 | 标明这是工具执行结果而非用户指令或模型输出 | 模型难以区分「用户要求」与「外部事实」，也无法按角色应用不同治理策略 |
| 调用 ID | 将结果精确绑定回原始 tool_call | 并行调用时结果错配，乱序返回时无法正确回填 |
| 结果内容 | 承载工具产出，支持文本、图片等多模态内容 | 模型拿不到决策所依据的证据 |
| 扩展信息 | 工具名、错误状态、详情、时间戳等 | 不利于错误分类、权限审计、轨迹回放与评测 |

同一套逻辑在不同厂商协议下字段名不同：Chat Completions 使用 `tool_call_id` 与 `role=tool`，Responses API 使用 `call_id` 与 `function_call_output`，Pi 内部则用 `toolResult` / `toolCallId`。因此「统一内部结构 + Provider 适配层」的价值在于把业务逻辑与厂商协议解耦，切换模型或供应商时不需要改动 Agent Loop 与工具执行代码。具体消息序列与回填伪代码见 [一次 ReAct 任务在 Agent Runtime 中究竟如何执行？](#/doc/q-react-loop-execution)。

### 调用关联不只是「并行方便」

一次模型响应可能同时发出多个工具调用，执行耗时不同、完成顺序不可预测，按到达顺序回填会导致结果张冠李戴。更严格地说，工具结果还必须与对应的调用请求成对出现：上下文压缩或分段保持时，也不能从孤立的 `toolResult` 开始保留，否则下一轮请求会出现无主工具结果或未完成的调用，见 [Pi 会话树、Compaction 与 Harness 恢复：模型到底能看到哪些历史？](#/doc/q-pi-session-tree-recovery-compaction)。调用 ID 因此既是运行时匹配键，也是轨迹回放与证据链的基本主键。

### 独立消息是结果治理的载体

「工具结果过大」的处理之所以能放在 Harness 层通用实现，前提正是结果以独立消息存在：Harness 可以识别角色为工具结果、按调用 ID 定位并替换为存储引用或预览，而不用逐工具定制裁剪，见 [工具返回数据量过大的处理？](#/doc/q-tool-result-offloading-truncation)。同理，压缩、原文回读、按证据引用核查，也都依赖这条消息的可识别与可追溯。工具结果作为 Observation 进入循环的位置，见 [ReAct Agent 的核心执行流程是什么？Thought、Action、Observation 分别做什么？](#/doc/q-react-agent-core-flow)。

### 失败也是「结果」

`isError` 这类结构化错误状态让 Harness 不必在工具异常时直接中断整个 Loop，而是把「调用失败及原因」作为合法观察反馈给模型，由模型决定换参数、换工具或向用户澄清。这要求区分可恢复的工具错误与不可放行的授权失败；工具调用失败原因的定位与优化见 [在 Agent 项目中，你对模型的工具调用做过哪些优化？如何定位工具调用失败的原因？](#/doc/q-agent-tool-calling-optimization)，循环整体的职责划分见 [你怎么理解 Harness？](#/doc/q-harness-understanding) 与 [一个完整的 Agent 系统通常包含哪些核心模块？相比传统应用多了什么？](#/doc/q-agent-system-core-modules)。

## 证据边界

以上为他人面经问答的归纳框架，不是本人面试记录。原回答中的 `ToolResultMessage` 字段与 `query_power_status`、`UPS 输出电压为 0V` 属于面经当事人所述框架版本与教学示例，不对应本人项目或真实线上数据，字段命名与必填项会随 Pi SDK 版本及模型厂商协议变化。回答本人项目时应依据实际使用的框架版本、Provider 适配方式与消息落盘格式说明。
