{"id":"q-react-loop-execution","title":"一次 ReAct 任务在 Agent Runtime 中究竟如何执行？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"第二批面经整理：一次 ReAct 任务在 Agent Runtime 中究竟如何执行？","tags":[],"related":["agent-runtime-loop","tool-call-lifecycle"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q006、Q007；K009–K011；用户提供的第二批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:04:14.000Z"}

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
