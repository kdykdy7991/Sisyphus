{"id":"q-coding-sse-stream-parser","title":"如何实现 SSE 流式响应解析器？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写支持跨 chunk 边界的增量 SSE 解析器与 OpenAI 流式工具参数拼接器：用残片 buffer 按完整行切分并保留末尾半行，正确处理 \\r\\n、空行事件分隔、冒号心跳注释和多行 data；工具调用按 index 归槽拼接 arguments 字符串片段，过滤 [DONE] 哨兵，流结束后一次性 json.loads。","tags":["手撕算法","AI 工程","增量解析","Tool Call 拼接"],"related":["q-mcp-transport-choice","q-coding-tool-calling-agent-loop"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 67 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（处理跨 chunk 边界、事件分隔符与增量工具参数）取自原题面；SSE 行解析规则参照 WHATWG Server-Sent Events 规范，工具增量字段参照 OpenAI 流式输出格式。","updatedAt":"2026-12-29T05:39:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-sse-stream-parser`
- **对应原题**：无，工程实现题
- **考点**：增量解析、Tool Call 拼接
- **优先级**：A
- **练习要求**：处理跨 chunk 边界、事件分隔符与增量工具参数
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/13_streaming_parser.py)

### 题目描述

实现两部分能力（可放在同一个文件里）：

**第一部分：`SSEParser` 类**，处理 SSE（Server-Sent Events）文本流。网络层每次推过来的字符串 `chunk` 长度不固定，可能把一行 JSON 劈开，也可能把两个事件之间的空行分隔符 `\n\n` 劈成两段。

- 提供 `feed(chunk)`：追加一段文本，返回本次新解析出的**完整事件**列表，每个元素是 `(event_name, data_str)` 元组；不够一个完整事件的残片留在内部缓冲区下次接着拼；
- 支持标准 SSE 语法：换行兼容 `\n` 和 `\r\n`（含 `\r` 与 `\n` 分属两个 chunk 的情况）；事件之间用**空行**分隔；`:` 开头的行是注释/心跳，忽略；`data:` 字段是事件数据（同事件多行 `data:` 用 `\n` 拼成一条）；可选的 `event:` 字段指定事件名（默认 `"message"`）；冒号后紧跟的**一个**空格要去掉。

**第二部分：`collect_chat_stream(chunks)` 函数**，把一串网络文本块喂给 `SSEParser`，组装 OpenAI 风格的流式回复：

- 普通文本增量在 JSON 的 `choices[i].delta.content` 里，按顺序拼成一个完整字符串；
- 工具调用在 `choices[i].delta.tool_calls` 里，按 `index` 区分是第几个工具调用：首个片段带 `id`、`function.name` 和空或部分 `arguments`，后续片段只在 `function.arguments` 里给新的字符串碎片，要求**按字符串累加拼接**，全部流收完后一次性 `json.loads` 成字典；
- 遇到非 JSON 的结束哨兵 `data: [DONE]` 要跳过，不能对它调 `json.loads`；`choices[i].finish_reason` 非空时记录下来；
- 返回 `{"content": 完整文本, "tool_calls": [{"id", "name", "arguments": 字典}], "finish_reason": 结束原因}`。

## 题目分析

### 1. 跨 chunk 边界的本质：收到的不是「消息」，是「字节/字符切片」

TCP/HTTP 流式传输只保证你收到的字符**按顺序连起来是完整的响应原文**，从不保证一次 `read()` 刚好对齐一条 SSE 消息。比如服务端发出了：

```text
data: {"a":1}

data: {"a":2}

```

网络层完全可能切成这样三段给你：

- chunk 1：`"data: {\"a\":1}\n"`（第一个 `\n` 来了，第二个 `\n` 还在路上！）
- chunk 2：`"\ndata: {\"a\":2}\n\n"`（注意这次末尾紧跟下一个事件的内容，连起来了）
- 如果贸然对每个 chunk 做 `chunk.split("\n\n")`，chunk 1 里的 `\n\n` 被劈成两半，两个 `\n` 都会漏掉——这就是最典型的 bug。

**核心解法一句话：维护一个残片缓冲区 `self.buf`，只处理「有换行符结尾的完整行」，没换行的尾巴留在缓冲区里等下次拼。**

为什么「按完整行处理」比「在 buffer 里搜 `\n\n`」更好写？因为空行本身就是一行（`line == ""`）。只要把每次 `feed` 里所有以 `\n` 结尾的行都切出来逐行处理，最后剩下没遇到 `\n` 的那段留在 `self.buf`，跨 chunk 问题就自动消失了。

### 2. 逐行状态机：三种行各做什么

缓冲区 `self.buf` 每来一个新 `chunk` 就拼接一次，然后 `lines = self.buf.split("\n")`，最后一段 `lines.pop()` 放回 `self.buf` 当残片。剩下的每个完整行去掉末尾可能带的 `\r`，分三种情况：

| 行类型 | 判断 | 动作 |
| --- | --- | --- |
| **空行** | `line == ""` | **事件边界**：如果 `self.data_lines` 非空，把多行 `data` 用 `"\n"` 拼起来产出事件 `(event_name, data_str)`；然后清空 `data_lines`，`event_name` 重置为默认 `"message"` |
| **注释/心跳** | `line.startswith(":")` | 直接忽略（SSE 规范里以冒号开头的行是注释，网关常用 `: ping` 防连接闲置断开，千万别当 JSON 解析） |
| **普通字段行** | 其他 | `line.partition(":")` 拆出字段名和值；值若以空格开头去掉**一个**空格；`data` 行 append 进 `data_lines`，`event` 行更新 `event_name`（`id`、`retry` 等字段可忽略） |

有两个 SSE 规范细节顺带解释一下，面试说出来很加分：

- **多行 `data:` 拼成一条数据**：同一个事件里写两行 `data: hello` 和 `data: world`，标准规定客户端要用换行符 `\n` 把它们连起来得到 `"hello\nworld"` 作为一整个 `data` 字符串。
- **data 为空不派发**：如果空行到来时 `data_lines` 是空的（比如服务端只发了心跳 `event: ping\n\n` 没发 `data:`），按 SSE 规范不派发事件——否则你会收到一堆 `data_str` 为空串的假事件。

至于 `\r` 和 `\n` 被切在两个 chunk：只要每次切出完整行后把行末尾的一个 `\r` 剥掉（`raw[:-1] if raw.endswith("\r")`），跨 chunk 的 `\r\n` 在第二次拼接后自然变成同一行里的 `\r` 再被剥掉，无需复杂判断。

### 3. 流式 Tool Call：为什么只能拼字符串，不能拼 JSON 对象

OpenAI 流式返回工具调用时，参数 JSON 被拆得很碎，典型序列是：

| 片段序号 | `tool_calls[0]` 里的内容 | `arguments` 累计拼接结果 |
| --- | --- | --- |
| 片段 1 | `index=0, id="call_1", function={"name": "get_weather", "arguments": ""}` | `""` |
| 片段 2 | `index=0, function={"arguments": "{\"city\""}` | `{"city"` |
| 片段 3 | `index=0, function={"arguments": ":\"北京\"}"}` | `{"city":"北京"}` |

三条铁律：

1. **按 `index` 归槽**：模型一轮可能同时调两个工具，它们的片段是**交错推送**的（index=0 一段、index=1 一段、再 index=0 一段）。不能假设工具调用一个接一个串行到达，要用字典以 `index` 为键各攒各的。
2. **只累加 `arguments`，`id` 和 `name` 赋值**：`arguments` 是 JSON 文本的一段段碎片，必须 `+=` 字符串拼接。而 `id` 和 `name` 通常在首片一次给全，写成「见到非空值就赋值」最稳——既能收下首片，又能避免某些兼容服务每片都重复发完整 `name` 时拼成两遍。
3. **流中途绝不 `json.loads`**：片段 2 结束时累计字符串是 `{"city"`，直接解析必炸。一直攒到流结束（或确认该工具参数已收完）再统一 `json.loads`。空 `arguments`（比如无参工具只发了空串）兜底按 `{}` 处理。

此外，`data: [DONE]` 是 OpenAI 发的**字面哨兵字符串，不是 JSON**，一定要在 `json.loads` 之前过滤掉。

![三层结构图：上层为网络推送的不规则 chunk（展示参数 JSON 字符串和事件间空行被跨 chunk 劈开），中层为 SSEParser 残片缓冲区与按完整行状态机产出完整 data 事件并忽略心跳，下层为按 index 归槽的 tool_calls 槽位把 arguments 片段拼成完整 JSON 后一次解析](/media/q-coding-sse-stream-parser.svg)

图 1　流式解析两层分工：下层（SSEParser）只管把跨 chunk 的字符流还原成完整事件，上层只管拼增量字段。

## 参考回答

```python
import json


class SSEParser:
    """增量 SSE 文本解析器：feed(chunk) 返回 [(event_name, data_str), ...]。"""

    def __init__(self):
        self.buf = ""           # 尚未遇到 \n 的残片，留待下次拼接
        self.data_lines = []    # 当前事件的多行 data
        self.event_name = "message"

    def feed(self, chunk):
        self.buf += chunk
        parts = self.buf.split("\n")
        self.buf = parts.pop()  # 最后一段没有 \n 结尾，一定是不完整行

        events = []
        for raw in parts:
            # 去掉 \r\n 里的 \r；即使 \r 和 \n 分属两个 chunk，拼齐后也会在这里去掉
            line = raw[:-1] if raw.endswith("\r") else raw

            if line == "":
                # 空行：一个事件结束。data 为空则按规范不派发
                if self.data_lines:
                    events.append((self.event_name, "\n".join(self.data_lines)))
                self.data_lines = []
                self.event_name = "message"
            elif line.startswith(":"):
                # 注释或心跳行，如 ": ping"
                continue
            else:
                field, sep, value = line.partition(":")
                if not sep:
                    value = ""
                elif value.startswith(" "):
                    value = value[1:]  # 规范只去掉冒号后的一个空格

                if field == "data":
                    self.data_lines.append(value)
                elif field == "event":
                    self.event_name = value
                # id、retry 等字段在本练习中忽略
        return events


def collect_chat_stream(chunks):
    parser = SSEParser()
    content_parts = []
    tool_slots = {}       # index -> {"id", "name", "arguments"}
    finish_reason = None

    for chunk in chunks:
        for _, data_str in parser.feed(chunk):
            text = data_str.strip()
            if not text or text == "[DONE]":
                continue

            payload = json.loads(data_str)
            for choice in payload.get("choices", []):
                if choice.get("finish_reason"):
                    finish_reason = choice["finish_reason"]

                delta = choice.get("delta") or {}
                if delta.get("content"):
                    content_parts.append(delta["content"])

                for tc in delta.get("tool_calls") or []:
                    idx = tc["index"]
                    slot = tool_slots.setdefault(
                        idx, {"id": "", "name": "", "arguments": ""}
                    )
                    # id、name 首片给全，见到非空赋值即可（也防重复发 name 的兼容服务）
                    if tc.get("id"):
                        slot["id"] = tc["id"]
                    fn = tc.get("function") or {}
                    if fn.get("name"):
                        slot["name"] = fn["name"]
                    # arguments 是碎片，必须按字符串追加
                    slot["arguments"] += fn.get("arguments") or ""

    tool_calls = []
    for idx in sorted(tool_slots):
        slot = tool_slots[idx]
        raw = slot["arguments"]
        args = json.loads(raw) if raw.strip() else {}
        tool_calls.append({"id": slot["id"], "name": slot["name"], "arguments": args})

    return {
        "content": "".join(content_parts),
        "tool_calls": tool_calls,
        "finish_reason": finish_reason,
    }


if __name__ == "__main__":
    # 故意把 SSE 报文按 1、7、23、2、50 不等的宽度切片，模拟乱序对齐的网络分包
    raw_sse = (
        ': ping keep-alive\n\n'
        'data: {"choices":[{"index":0,"delta":{"content":"我来"},"finish_reason":null}]}\r\n\r\n'
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"get_weather","arguments":""}}]}}]}\n\n'
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"city\\""}}]}}]}\n\n'
        'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":":\\"北京\\"}"}}]}}]}\n\n'
        'data: {"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}\n\n'
        'data: [DONE]\n\n'
    )
    pieces = []
    i = 0
    widths = [1, 7, 23, 2, 50]
    while i < len(raw_sse):
        w = widths[len(pieces) % len(widths)]
        pieces.append(raw_sse[i:i + w])
        i += w

    result = collect_chat_stream(pieces)
    print(result["content"])
    print(result["tool_calls"])
    print(result["finish_reason"])
