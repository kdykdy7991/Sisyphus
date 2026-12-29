{"id":"q-coding-tool-args-validation","title":"如何实现工具调用参数校验？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 JSON Schema 工具参数校验器：递归检查 required 必填字段、type 基础与联合类型（特别排除 bool 冒充 int）、additionalProperties=False 拒绝额外字段，并支持嵌套 properties、数组 items 与 enum；报错带 $ 开头的字段路径，附 Python 类型陷阱、自动类型转换取舍与生产 jsonschema 方案。","tags":["手撕算法","AI 工程","JSON Schema","参数类型"],"related":["q-coding-tool-calling-agent-loop","q-harness-tool-permissions","q-agent-tool-calling-optimization"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 66 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（校验 required、类型、额外字段，拒绝非法参数）取自原题面；实现依据为 JSON Schema 规范与 python-jsonschema 官方文档，纯 Python 手写版覆盖常用子集。","updatedAt":"2026-12-29T05:35:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-tool-args-validation`
- **对应原题**：无，工程实现题
- **考点**：JSON Schema、参数类型
- **优先级**：S
- **练习要求**：校验 required、类型、额外字段，拒绝非法参数
- **相关资料**：[python-jsonschema 官方 validate 文档](https://python-jsonschema.readthedocs.io/en/stable/validate/)

### 题目描述

实现 `validate_args(value, schema, path="$")` 函数：根据 JSON Schema 规则校验工具入参 `value`（通常是一个字典），合法时原样返回 `value`，不合法时抛出 `ValueError` 并在错误消息里指明出问题的字段路径。

必须支持的关键字：

- `type`：字符串类型（`"object"`、`"array"`、`"string"`、`"integer"`、`"number"`、`"boolean"`、`"null"`）或类型列表（如 `["string", "null"]` 表示可空字段）；
- `required`：对象必须包含的字段名列表，缺失即报错；
- `properties`：对象各字段的子 Schema，递归校验嵌套字段；
- `additionalProperties`：显式设为 `False` 时拒绝 `properties` 之外的任何字段；
- 加分项（很好写）：`items` 校验数组元素类型、`enum` 限制取值范围。

**示例 Schema 与期望行为**：工具 `search_orders` 的 Schema 如下：

```python
schema = {
    "type": "object",
    "properties": {
        "user_id": {"type": "integer"},
        "status": {"type": "string", "enum": ["paid", "refunded"]},
        "tags": {"type": "array", "items": {"type": "string"}},
        "coupon_code": {"type": ["string", "null"]},
    },
    "required": ["user_id"],
    "additionalProperties": False,
}
```

| 输入 `value` | 期望结果 | 原因 |
| --- | --- | --- |
| `{"user_id": 12, "status": "paid", "tags": ["vip"]}` | 通过，原样返回 | 所有字段合法 |
| `{"user_id": 12, "coupon_code": None}` | 通过 | `coupon_code` 声明了可空 `["string", "null"]` |
| `{}` | 抛 `ValueError`，含 `$` 和 `user_id` | 缺必填字段 `user_id` |
| `{"user_id": True}` | 抛 `ValueError`，含 `$.user_id` | **`True` 不能当整数用** |
| `{"user_id": "12"}` | 抛 `ValueError` | 字符串 `"12"` 不等于整数 `12` |
| `{"user_id": 12, "is_admin": True}` | 抛 `ValueError`，含 `is_admin` | `additionalProperties=False`，多传了未定义字段 |
| `{"user_id": 12, "tags": ["ok", 3]}` | 抛 `ValueError`，含 `$.tags[1]` | 数组第 2 个元素不是字符串 |

## 题目分析

### 1. 为什么模型给的参数不能「拿来直接 `fn(**args)`」

函数调用（Tool Calling）的参数是语言模型按概率一个一个 Token 采样出来的，不像前端表单经过编译器或强类型约束。模型常见的翻车方式有：

- 漏传必填字段，或者给可选字段传了 `null` 但你代码里直接调 `.strip()`；
- 把数字写成字符串 `"12"`，或者布尔值 `"true"` 写成字符串；
- 「自由发挥」多塞一个 Schema 里根本没有的参数名（比如幻觉出 `is_admin=True`、`format="pdf"`）。

直接 `fn(**args)` 的后果轻则抛 `TypeError: unexpected keyword argument`，重则把错误参数带进数据库更新语句。**在执行函数之前立一道校验闸门**，不合格就把清晰的错误原因退回给模型让它重发。

### 2. Python 特有的天坑：`bool` 是 `int` 的子类

本题最大的隐藏考点在 `type` 检查。很多候选人写整数校验就一句 `isinstance(value, int)`，结果 `{"user_id": True}` 顺利通关——因为在 Python 里 `bool` 继承自 `int`：

```python
isinstance(True, int)        # True！
isinstance(True, (int, float))  # True！
True + 1                     # 2
```

JSON 规范里 `true` 和 `1` 是两种完全不同的类型，所以手写 JSON Schema 类型表时必须专门把布尔值从 `integer` 和 `number` 里踢出去。各类型对应的 Python 判断写法如下：

| JSON Schema 类型 | 正确判断 | 为什么不用裸 `isinstance` |
| --- | --- | --- |
| `object` | `isinstance(v, dict)` | — |
| `array` | `isinstance(v, list)` | — |
| `string` | `isinstance(v, str)` | — |
| `boolean` | `isinstance(v, bool)` | — |
| `null` | `v is None` | JSON 的 `null` 对应 Python `None` |
| `integer` | `isinstance(v, int) and not isinstance(v, bool)` | 防止 `True`/`False` 冒充整数 |
| `number` | `isinstance(v, (int, float)) and not isinstance(v, bool)` | 同理，`True` 不是浮点/数值 |

`type` 的值还可能是一个列表（如 `["string", "null"]`），意思是「命中其中任意一种类型即可」，用 `any(...)` 判断就行。

### 3. `required` 和额外字段的执行顺序

拿到一个对象（`dict`）后按固定三步走，顺序建议别乱：

1. **先查 `required`**：先确认必填项在不在 `value` 里。注意只要键存在即可，值是不是 `None` 交给 `type` 去判断（这样 `null` 是否合法由字段自己的 `type` 决定，职责清晰）。
2. **再查 `additionalProperties`**：如果显式为 `False`，算出 `set(value) - set(properties)` 差集，非空就报错并列出多余字段名。注意一个规范细节：**JSON Schema 官方默认 `additionalProperties` 是允许（True）的**，只有显式写 `False` 才禁止额外字段；但给工具写 Schema 时强烈建议显式写 `False`，能把模型幻觉多出来的参数当场拦下（安全原因见追问 4）。
3. **最后递归查 `properties`**：只遍历「`value` 里实际存在、且在 `properties` 里有定义」的键去递归。不要遍历 `properties` 的键去取 `value[key]`——可选字段没传时 `value[key]` 会 `KeyError`（用 `if key not in value: continue` 跳过）。

递归时用 `path` 参数记录当前位置，形如 `$.user_id`、`$.tags[1]`，出错时一眼就能定位到嵌套结构的哪一层。

![参数校验三道闸门：输入参数依次经过 required 必填检查、type 类型检查（高亮 bool 不算 integer）与 additionalProperties 额外字段拒绝，并递归进入子属性与数组元素；全部通过才进入 fn(**args) 执行，任一不通过抛出带路径的 ValueError](/media/q-coding-tool-args-validation.svg)

图 1　参数校验三道闸门：按 `required → additionalProperties → properties/items 递归` 检查，`type` 判断时严防 `bool` 冒充 `int`。

## 参考回答

```python
def check_type(value, t):
    if t == "object":
        return isinstance(value, dict)
    if t == "array":
        return isinstance(value, list)
    if t == "string":
        return isinstance(value, str)
    if t == "boolean":
        return isinstance(value, bool)
    if t == "null":
        return value is None
    if t == "integer":
        # Python 中 bool 是 int 子类，必须排除
        return isinstance(value, int) and not isinstance(value, bool)
    if t == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    return True  # 未在子集内的类型名不在此拦截


def validate_args(value, schema, path="$"):
    """校验 JSON 数据是否符合 Schema，通过返回原值，失败抛 ValueError。"""
    t = schema.get("type")
    if t is not None:
        types = t if isinstance(t, list) else [t]
        if not any(check_type(value, item_t) for item_t in types):
            raise ValueError(f"{path}: 类型应为 {t}，实际为 {type(value).__name__}")

    if "enum" in schema and value not in schema["enum"]:
        raise ValueError(f"{path}: 取值 {value!r} 不在允许的枚举 {schema['enum']} 内")

    if isinstance(value, dict):
        props = schema.get("properties", {})

        for key in schema.get("required", []):
            if key not in value:
                raise ValueError(f"{path}: 缺少必填字段 '{key}'")

        # JSON Schema 规范默认允许额外字段，只有显式 False 才拒绝
        if schema.get("additionalProperties") is False:
            extra = sorted(set(value) - set(props))
            if extra:
                raise ValueError(f"{path}: 存在额外字段 {extra}（不允许）")

        for key, sub_val in value.items():
            if key in props:
                validate_args(sub_val, props[key], f"{path}.{key}")

    if isinstance(value, list) and "items" in schema:
        for i, item in enumerate(value):
            validate_args(item, schema["items"], f"{path}[{i}]")

    return value
```

几个好记的检查点：

- **对象递归只遍历 `value.items()`**：用 `if key in props` 过滤，没传的选填字段不会被碰；传了但不在 `props` 里的字段，已经在前面 `additionalProperties` 一步判过生死（要么允许不管，要么已报错）。
- **数组用 `f"{path}[{i}]"` 拼路径**：报错直接给出 `$.tags[1]`，调用方或模型都能立刻知道是 `tags` 的第 2 个元素出问题。
- **`enum` 和 `type` 的先后**：先查 `type` 再查 `enum`，比如 `enum` 写了 `["paid", "refunded"]`，传数字 `3` 时优先报「类型不符」而不是让人困惑的「不在枚举列表」。

## 复杂度分析

设参数 JSON 里所有值节点（字段、数组元素、标量）总数为 $N$，递归最大深度为 $D$。

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间复杂度 | $O(N \cdot P)$ | 每个节点做一次常数次 `type` 判断和字典查找；`required` 遍历开销正比于该层 `required` 声明的字段数（记均值为 $P$，通常很小），`additionalProperties` 做 `set` 差集与当前层字段数成正比，整体随参数规模线性增长 |
| 空间复杂度 | $O(D)$ 额外栈空间 | 不新建中间数据结构（`extra` 列表大小至多为单对象多余字段数），主要空间消耗在递归调用栈深度，正常 JSON 入参 $D$ 很小（几层） |

## 关键知识点与面试追问

### 1. 模型把整数传成了字符串 `"12"`，要不要在代码里自动强转成 `12`？

两种流派，面试时说出取舍比只选一边更分高：

- **默认严格拒绝（推荐作为基线）**：JSON Schema 的意义就是明确契约，`"12"` 就是字符串不是整数。拒绝并把 `"$.user_id: 类型应为 integer，实际为 str"` 喂回模型，模型下一轮基本都会改成 `12`（可配合本专题的 [Agent Loop](#/doc/q-coding-tool-calling-agent-loop) 自动回喂）。显式失败比悄悄猜对用户的意图更安全。
- **需要宽松兼容时的安全做法**：只针对 Schema 明确标了 `integer`/`number` 且值是合法数字格式（如正则 `^-?\d+$`）的字段做显式转换，**转换完再跑一遍 `validate_args`**；绝不使用 `eval` 处理输入。对 `"true"`/`"false"` 字符串转布尔值也要写明映射表，别用 `bool("false")`（非空字符串在 Python 里 `bool(...)` 全是 `True`，又一个坑）。

### 2. 手写版和 `jsonschema` / `pydantic` 怎么选？生产用什么？

手写版的价值是**理解规则原理、应对笔试手撕和无第三方依赖环境**；它只实现了 JSON Schema 的一个子集，不支持 `oneOf`/`anyOf`、正则 `pattern`、`format`（邮箱/日期）、数值范围 `minimum/maximum` 等完整规范。

生产环境直接用成熟库（[官方 validate 文档](https://python-jsonschema.readthedocs.io/en/stable/validate/)）：

```python
import jsonschema

try:
    jsonschema.validate(instance=args, schema=tool_schema)
except jsonschema.ValidationError as e:
    # absolute_path 是路径片段元组，如 ('tags', 1)
    loc = ".".join(str(p) for p in e.absolute_path)
    msg = f"{loc}: {e.message}"  # 可直接作为 tool 消息回喂给模型
```

如果技术栈已经是 FastAPI / 深度使用 **Pydantic**，也可以用 Pydantic 的模型类或 `TypeAdapter` 同时完成「类型转换 + 校验」（默认会把 `"12"` 转成 `12`，想严格就配置 `strict=True`）。无论用哪个，都建议在 Schema 里声明 `"additionalProperties": False`（Pydantic 对应 `model_config = ConfigDict(extra='forbid')`）。

### 3. 校验失败抛出的错误信息，应该原样暴露给前端用户还是喂给模型？

区分受众：

- **给模型看（最常见路径）**：给精简、可行动的提示，格式为 `字段路径 + 期望类型/约束 + 实际收到什么`，如 `$.user_id: 类型应为 integer，实际为 str`，模型据此改参数即可；**不要给 Python 异常堆栈或内部代码行号**（泄露实现细节还浪费 Token）。
- **给终端用户看**：用户根本看不懂 `additionalProperties` 是什么。应该由 Agent 转成自然语言（如「查询订单需要正确的用户编号，请确认后重试」），或者由 Agent 自行修复后只把最终结果呈现给用户。
- **防无限自我修正**：「校验失败 → 回喂 → 再错」也是循环，必须挂在 Agent Loop 的 `max_turns` 或专门的「最大重试次数」（如同一个工具连续失败 3 次就停止重试）之下。

### 4. 为什么 `additionalProperties=False` 是安全防线，而不只是个代码洁癖？真正的权限隔离靠什么？

后端写工具函数常图省事直接接收字典展开，例如 `UserProfile.objects.filter(user_id=...).update(**args)` 或者 ORM 的批量赋值（Mass Assignment）。如果模型（或用户通过提示注入操控模型）往参数里塞了 Schema 没写但 ORM 认识的字段——比如 `role="admin"`、`is_verified=True`、`price=0.01`——少了 `additionalProperties=False` 就可能直接改掉敏感列。禁止额外字段相当于给函数入参划了**字段级白名单**。

但更深一层的越权防不住：比如 `query_order` 的参数 Schema 里合法地有 `user_id` 字段，攻击者让模型传**别人的** `user_id=999`，字段类型完全合法、也不是额外字段，照样能查到别人订单。所以身份类参数的正确姿势是：

- **不把身份标识交给模型传**：从给模型看的工具 Schema 里**删掉** `user_id`、`tenant_id` 这类字段，改由 Agent Loop 在执行 `fn` 时从服务端会话上下文注入（例如 `fn(session_user_id, **args)`）；
- **函数内部强制归属校验**：SQL 查询条件强制带上 `WHERE user_id = 当前登录用户`，把模型传来的业务 ID（如订单号）只当业务查询条件而非身份凭证。

这类权限隔离配合 [工具权限控制](#/doc/q-harness-tool-permissions) 和 [Agent 工具调用优化](#/doc/q-agent-tool-calling-optimization) 一起构成完整防线。
