{"id":"q-react-loop-execution","title":"一次 ReAct 任务在 Agent Runtime 中究竟如何执行？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"第二批面经整理：一次 ReAct 任务在 Agent Runtime 中究竟如何执行？","tags":[],"related":["agent-runtime-loop","tool-call-lifecycle"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q006、Q007；K009–K011；用户提供的第二批面经审核稿；用户提供的 react-interview.zip","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-04T07:20:02.808Z"}

## 参考回答

ReAct 的思想是将推理、行动与环境反馈交替进行。工程上，Runtime 先构造消息和工具定义，调用模型；模型可以生成最终文本，也可以返回结构化的工具调用。Runtime 解析完整工具参数并校验权限，然后执行工具，将结果按对应调用 ID 加入上下文，重新请求模型。模型依据新证据继续行动或给出最终回答。这个过程由 Runtime 循环驱动，不是模型在一次请求里直接访问数据库。

Prompt 描述任务目标、约束和策略；Tool Use 让模型通过结构化请求使用外部能力；Agent 则在目标、上下文、工具及终止条件约束下，根据反馈动态选择下一步。实际系统不一定显式输出 Thought 文本，工具协议和模型内部推理也不是一回事。

## 深入理解：从消息到执行
例如用户要求排查接收机 ST001 数据中断。

| 阶段 | 模型看到或 Runtime 执行的内容 |
|---|---|
| 初始请求 | system（规则）、user（任务）、tools（参数 schema） |
| 第一次响应 | 工具请求 `get_status(station_id="ST001")`，调用 ID c1 |
| 工具执行 | 校验参数、权限、预算；工具返回在线、电压正常但数据流为 0 |
| 第二次请求 | 加入 assistant 工具请求及 tool result(c1) |
| 下一次响应 | 请求 `get_recent_events`，发现通信链路异常 |
| 终止 | 生成原因、证据、建议；Runtime 校验最终报告并持久化 |

![ReAct 执行时序](/media/batch02-react.svg)

以下是简化的宿主伪代码（不是特定 SDK 签名）：

```python
history = load_history(task)
for step in range(max_steps):
    guard.check_cancel_and_budget()
    response = model.generate(history, tool_schemas)
    # 流式输出须完整组装，不能执行半截 JSON
    if response.error:
        return handle_model_error(response, history)
    history.append(response.message)
    if not response.tool_calls:
        return validate_and_commit(response.text)
    for call in response.tool_calls:
        guard.check_cancel_and_budget()
        result = executor.execute_checked(call.name, call.args)
        history.append(tool_result(call.id, result))
return stop_with_partial_result(history, reason="step_limit")
```

实际工程中，模型消息与工具结果应按适配器协议转换并在合适边界持久化；对于可恢复的工具错误，可以返回结构化错误作为观察结果；授权失败不得被模型通过改名或换工具绕过。一次模型响应可能产生多个工具调用，只有相互独立且无冲突时才考虑并行。模型没有工具请求不一定代表任务成功，最终业务报告仍需要格式、证据和完成条件校验。

