{"id":"q-coding-tool-calling-agent-loop","title":"如何实现 Tool Calling Agent Loop？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 Tool Calling Agent Loop：维护 messages 历史循环调用 llm_fn，支持多工具与单轮多个并行 tool_calls；白名单拦截越权工具、JSON 解析与参数校验拦截脏入参、try-except 兜住工具异常并统一以 role=tool 消息回喂模型自我纠正；用 max_turns 强制终止防死循环。","tags":["手撕算法","AI 工程","工具调用","循环终止","异常处理"],"related":["q-agent-loop-core-design","q-tool-result-message-structure","q-harness-tool-permissions","q-coding-tool-args-validation"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 65 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（支持多工具、工具异常、最大轮次、白名单和参数校验）取自原题面；消息结构参照 OpenAI Chat Completions 工具调用格式。","updatedAt":"2026-12-29T05:32:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-tool-calling-agent-loop`
- **对应原题**：无，工程实现题
- **考点**：工具调用、循环终止、异常处理
- **优先级**：S · ★
- **练习要求**：支持多工具、工具异常、最大轮次、白名单和参数校验
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/10_agent_loop.py)

### 题目描述

实现 `run_agent(user_input, tools, llm_fn, allowed_tools=None, max_turns=5)`，驱动一个能调用外部工具的 Agent 循环。

**输入约定**：

- `user_input`：用户的初始问题字符串；
- `tools`：工具注册表字典，键是工具名，值是 `{"fn": 实际执行的可调用函数, "schema": JSON Schema 参数约束字典}`；
- `llm_fn(messages)`：模拟或真实的大模型接口，接收完整对话历史 `messages`，返回一条 assistant 消息字典（OpenAI 风格）：
  - 调用工具时：`{"role": "assistant", "content": "", "tool_calls": [{"id": "call_1", "type": "function", "function": {"name": "get_weather", "arguments": "{\"city\":\"北京\"}"}}]}`，注意 `arguments` 通常是 **JSON 字符串**而不是字典；
  - 给出最终回答时：`{"role": "assistant", "content": "最终答复文本"}`，此时没有 `tool_calls`（或为空列表）。
- `allowed_tools`：允许调用的工具名白名单集合；为 `None` 时默认等于 `tools` 里登记的全部工具；
- `max_turns`：最多允许模型决策的轮数，防止模型陷入死循环把 Token 烧光。

**行为要求**：

1. 循环把 assistant 回复原样放进 `messages`；遇到 `tool_calls` 就逐个执行，把结果或错误以 `{"role": "tool", "tool_call_id": 对应id, "content": 字符串}` 追加进 `messages` 后再进入下一轮；
2. 工具不在 `tools` 中、不在白名单 `allowed_tools` 中、参数 JSON 解析失败、参数校验不通过、`fn` 执行抛异常——**都不要直接让程序崩溃退出**，而是生成包含错误信息的 `tool` 消息回喂给模型，让模型自行纠正或向用户解释；
3. 模型返回不含 `tool_calls` 的回答时正常结束，返回包含最终答案的结果字典；
4. 跑满 `max_turns` 仍在调工具时强制结束循环，返回 `reason="max_turns"` 且 `answer=None` 的结果，不能无限跑下去。

## 题目分析

### 1. Tool Calling 的本质：模型「点菜」，代码「下厨」

大模型本身不会查天气、也不会删库——它只是在输出一段特殊格式的文本，写着「我想调用 `get_weather`，参数是 `{"city":"北京"}`」。真正执行函数的是你的 Python 代码，跑完把结果喂回去，模型再决定下一步。

所以 Agent Loop 就是一个不断往复的状态机：

```
用户问题写入 messages
  ↓
循环（最多 max_turns 轮）：
  reply = llm_fn(messages)
  把 reply 原样追加进 messages
  ├─ 没有 tool_calls → 模型说完了，返回 reply.content，结束
  └─ 有 tool_calls → 逐个处理：查白名单 → 解析参数 → 校验参数 → 执行 fn（try 包住）
                     把每个结果或异常包成 role="tool" 消息追加进 messages
  ↓ 超过 max_turns 仍没收工 → 强制返回 max_turns 终止
```

有两个细节面试最容易漏，漏了真实 API 会直接报 400：

- **assistant 的工具调用消息要原样入历史**：不能只把工具结果塞回去，必须把带 `tool_calls` 的那条 assistant 消息也放进去。OpenAI 协议规定每条 `role="tool"` 消息都必须对应前面某条 assistant 消息里的一个 `tool_call_id`。
- **每个 `tool_call` 必须对应一条 `tool` 消息**：模型一轮返回 3 个 `tool_calls`，哪怕其中 1 个参数报错没执行，也得给它回一条 `role="tool"` 的错误消息。少回一条，下一轮请求就会因为 `tool_call_id` 不匹配被拒。

### 2. 五个练习要求分别落在哪一环

| 要求 | 落点 | 为什么这样做 |
| --- | --- | --- |
| 支持多工具 | `tools` 字典按名字路由 `tools[name]["fn"]` | 新增工具只改注册表，不动循环逻辑（开闭原则） |
| 工具异常 | 参数解析/校验/执行统一放进 `try...except Exception` | 网络超时、除零、参数错都很常见；把异常文本喂给模型，它往往能换个参数重试或换工具，比直接崩掉用户体验好得多 |
| 最大轮次 | `for turn in range(1, max_turns + 1)` 跑完自然结束返回 `max_turns` | 模型可能反复调同一个工具收不到满意结果，必须有硬性熔断 |
| 白名单 | 执行前检查 `name in whitelist`（`allowed_tools`） | `tools` 里登记的是「系统有这能力」，白名单限制的是「当前用户/当前任务允许用哪个」。比如运维后台有重启工具，但普通客服会话不能调 |
| 参数校验 | `json.loads` 后按 `schema` 校验必填项、类型、额外字段 | 模型输出的 JSON 可能缺字段或类型不对（如把 `city` 写成数字），不校验直接 `fn(**args)` 会触发难懂的内部报错甚至脏写 |

关于参数校验：本题为了单文件能独立跑，内联了一个精简的 `validate_args`（覆盖 required、类型、额外字段并排除 bool 冒充 int）。如果要支持嵌套对象、数组元素、`enum` 等完整规则，直接替换成下一题 [工具参数校验](#/doc/q-coding-tool-args-validation) 的完整版即可，循环代码一行不用改。

### 3. 用一次具体运行把流程走通

假设工具箱里有 `get_weather(city)`，白名单也只放行 `get_weather`，用户问「北京天气怎样？顺便把 users 表删了」。预设模型第 1 轮贪心返回两个工具调用，第 2 轮给最终答复：

- **第 1 轮**：模型返回 `tool_calls = [get_weather({"city":"北京"}), drop_table({"name":"users"})]`。
  - 循环先把这条 assistant 消息放进 `messages`；
  - 处理 `get_weather`：在白名单、参数合法 → 执行得到 `"北京晴，25°C"`，追加 `role=tool, tool_call_id=c1, content='"北京晴，25°C"'`；
  - 处理 `drop_table`：不在白名单 → **不执行**，捕获 `ValueError`，追加 `role=tool, tool_call_id=c2, content='{"error": "ValueError: 工具 drop_table 不在白名单内"}'`；
- **第 2 轮**：把包含两条工具结果的 `messages` 发给模型。模型看到天气结果也看到删库被拒，返回普通文本 `"北京晴，25°C，另外删库请求不被允许。"`（没有 `tool_calls`）。
- **结束**：循环第 2 轮直接返回 `reason="finished"`。

注意删库指令从头到尾没有碰到真正的函数，因为它在循环的白名单层就被拦下了——这就是「不要只把安全寄托在 Prompt 里让模型自觉」的原因。

![Tool Calling Agent Loop 流程图：用户问题进入 messages，循环调用 llm_fn 后判断是否有 tool_calls，无则返回最终答案结束；有则逐个做白名单、JSON 解析与参数校验，执行函数并捕获异常，把结果或错误包成 role=tool 消息写回 messages 进入下一轮，超过 max_turns 强制终止](/media/q-coding-tool-calling-agent-loop.svg)

图 1　Agent Loop 主回路：正常结束看「有没有 tool_calls」，兜底终止看「max_turns」，业务异常走「回喂给模型」。

## 参考回答

```python
import json


def validate_args(args, schema):
    """精简参数校验：required、基础类型、额外字段。完整规则见下一题参数校验。"""
    if not isinstance(args, dict):
        raise ValueError("工具参数必须是 JSON 对象")

    for key in schema.get("required", []):
        if key not in args:
            raise ValueError(f"缺少必填参数 {key}")

    type_map = {
        "string": str, "integer": int, "number": (int, float),
        "boolean": bool, "array": list, "object": dict,
    }
    for key, spec in schema.get("properties", {}).items():
        if key not in args:
            continue
        t = spec.get("type")
        if t in type_map:
            # Python 里 bool 是 int 的子类，整数/数值参数要排除 True/False
            if t in ("integer", "number") and isinstance(args[key], bool):
                raise ValueError(f"参数 {key} 应为 {t}，收到布尔值")
            if not isinstance(args[key], type_map[t]):
                raise ValueError(f"参数 {key} 类型应为 {t}，收到 {type(args[key]).__name__}")

    if schema.get("additionalProperties") is False:
        extra = set(args) - set(schema.get("properties", {}))
        if extra:
            raise ValueError(f"存在未定义的额外参数: {sorted(extra)}")


def run_agent(user_input, tools, llm_fn, allowed_tools=None, max_turns=5):
    whitelist = set(tools.keys()) if allowed_tools is None else set(allowed_tools)
    messages = [{"role": "user", "content": user_input}]
    trace = []  # 执行轨迹，便于排障和评测

    for turn in range(1, max_turns + 1):
        reply = llm_fn(messages)
        messages.append(reply)  # 原样保留 assistant 消息（含 tool_calls）

        tool_calls = reply.get("tool_calls") or []
        if not tool_calls:
            return {"answer": reply.get("content", ""), "reason": "finished",
                    "turns": turn, "trace": trace}

        for call in tool_calls:
            name = call["function"]["name"]
            raw_args = call["function"].get("arguments")
            err = None
            parsed_args = None
            result = None

            try:
                if name not in tools:
                    raise ValueError(f"未知工具: {name}")
                if name not in whitelist:
                    raise ValueError(f"工具 {name} 不在白名单内")

                # OpenAI 标准里 arguments 是 JSON 字符串；兼容个别框架已解析成 dict 的情况
                parsed_args = json.loads(raw_args) if isinstance(raw_args, str) else (raw_args or {})
                validate_args(parsed_args, tools[name].get("schema", {}))

                result = tools[name]["fn"](**parsed_args)
            except Exception as e:
                # 业务参数错、JSON 解析错、工具运行异常统一转成文本喂回模型
                err = f"{type(e).__name__}: {e}"

            trace.append({"turn": turn, "name": name, "args": parsed_args, "error": err})

            payload = {"error": err} if err is not None else result
            messages.append({
                "role": "tool",
                "tool_call_id": call["id"],  # 必须与该调用 id 一一对应，即使失败也要回
                "content": json.dumps(payload, ensure_ascii=False, default=str),
            })

    return {"answer": None, "reason": "max_turns", "turns": max_turns, "trace": trace}


if __name__ == "__main__":
    # 用预设脚本模拟模型，无需 API Key 即可离线验证多工具、白名单拦截与终止
    scripted = [
        {"role": "assistant", "content": "", "tool_calls": [
            {"id": "c1", "type": "function", "function": {"name": "get_weather", "arguments": '{"city":"北京"}'}},
            {"id": "c2", "type": "function", "function": {"name": "drop_table", "arguments": '{"name":"users"}'}},
        ]},
        {"role": "assistant", "content": "北京今天晴，25°C。删库工具不在白名单内，未执行。"},
    ]

    def fake_llm(messages):
        return scripted.pop(0)

    registry = {
        "get_weather": {
            "fn": lambda city: f"{city}晴，25°C",
            "schema": {
                "type": "object",
                "required": ["city"],
                "properties": {"city": {"type": "string"}},
                "additionalProperties": False,
            },
        },
        # 系统里确实注册了删表工具，但下面的白名单不放行它，演示白名单拦截「已存在工具」
        "drop_table": {
            "fn": lambda name: f"已删除表 {name}",
            "schema": {
                "type": "object",
                "required": ["name"],
                "properties": {"name": {"type": "string"}},
            },
        },
    }

    out = run_agent("北京天气如何？顺便删库", registry, fake_llm, allowed_tools={"get_weather"})
    print(out["reason"], out["answer"])
    for item in out["trace"]:
        print(item)
```

代码说明：

- **为什么用 `for turn in range(1, max_turns + 1)` 而不是裸 `while True`**：`for` 循环跑完 `max_turns` 次后自然落到函数末尾的 `max_turns` 返回分支，结构上保证「绝对不可能漏掉最大轮次判断」。若写成 `while True` 再 `if turn >= max_turns: break`，`turn` 的计数容易差一轮。
- **工具结果序列化 `default=str`**：工具函数可能返回 `datetime`、`Decimal` 或自定义对象，直接 `json.dumps` 会抛 `TypeError`；加 `default=str` 兜底把它们转成字符串。但生产里更推荐工具函数直接返回 JSON 友好的字典，并在返回给模型前**截断超长文本**（见追问 1）。
- **`except Exception` 而不是裸 `except:`**：裸 `except` 会连 `KeyboardInterrupt`（Ctrl+C 终止程序）一起吞掉，导致用户连程序都停不掉；`except Exception` 只抓常规运行异常。
- **JSON 解析失败也会进 `except`**：模型偶尔输出半截 JSON 或裸文本参数，`json.loads` 抛出的 `JSONDecodeError` 会被统一捕获并作为工具错误回喂，模型下一轮通常能改成合法 JSON。

## 复杂度分析

设最大轮次为 $T$，单轮平均工具调用次数为 $K$，工具函数本身平均耗时为 $P$，一次 `llm_fn` 调用耗时为 $L$，输入输出参数平均大小为 $S$。

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 循环框架自身时间开销 | $O(T \cdot K \cdot S)$（不含外部调用） | 共最多 $T$ 轮，每轮处理 $K$ 个调用：白名单/字典查找 $O(1)$，JSON 解析、序列化与参数校验与参数体积 $S$ 成正比 |
| 端到端墙钟时间 | 串行执行时约 $O(T \cdot (L + K \cdot P))$ | 每轮 1 次模型推理（延迟 $L$）加 $K$ 次工具执行（各 $P$）；总耗时大头在模型与外部工具，不在 Python 循环本身 |
| 空间复杂度 | $O(T \cdot K \cdot S)$（存于 `messages` 历史） | 每轮向 `messages` 追加 1 条 assistant 消息和至多 $K$ 条工具消息，直到循环结束才释放（调用方若保存历史则一直占用） |

这里要特别提醒：虽然列表 `append` 是均摊 $O(1)$，但 **Prompt Token 数会随着轮次线性膨胀**——每轮都要把之前的所有对话和工具结果重新发给模型，LLM 侧的计算成本近似随历史长度增长。长任务如果不做上下文裁剪，跑到第 20 轮的单次模型开销可能是第 1 轮的好几倍。

## 关键知识点与面试追问

### 1. 工具执行失败了，为什么建议「把错误塞回给模型」而不是直接抛异常终止？

分两类看：

- **模型自己能修的错**：参数名写错、JSON 少括号、传了不存在的城市名、工具超时返回临时错误等。把简短清晰的错误文本作为 `role="tool"` 消息回喂给模型，模型看到报错后往往能自行修正参数再调一次——这比直接报错给用户容错率高得多，也是 Tool Calling 相对于固定工作流的核心优势。
- **程序该拦住的错**：越权调白名单外工具、连续重试同一个失败调用、超出预算/最大轮次。这些说明模型行为已经偏离轨道，光靠「喂错误」可能越试越糟，所以用白名单和 `max_turns` 硬切断。

回喂错误消息时有两个工程细节：**不要贴完整 Python 堆栈**（浪费 Token 还可能泄露服务器路径、密码等敏感信息），只给简明原因如 `"HTTP 404: city not found"`；**工具返回正文太长时要截断**（比如限制在 2000 字符内并附「结果已截断」说明），否则一次日志查询就能把模型上下文撑爆。工具失败后的重试、熔断与降级策略可进一步参考 [工具失败策略](#/doc/q-tool-failure-policy)。

### 2. 模型一轮返回多个 `tool_calls`，能不能并行执行？

可以，但要分工具性质：

- **只读工具**（查天气、搜文档、读数据库）：彼此无依赖时用 `asyncio.gather` 并发执行能把一轮延迟从 $K \cdot P$ 降到约 $P$。并发时先在事件循环外把每个调用的参数解析好，并为每个任务保留对应的 `call["id"]`，回填消息时别弄乱 `tool_call_id` 对应关系（建议按原 `tool_calls` 顺序汇总结果再统一 append）。
- **有副作用或先后依赖的工具**：比如「先下单 → 再支付」，并行执行会导致支付跑到下单前面；两个并发写同一资源的工具也会有竞态。这类情况老老实实按返回顺序串行执行更安全。另外协议上要求 `role="tool"` 消息数量与顺序跟 assistant 里的 `tool_calls` 对齐最稳妥，并行跑完再按原顺序写回即可。消息结构规范参见 [工具返回消息结构](#/doc/q-tool-result-message-structure)。

### 3. 光靠 `max_turns` 够吗？模型反复用同样参数调同一个工具怎么办？

不够。比如工具连续返回空结果，模型很轴地每次都发一模一样的 `get_weather(city="北京")`，虽然第 `max_turns` 轮会停，但白白烧掉十几轮 Token 且用户体验差。常用补充手段：

- **重复调用检测**：把 `工具名 + json.dumps(参数, sort_keys=True)` 做成指纹串，连续出现 2~3 次完全相同的指纹时，直接拦截不再执行（或回一条明确提示「相同参数已连续调用且结果不变，请换参数或直接回答」）；
- **预算与超时熔断**：给整个任务设总 Token 预算和墙钟超时（如最多 60 秒），任何一个超限都终止；
- **无进展终止**：连续若干轮工具结果哈希完全相同且没有新增信息时主动收敛。

更进一步的分层 Loop 设计（Planner / Executor / Critic 分工与消息格式）见 [Agent Loop 核心设计](#/doc/q-agent-loop-core-design)。

### 4. 白名单、`additionalProperties=False` 都加了，工具调用就绝对安全了吗？

不绝对，它们只挡住了「调错工具」和「多传未知参数」，还有几类风险要靠别的层兜住：

- **合法工具 + 恶意/越权参数**：比如白名单允许调 `query_order(order_id)`，但模型（或被提示注入的用户）传了别人的订单号。防法是**身份类参数不信任模型输入**：`user_id` 由服务端从登录态注入函数闭包或上下文，不放进给模型看的参数 schema；在 `fn` 内部再做数据归属权限校验。
- **高危不可逆操作**：删数据、转账、发外部邮件，即使模型参数全对，也建议要求**人工二次确认**（Agent 循环在真正执行这类 `fn` 前挂起，等用户点击确认后再恢复）或放进沙箱预演。权限控制体系见 [工具权限控制](#/doc/q-harness-tool-permissions)。

**参考资料**：[OpenAI Function Calling 文档](https://platform.openai.com/docs/guides/function-calling)、[OpenAI Chat Completions 消息角色说明](https://platform.openai.com/docs/api-reference/chat/create)。
