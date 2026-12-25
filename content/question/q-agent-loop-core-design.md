{"id":"q-agent-loop-core-design","title":"Agent Loop 的核心设计是什么？每一步的输入输出格式是什么？如果 LLM 返回的 Tool Call 不合法怎么处理？如果执行完工具后观察结果太长怎么截断？","type":"question","category":"Agent 工程","date":"2026-12-25","summary":"整理 Agent Loop 的 Context/Reasoning/Action/Observation 四步闭环、以 Pi 消息结构为例的每步输入输出契约、Tool Call 三层异常处理与纠错上限，以及单次结果长度控制与多轮 Refold 折叠两层截断策略。","tags":["Agent Loop","Context","AssistantMessage","ToolResult","toolCallId","Tool Call 校验","Refold","调用预算","Pi"],"related":["q-react-agent-core-flow","q-react-loop-execution","q-tool-result-message-structure","q-tool-result-offloading-truncation","q-context-length-exceeded-recovery","q-agent-infinite-loop","q-agent-loop-stop","q-refold-evidence-safety","q-agent-tool-calling-optimization","q-harness-understanding","q-agent-system-core-modules"],"stage":"实现机制","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-25）","factStatus":"外部面经整理稿，不是本人面试记录；Pi 消息结构、Operation 级别最多 30 次工具调用与 Refold 渐进式折叠为面经当事人所述项目口径，具体字段名与阈值须以实际框架版本和本人项目实现为准。","updatedAt":"2026-12-25T07:19:04.000Z"}

## 考察意图