## 项目实践
我们的 Pi 底座负责基础循环和模型交互；Router/Worker 管理异步 Operation，平台提供 MCP 工具授权、敏感参数注入和运行时限制。工具结果返回后模型可以改变排查路径，但任务提交、权限和取消是程序控制的。详见 [q-agent-router-runtime-roles](#/doc/q-agent-router-runtime-roles)、[q-agent-sandbox-permission-layers](#/doc/q-agent-sandbox-permission-layers)。

## 可能追问
**Q：ReAct 和 Function Calling 是一回事吗？** 不是。Function Calling 是结构化工具交互协议，ReAct 是结合推理与行动反馈的策略；用函数调用也可以实现固定流程而不形成 Agent Loop。

**Q：模型为什么能知道工具有哪些参数？** 请求中声明工具名、描述、参数 schema；模型根据训练和上下文生成参数，Runtime 仍需独立校验。

**Q：能否只调用一次模型？** 固定查询、单步结构化输出可能足够。需要根据工具结果改变行动路径时才需要循环。

**Q：如何防止无效循环？** 预算硬限制与进展检测，参见 [q-agent-loop-stop](#/doc/q-agent-loop-stop)；不要把重复工具名直接判为无效。

## 参考来源
- [ReAct 原论文](https://arxiv.org/abs/2210.03629)
- [Pi SDK](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sdk.md)
- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)

## 补充追问

**追问：一个完整 Agent 的最小核心能力是什么？** 模型依据目标和上下文选择动作，运行时调用工具、接收观察、更新状态并继续，直到任务完成或达到停止条件。规划、长时记忆、多 Agent、沙箱、检索不是所有 Agent 的必要组件；按业务风险和任务长短引入。生产环境还需权限、状态管理、错误恢复、预算与观测，但应区分最小决策闭环和生产平台能力。

## 补充追问

**追问：如果使用 Pi，Agent Loop 是自己写的吗？模型、Agent、Harness 分别是什么？**

模型产生文本或结构化工具请求；Loop 是程序驱动的“模型响应 → 工具执行 → 观察结果 → 下一次模型请求”；Agent 是具有目标、上下文、工具与动态决策能力的执行实例或系统；Harness 是承载这种执行的程序环境，包含 Loop、消息构造、工具执行、权限、预算、会话与外部集成等。术语在各项目中有重叠，先声明口径。使用 Pi 时基础 Loop 与工具反馈机制来自内核，我们在其外构建业务接口、Worker、运行策略与上下文管理等，不宣称整个 Loop 从零自研。详细消息和调用 ID 已在原题中解释，无需重复创建文档。

## 补充追问

### Tool call ID 和乱序结果
模型产生一组调用后，先持久化或记录每个 call ID 与模型请求 ID、工具名、参数。并发执行时按 ID 存结果，而非按响应到达顺序匹配；传统下一轮批次可等待所有必需结果，包括明确的失败结果，再按该 API 的消息规则构造请求。Responses API 的输出项 `function_call` 包含 `call_id`、`name`、JSON 编码的 `arguments`；回填用 `function_call_output` 和原 `call_id`。Chat Completions 用 `tool_call_id`。MCP JSON-RPC id 由客户端管理，业务幂等键另外持久化。流式参数未完整解析前不要执行。对于依赖项先完成前置调用再生成依赖参数，不把模型一次给出的多个调用默认当成无依赖并发。

### 模型轮数和开源代码阅读
无工具回答可能一次模型调用；若执行 N 个决策阶段，每阶段可请求多工具，通常还有一轮生成最终回答，次数随实际轨迹变化而非工具数固定公式。模型服务重试另计。现场读代码先定位入口、session/loop、模型适配、工具 registry、executor 和消息回填；新增工具需注册名称、说明、schema 和 handler，并增加参数、权限、错误和回填测试。具体文件路径以给定仓库为准，不猜测其实现。

## 补充追问

### 一次简单工具查询需要几轮模型调用？
例如查询演唱会时间，首轮模型接收用户消息和工具定义，返回工具调用；运行时执行只读查询，将对应 tool_call_id 的结果回填；下一轮模型根据证据生成回答。这个简单情形通常是两次模型调用，外部工具请求是另一类调用。如果需要先消歧、搜索不同来源或补证，可能多轮；如果缓存、规则或结构化业务输出可直接满足要求，也可能不需要第二次模型生成。不能把 ReAct 固定为两轮。

## ReAct 执行图解

### 2.1 ReAct 究竟是什么？

ReAct 最初由 Yao 等人在 2022 年提出，论文发表于 ICLR 2023，其主要思想是将语言模型的推理过程与外部环境交互结合起来，使模型能够根据实际反馈修正计划，而不是仅依靠内部知识完成任务。[原始论文](https://arxiv.org/abs/2210.03629)

![ReAct 核心循环](/media/q-import-d08a0e7cdb90073c8592e24a.svg)

*ReAct 的核心是通过行动获取新信息，再利用新信息进行下一轮决策。*

ReAct 中的三个组成部分具有不同职责。

| 组成 | 核心职责 | 实际表现 |
|---|---|---|
| Reasoning | 分析与决策 | 判断缺少什么信息、是否需要调整调查方向 |
| Acting | 与环境交互 | 查询数据库、检索知识库、执行代码 |
| Observation | 获取环境反馈 | 工具返回的数据、执行结果、错误信息 |

现代 Agent 不一定需要显式生成 `Thought`、`Action`、`Observation` 这样的文本标签。

模型可以通过原生 Function Calling 或 Tool Calling 接口表达行动，由 Harness 执行工具并返回结构化结果。只要具备推理、行动和反馈驱动的动态决策机制，就可以视为 ReAct 式的执行模式。

### 2.2 ReAct 在工程上如何实现？

现代 Agent 系统中的 ReAct，本质上可以通过一个外部程序控制的 Agent Loop 实现。

假设 Agent 正在调查设备通信异常：

![模型与 Harness 工具调用时序](/media/q-import-0cccc711fd5715b821da49ec.svg)

*一次完整的模型决策、工具执行与结果反馈过程。*

下面是一个简化的 Python 实现，用于理解 Agent Loop 的核心逻辑：

```python
messages = [user_message]

for step in range(max_steps):
    response = llm.generate(
        messages=messages,
        tools=available_tools
    )

    messages.append(response)

    # 区分正常结束与异常终止
    if response.is_error:
        return failed(response.error)

    if response.is_truncated:
        return incomplete("输出长度达到限制")

    # 模型不再请求工具调用
    if not response.tool_calls:
        return response.content

    # 模型请求执行工具
    for call in response.tool_calls:
        validate_permission(call)
        validate_arguments(call)

        result = execute_tool(call)

        messages.append({
            "role": "tool",
            "tool_call_id": call.id,
            "content": result
        })

return incomplete("达到最大执行步数")
```

最关键的地方是：

**模型本身并不负责运行这个循环。**

模型每次只负责根据当前上下文产生响应，而 Harness 负责判断响应类型、执行工具、更新上下文，并决定是否再次调用模型。

上述代码是教学版伪代码，实际系统还需要处理并行工具调用、取消信号、工具超时、异常恢复、消息协议转换等问题。

### 2.3 ReAct 的上下文是如何变化的？

假设一次调查执行了三轮模型调用。

![上下文增长](/media/q-import-1354f628affce4bcdc390974.svg)

*简化消息序列，省略工具定义、推理内容及其他运行时消息。*

每次模型调用都能够获得之前的调查结果，因此模型可以根据历史证据决定下一步行动。

随着工具调用次数增加，上下文也会不断增长。

这就是为什么长任务 Agent 需要进一步引入：

- 上下文压缩与历史回读；
- Prefix Cache；
- 工具结果裁剪；
- 执行轨迹持久化；
- 任务预算和停止机制。

这几个知识点并不是孤立的，它们都来自 Agent Loop 持续运行所产生的工程问题。

## 3. ReAct、CoT 和 Plan-and-Execute 有什么区别？

| 对比维度 | CoT | ReAct | Plan-and-Execute |
|---|---|---|---|
| 核心思想 | 分步骤推理 | 推理与行动交替 | 先制定计划，再执行计划 |
| 外部工具 | 不要求 | 通常需要 | 可以使用 |
| 环境反馈 | 不要求 | 核心组成 | 可以根据反馈重新规划 |
| 规划方式 | 推理过程中的分析 | 动态决定下一步 | 显式生成整体或阶段计划 |
| 适用场景 | 数学、逻辑、文本分析 | 故障调查、搜索、工具调用 | 多阶段复杂工程任务 |

![三种执行模式](/media/q-import-93b27635fc283e585de8d88b.svg)

这三种模式并不互斥。

例如，一个 Coding Agent 可以先制定整体开发计划，再针对每个子任务使用 ReAct 循环进行代码检索、修改和测试，并根据实际执行结果调整原有计划。

## 4. 项目实践：Pi Agent 如何实现 ReAct？

你的项目基于 Pi Agent，因此面试时没有必要专门背诵 DeepSeek Harness 的实现，讲清自己熟悉的框架更加有价值。

从 Pi 的源码组织来看，可以重点关注以下几个部分：

| 模块 | 主要职责 |
|---|---|
| `pi-ai` | 统一模型调用与消息接口 |
| `pi-agent-core` | Agent Loop、工具执行与运行状态 |
| `agent-loop.ts` | 模型调用、工具执行、循环控制 |
| `pi-coding-agent` | 在 Agent Runtime 上构建 Coding Agent 能力 |
| Extensions / Hooks | 扩展工具、事件处理及执行控制 |

Pi 的公开源码中可以看到，Agent Loop 会从模型响应中提取 Tool Call，根据配置执行串行或并行工具调用，并将 Tool Result 反馈给模型。[Pi Agent Core](https://github.com/earendil-works/pi/tree/main/packages/agent) · [agent-loop.ts](https://github.com/earendil-works/pi/blob/main/packages/agent/src/agent-loop.ts)

结合你的告警研判平台，可以这样理解职责：

![Pi Agent 项目职责](/media/q-import-0798bd64d03ba909a69f73b6.svg)

*项目职责示意图，并非严格的源码依赖关系。*

模型负责调查决策，Pi Agent 提供基础执行循环，你所构建的平台则进一步解决企业级任务管理、工具安全、长上下文管理和可靠交付等问题。

**这也能够帮助你回答一个非常重要的面试追问：既然已经有 Pi Agent，你自己开发的平台究竟提供了什么价值？**

## 执行方式追问

### Q1：ReAct 是否一定需要多次调用 LLM？

不一定。

如果模型第一次推理就能够获得足够信息并返回最终答案，那么任务可以在一次调用后结束。

如果模型需要访问外部工具，则通常至少需要一次模型调用来生成 Tool Call，以及后续模型调用来消费工具结果。

ReAct 的核心是反馈驱动的决策，而不是固定的调用次数。

### Q2：Function Calling 和 ReAct 有什么区别？

Function Calling 是模型表达工具调用请求的一种接口机制，通常包含工具名称和结构化参数。

ReAct 是一种任务执行模式，描述模型如何交替进行推理、行动和观察。

Agent Loop 则是将这种执行模式落实为运行时代码的机制。

![三个抽象层次](/media/q-import-01f684b8823ee89e0865ad4f.svg)

这三者处于不同的抽象层次，可以相互配合，但不能画等号。

### Q3：ReAct 一定需要输出 Thought 吗？

不需要。

早期 ReAct 论文通过 Few-shot Prompt 引导模型显式生成 Thought 和 Action，再将 Observation 加入上下文。

现代 Agent 框架通常使用模型原生的 Tool Calling 能力，可以直接获取结构化调用请求，不必依赖正则表达式解析 Thought 和 Action 文本。

模型是否暴露显式推理内容，不是判断系统是否具有 ReAct 式执行能力的必要条件。

### Q6：多个 Tool Call 可以并行执行吗？

可以，但取决于工具之间是否存在依赖关系。

例如，查询同一设备的供电状态、网络状态和历史告警，如果三个查询相互独立，就可以并行执行。

如果第二个工具的参数依赖第一个工具的结果，则必须按顺序执行。

![串行与并行工具调用](/media/q-import-e8635789ea256ee59edc6763.svg)

并行工具调用可以降低整体执行延迟，但也会增加并发控制、资源管理和错误处理的复杂性。

对于具有外部副作用的操作，还需要考虑执行顺序、幂等性以及并发安全问题。

---

## 参考来源

- [ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629) —— ReAct 原始论文。
- [Pi Agent Core](https://github.com/earendil-works/pi/tree/main/packages/agent) —— Agent Runtime 官方实现。
- [Pi agent-loop.ts](https://github.com/earendil-works/pi/blob/main/packages/agent/src/agent-loop.ts) —— Agent Loop 核心源码。
- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)
