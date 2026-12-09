{"id":"q-interview-exam26-13","title":"如何实现确定性的 JSON 规范化？递归排序对象键、保持数组顺序，并明确非法输入、重复键和非有限数字的处理规则。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"用 Python 标准库排序和紧凑输出，在解析时拒绝重复键、非标准数字和浮点溢出，整批失败时统一报错。","tags":["算法","JSON","序列化","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:11:26.462Z","source":"《26_英伟达Agent测试开发》笔试回忆版，原条目 exam26-13。","factStatus":"原资料注明有 AI 辅助还原。拒绝重复键是本文为明确题意选定的规则，其他输入输出约束沿用题设。"}

## 题目信息

给定 JSON 字符串列表 `records`，逐条解析，再输出紧凑格式。每层**对象的键**都要排序，输入记录和**数组里的元素**都按原来的顺序保留。任意一条失败就抛出 `ValueError("invalid JSON record")`。原题明确拒绝 `NaN`、`Infinity`、`-Infinity`，以及 `1e400` 这种写法合法、转成 Python 浮点数却会溢出的值。重复键这题没规定怎么处理，我会先声明**同一个对象内出现重复键就拒绝**，避免悄悄丢数据。

## 参考回答

**我会先把字符串读成 JSON，再让标准库排键。** 比如读到对象 `{"b": 2, "a": 1}`，输出时把 a 放前面。要是读到数组 `[2, 1]`，它还得是 `[2, 1]`。用 `sort_keys=True` 就能让每一层对象都排好，`separators=(",", ":")` 会去掉分隔符旁边的空格。字符串值里的空格照常保留，比如 `"a b"` 仍然有一个空格。

真正要小心的是读入那一步。我得在对象转成字典**之前**查重复键，否则两份 `"x"` 已经合成一个，后面就看不出来了。数字也要分开查。`NaN` 这类标记交给 `parse_constant` 拒绝，`1e400` 会走到 `parse_float`，所以还要检查转换结果。

```python
import json
import math


def canonicalizeJsonRecords(records):
    def unique_object(pairs):
        obj = {}
        for key, value in pairs:
            if key in obj:
                raise ValueError("duplicate object key")
            obj[key] = value
        return obj

    def reject_constant(token):
        raise ValueError(f"invalid numeric constant: {token}")

    def finite_float(token):
        value = float(token)
        if not math.isfinite(value):
            raise ValueError("non-finite float")
        return value

    output = []
    try:
        for record in records:
            obj = json.loads(
                record,
                object_pairs_hook=unique_object,
                parse_constant=reject_constant,
                parse_float=finite_float,
            )
            output.append(json.dumps(
                obj, sort_keys=True, separators=(",", ":"),
                ensure_ascii=True, allow_nan=False,
            ))
    except (ValueError, RecursionError) as err:
        raise ValueError("invalid JSON record") from err
    return output
```

## 深入理解

### 拿一条嵌套记录过一遍

下面这个例子里，外层的 a 会移到 z 前面，数组第一项内部的 a 会移到 b 前面。但是数组里对象、2、1 这三项谁也不挪位置。

原记录：

```json
{ "z": [ { "b": 2, "a": "x y" }, 2, 1 ], "a": true }
```

规范化后：

```json
{"a":true,"z":[{"a":"x y","b":2},2,1]}
```

| 输入片段 | 怎么处理 | 为什么 |
| --- | --- | --- |
| `{"a":1,"a":2}` | 拒绝 | 默认转成字典时会保留最后一项 |
| `{"a":1,"\u0061":2}` | 拒绝 | 两个键解码后都是 a，按解码后的键比较 |
| `{"a":{"x":1},"b":{"x":2}}` | 接受 | 两个 x 分属不同对象 |
| `NaN`、`Infinity`、`-Infinity` | 拒绝 | Python 默认认识的扩展标记 |
| `1e400`、`-1e400` | 拒绝 | 数字写法合法，转成浮点数后却不是有限值 |
| `[1,]`、`01`、`{"a":}` | 拒绝 | JSON 语法错误由解析器发现 |

### 为什么写到最后才返回

如果第一条都改好了，第二条才发现不合法，我还是会抛异常，调用者拿不到前面那条的结果。题目要求返回列表，所以我先在函数内部攒好。外层如果要逐行打印，也等函数成功返回再开始。输入已约定是字符串列表。函数沿用当前 Python 运行环境的整数位数和嵌套深度限制，有限浮点数也沿用 Python 的舍入规则。

解析和输出会遍历数据，每个有 `k` 个键的对象排序需要 $O(k\log k)$ 次键比较。长键的比较、数字转换和字符转义会影响实际耗时。内存里同时有当前记录的解析对象和已经攒下的输出字符串。

## 可能追问

- **为什么不直接删空格？** `"a b"` 中的空格是值的一部分，直接删会把数据改成 `"ab"`。
- **只配置 `allow_nan=False` 行不行？** 这是序列化阶段的检查，读入阶段还要识别重复键和浮点溢出。这里在发现问题时就拒绝，写出时再加一层检查。
- **这份输出可以直接拿来做跨语言签名吗？** 本题约定的是 Python 的键排序、数字格式和转义方式。RFC 8785 的 JSON Canonicalization Scheme（JCS）还规定了 UTF-16 键排序和 ECMAScript 数字、字符串序列化。举例说，本题保留 `1` 与 `1.0` 的不同输出，JCS 则有自己的数字表示规则。做签名时要和校验方用同一套规范。

## 来源

- 用户提供的 `26_英伟达Agent测试开发.md:143–166`，原条目 `exam26-13`。原输入为第一行记录数，随后每行一条 JSON。这里实现题目要求的函数。
- [Python 标准库 json](https://docs.python.org/3/library/json.html)，用于核对解析钩子、分隔符和浮点数的处理。
- [RFC 8785 `3.2](https://www.rfc-editor.org/rfc/rfc8785.html#section-3.2)，用于区分本题和跨实现规范。