```

几个说明：

- **为什么不用 `splitlines()` 切行**：Python 的 `str.splitlines()` 会把 Unicode 行分隔符（如 `\u2028`、`\x85`）也当换行切开，万一 JSON 字符串值里含有这类字符就会被误切断。按 SSE 规范只认 `\n`（及 `\r\n`），自己 `.split("\n")` 最准确。
- **多行 `data` 拼完后再 `json.loads`**：`collect_chat_stream` 里是对 SSEParser 吐出的整条 `data_str` 做 `json.loads`。如果服务端把一个 JSON 拆成同一事件的两行 `data:` 发（少见但合法），SSEParser 已用 `\n` 把它们拼回合法 JSON，上层无感知。
- **尾部残片冲刷**：正常 OpenAI 流最后一个事件 `data: [DONE]\n\n` 末尾有完整空行，缓冲区最终会清空。若上游不规范、最后一个事件缺结尾空行，可以在循环结束后手动调一次 `parser.feed("\n\n")` 强制结算——代价是如果真有一行发了一半没发完也会被当成完整行结算，所以默认不这么做更严谨。

## 复杂度分析

设整个流收到的文本总长度为 $N$ 个字符，单条最长不完整事件/行的长度为 $L$，最终组装出的完整文本和参数总长度为 $R$。

| 部分 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `SSEParser.feed`（单次喂入） | 均摊 $O(\text{本次 chunk 长度} + L)$ | $O(L + \text{当前事件大小})$ | `self.buf += chunk` 和 `split("\n")` 需要扫描当前缓冲区字符；因为不完整残片长度不超过 $L$，每个字符最多作为完整行被处理一次。额外空间主要是残留缓冲区 `self.buf` 和当前事件的 `data_lines` |
| `collect_chat_stream`（全流程） | $O(N + R \cdot k_{\text{拼接}})$，常规视为 $O(N)$ | $O(R)$ | `content_parts` 用列表收集碎片最后 `"".join` 一次完成，避免字符串反复 `+=` 造成平方级复制；工具参数碎片拼接总长度即输出大小 $R$（单个工具参数很长且碎片极碎时，把 `arguments` 也改成列表攒碎片最后 `"".join` 更稳） |

提到 `+=` 顺手说一句 Python 特性：CPython 对「当前唯一引用的字符串变量 `+=`」有原地扩容优化，通常接近线性，但如果字符串被多处引用就会退化成每次复制——面试写列表攒碎片最后 `join` 是任何语言都安全的好习惯。

## 关键知识点与面试追问

### 1. 如果网络层给你的是 `bytes`，汉字刚好被切在两个 chunk 中间怎么办？

这是增量解析的下一层坑。UTF-8 编码下一个汉字占 3 个字节，如果 chunk 1 末尾只有前 2 个字节，直接对 chunk 1 调 `.decode("utf-8")` 会抛 `UnicodeDecodeError`。

正确做法是用标准库 `codecs` 的**增量解码器**包在 `SSEParser` 外面，它会自己记住没凑齐的字节，等下次 `feed` 补全后再输出完整字符：

```python
import codecs

decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
parser = SSEParser()

# 网络收到的是 bytes 片段 byte_chunks
for b_chunk in byte_chunks:
    text_chunk = decoder.decode(b_chunk)  # 不够一个汉字的字节自动留内部
    for event_name, data_str in parser.feed(text_chunk):
        handle(event_name, data_str)
text_chunk = decoder.decode(b"", final=True)  # 流结束时冲刷残留字节
```

一句话总结：**字节层用增量解码器解字符，字符层用行缓冲解事件，JSON 层等完整事件再解析**——三层各自处理自己的边界。

### 2. 能不能在流还没结束时就解析并执行工具参数（边生成边执行）？

不建议直接拿半截参数执行副作用工具，原因有三：

1. **语法上不完整**：`{"city": "北` 根本不是合法 JSON，`json.loads` 必失败。就算用流式 JSON 解析器（partial JSON parser）抽出部分键值对，值也可能只是前缀（比如模型后面还要生成 `"北京"`，你提前拿到 `"北"`）。
2. **必填参数可能还没到**：`city` 到了，`date` 可能在下几个 chunk 才来。参数没齐也没过 `validate_args` 就执行，等于白调或调错。
3. **副作用不可逆**：文本显示错了可以撤回重发，工具调错了（尤其写操作）不能撤回。

正确节奏是：**`arguments` 流式拼接 → 流结束（或该 tool_call 明确结束）→ 一次性 `json.loads` → `validate_args` 参数校验 → 再执行 `fn`**。真正能提升延迟的做法是**工具调用和文本并行**：模型边生成第一段工具参数、你的解析器已经准备好工具连接和权限上下文，等参数一闭合立刻发出请求，而不是等全部工具参数收完再准备环境。用户感知到的文本流式体验则由 `delta.content` 实时推给前端，不受工具解析影响。

### 3. SSE 里冒号后的空格、多行 `data:` 和心跳行有什么容易踩的细节？

- **冒号后只去一个空格**：SSE 规范规定如果字段值以 U+0020 空格开头，去掉第一个空格。所以 `data:hello` 值是 `"hello"`，`data: hello` 值也是 `"hello"`，但 `data:  hello`（两个空格）值是 `" hello"`（保留一个空格）。用 `value.lstrip()` 一把全删在传输前导空格的数据时会把数据改坏——这也是代码里写 `if value.startswith(" "): value = value[1:]` 的原因。
- **行里冒号可能有多个**：JSON 数据里全是冒号（`{"a":1}`），所以必须用 `line.partition(":")` 只从**第一个冒号**切分，不能用 `line.split(":")` 取固定下标。
- **心跳包形式多样**：有的发 `: ping\n\n`（注释行，忽略即可），有的发 `event: ping\ndata: {}\n\n`（自定义事件名，data 是 `{}`）。你的解析器对前者会自然忽略，对后者会在 `event_name` 标出 `"ping"`——上层按 `event` 类型过滤就行，这就是保留 `event_name` 的好处。

### 4. SSE 和 WebSocket 有什么区别？为什么在 MCP 里会看到 SSE？

SSE（Server-Sent Events）跑在普通 HTTP 长响应上，格式固定为 `text/event-stream`，方向是**服务器单向推给客户端**，浏览器或 HTTP 客户端原生易用、穿透防火墙和代理友好、断线重连协议内建 `Last-Event-ID`。WebSocket 则是升级成独立的全双工二进制/文本帧协议，双向互发自由，但服务端推送流式文本用 SSE 已经绰绰有余且更轻。

在 MCP（Model Context Protocol）语境里，2024 版规范采用「HTTP + SSE」双端点传输，后续 Streamable HTTP 改为优先普通 POST 返回 JSON、需要流式时再把响应当 SSE 流升级，本质上传输层流解析用的仍是本文这套 SSE 规则。协议选型细节见 [MCP 传输方式选择](#/doc/q-mcp-transport-choice)。

**参考资料**：[MDN: Server-Sent Events 使用指南](https://developer.mozilla.org/zh-CN/docs/Web/API/Server-sent_events/Using_server-sent_events)、[WHATWG: Server-Sent Events 规范](https://html.spec.whatwg.org/multipage/server-sent-events.html)。