这是一道 Agent 运行时实现题，把「ReAct 闭环」进一步压实到工程契约：循环由谁驱动、每一步的输入输出是什么消息结构、模型输出的非法 Tool Call 如何兜底、工具结果过大与多轮累积过长分别怎么控。面试官借此区分「讲过 Agent 概念」和「真正写过 Harness」的候选人，并顺带考察预算、超时、循环检测、证据可追溯等生产约束。它与 [ReAct Agent 的核心执行流程是什么？Thought、Action、Observation 分别做什么？](#/doc/q-react-agent-core-flow) 是同一执行模型的抽象层与实现层关系。

## 参考回答

### Agent Loop 的核心设计是什么？

Agent Loop 的核心是一个由模型驱动、运行时控制的循环执行机制，整体遵循 ReAct 的思想。

每一轮循环主要包含四个步骤。

1. **上下文组装（Context）**：组装系统提示词、历史消息、可用工具以及必要的外部信息。
2. **模型推理（Reasoning）**：模型根据当前上下文决定下一步行动，输出工具调用请求或最终回答。
3. **工具执行（Action）**：运行时校验工具名称和参数，执行对应工具。
4. **结果反馈（Observation）**：将工具执行结果追加到上下文，进入下一轮推理。

当模型给出最终回答，或者触发执行预算、异常终止、用户取消等条件时，循环结束。

其中，模型负责决策，运行时负责执行、状态管理和边界控制。

![图 1：Agent Loop 的核心执行流程、异常反馈与运行时控制机制，中心为 Context，蓝线为正常闭环，橙线为校验失败回灌，绿线为 Final Answer 结束，最外层为 Runtime 控制区](/media/q-agent-loop-core-design.svg)

图 1　Agent Loop 的核心执行流程、异常反馈与运行时控制机制。

### 每一步的输入输出格式是什么？

以 Pi 的消息结构为例，整个循环通过结构化消息传递状态。

| 阶段 | 输入 | 输出 |
| --- | --- | --- |
| 上下文组装 | 系统提示词、历史消息、工具定义 | Context |
| 模型推理 | Context | AssistantMessage |
| 工具执行 | ToolCall | ToolResult |
| 结果反馈 | ToolResult | 更新后的消息列表 |
| 最终回答 | Context | 包含文本的 AssistantMessage |

例如，模型决定查询设备状态时，会生成类似下面的工具调用。

```json
{
  "type": "toolCall",
  "id": "call_001",
  "name": "get_device_status",
  "arguments": {
    "device_id": "S51"
  }
}
```

工具执行完成后，运行时将结果封装成消息。

```json
{
  "role": "toolResult",
  "toolCallId": "call_001",
  "toolName": "get_device_status",
  "content": [
    {
      "type": "text",
      "text": "设备离线，供电电压为0V"
    }
  ],
  "isError": false
}
```

`toolCallId` 用于关联工具请求与执行结果，确保模型能够区分不同工具调用的返回信息。

### 如果 LLM 返回的 Tool Call 不合法怎么处理？

我会将异常分为三个层次处理。

| 异常类型 | 典型情况 | 处理方式 |
| --- | --- | --- |
| 格式异常 | JSON 不完整、无法解析 | 拦截执行，尝试重新生成 |
| Schema 异常 | 工具不存在、参数缺失、类型错误 | 返回明确的校验错误，引导模型修正 |
| 业务异常 | 参数越界、权限不足、操作不允许 | 由业务校验和权限机制拦截 |

对于能够识别调用 ID 的异常，可以将错误封装成 `isError: true` 的 ToolResult，反馈给模型，使其在下一轮推理中自行修正。Pi 本身也提供了工具参数校验和错误结果封装机制。GitHub

同时需要限制模型的纠错次数，避免反复生成相同的非法调用。

在我们的项目中，还设置了 Operation 级别最多 30 次工具调用，配合循环检测和提前终止机制进行兜底。

### 如果执行完工具后观察结果太长怎么截断？

这个问题需要从两个层面处理。

第一层，单次工具结果的长度控制。

根据数据类型采用不同的处理策略。

- 结构化数据：字段裁剪、分页查询、限制返回条数。
- 日志数据：保留关键异常、相关时间窗口及必要的前后文。
- 大段文本：按 Token 预算截断，保留原文引用，支持按需读取。

截断时需要明确告知模型哪些内容被省略，以及如何获取剩余内容，避免模型将部分结果误认为完整结果。

第二层，多轮执行过程中的上下文管理。

即使每次工具返回都没有超限，经过多轮调用后，累计上下文仍然可能过长。

我们在项目中采用了 Refold 渐进式折叠机制，对符合条件的历史工具消息进行折叠，保留必要的信息和原文引用。当模型后续需要详细证据时，可以按需恢复原始内容。

这样既能降低 Token 消耗，又能保留证据的可追溯性。

## 深入理解

### 四步闭环的本质：模型决策、Runtime 控制

每次模型请求只产生一次响应——要么是一组结构化工具调用，要么是最终文本；循环本身由程序驱动，而不是模型一次跑完。Runtime 负责参数解析、权限与预算校验、工具调度、按调用 ID 回填结果以及决定是否发起下一次请求。因此图 1 中把 Runtime 控制画在最外层：调用预算、超时、循环检测、用户取消都不是模型自己遵守的「提示词约定」，而是执行边界上的硬约束。职责分工见 [你怎么理解 Harness？](#/doc/q-harness-understanding) 与 [一个完整的 Agent 系统通常包含哪些核心模块？相比传统应用多了什么？](#/doc/q-agent-system-core-modules)；可执行伪代码与消息序列见 [一次 ReAct 任务在 Agent Runtime 中究竟如何执行？](#/doc/q-react-loop-execution)。

### 消息契约与 `toolCallId` 的配对语义

`ToolCall` 与 `ToolResult` 必须成对出现，且 `toolCallId` 既是运行时匹配键，也是轨迹回放与证据链的主键。一次模型响应可能并发多个调用，完成顺序不可预测，必须按 ID 回填而非按到达顺序追加；流式输出在 JSON 参数尚未完整解析前不得执行。更进一步，压缩或折叠历史时也不能从孤立的 `toolResult` 开始保留，否则下一轮请求会出现无主工具结果或未完成调用。字段设计、角色价值与厂商协议差异见 [Agent 调用工具后，返回结果的消息结构怎么设计？为什么需要单独的 Tool Message？](#/doc/q-tool-result-message-structure)。

### 三类异常的分层判定与纠错上限

格式、Schema、业务三层异常的处理优先级不同：格式异常连调用名和 ID 都可能拿不到，此时不能伪造一条带正确 `toolCallId` 的 ToolResult，只能拦截执行并要求模型重新生成；Schema 与业务异常通常能识别 ID，适合封装为 `isError: true` 的 ToolResult 回灌，让模型换参数、换工具或向用户澄清。这里有两个容易忽略的边界：一是**授权失败不可通过模型换名或换工具绕过**，必须由独立权限控制面直接拒绝，而非仅当作「可纠错错误」；二是必须给纠错设上限（如相同非法调用连续出现即中止），再叠加 Operation 级调用上限、无进展循环检测与提前终止，否则模型可能反复生成同一错误把预算耗尽。相关讨论见 [在 Agent 项目中，你对模型的工具调用做过哪些优化？如何定位工具调用失败的原因？](#/doc/q-agent-tool-calling-optimization)、[Agent 连续调用同一工具时，如何区分正常迭代与无进展循环，并安全终止？](#/doc/q-agent-loop-stop) 与 [Agent 执行过程中出现死循环，如何解决和避免？](#/doc/q-agent-infinite-loop)。

### 两层长度控制解决的是两个不同问题

第一层针对**单次工具结果**，核心是把超限内容挡在上下文之外：从源头做字段投影、分页与过滤，执行后按数据类型裁剪或卸载，并向模型明确标注「已省略多少、如何回读」，防止模型把片段当作全量。第二层针对**多轮累计**，因为每次结果都合规不代表总和合规；Refold 渐进式折叠把符合条件的历史工具消息替换为保留必要信息与原文引用的摘要，需要证据时按需恢复原文，兼顾 Token 成本与可追溯性。卸载与截断的分工见 [工具返回数据量过大的处理？](#/doc/q-tool-result-offloading-truncation)，上下文整体超限后的恢复策略见 [如果上下文已经超限了，你怎么处理？](#/doc/q-context-length-exceeded-recovery)，折叠如何避免关键证据丢失见 [折叠的时候怎么保证模型不会丢失关键信息？](#/doc/q-refold-evidence-safety)。

## 证据边界

以上为他人面经问答的归纳框架，不是本人面试记录。原回答中的 Pi 消息字段（`toolCallId`、`isError`、`toolResult`）、`get_device_status` / `S51` / 「设备离线，供电电压为 0V」示例、Operation 级别最多 30 次工具调用与 Refold 渐进式折叠，均为面经当事人所述框架版本与项目口径，不对应本人项目或真实线上数据；字段名、默认预算与折叠触发条件会随 Pi SDK 版本和具体业务实现变化。回答本人项目时应依据实际使用的框架版本、Provider 适配方式、调用预算与上下文治理策略说明。
