{"id":"q-lc415-add-strings","title":"LeetCode 415：字符串相加","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 415 字符串相加（优先级 A·简单）：双指针从两个字符串末尾同步向前，逐位取数字与 carry 相加，total % 10 记入结果、total // 10 更新进位，最后反转结果；时间 O(max(m,n))、空间 O(max(m,n))。","tags":["手撕算法","LeetCode","LC 415","大数模拟"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 28 题","factStatus":"LeetCode 415 原题，难度简单，题面、示例与约束取自 LeetCode 中文站；参考实现与 zip_longest 替代写法均为纯标准库 Python，已在示例、2000 组随机数据及 10000 位边界上验证（临时运行，未落盘）。","updatedAt":"2026-12-31T08:46:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc415-add-strings`
- **对应原题**：LeetCode 415. 字符串相加（简单）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/add-strings/)｜[英文站](https://leetcode.com/problems/add-strings/)
- **考点**：字符串、模拟、双指针
- **优先级**：A · 简单

### 题目描述

给定两个字符串形式的非负整数 `num1` 和 `num2`，计算它们的和，并同样以字符串形式返回。

不能使用任何内置的 BigInteger 库，也不能直接将输入的字符串转换为整数形式。

约束：

- $1 \le \text{num1.length}, \text{num2.length} \le 10^4$
- `num1` 和 `num2` 只包含数字 `0` 到 `9`
- `num1` 和 `num2` 都不包含任何前导零，除了数字 `0` 本身

**LeetCode 方法名**：`addStrings`，传入字符串 `num1`、`num2`，返回表示两数之和的字符串。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `num1 = "11"`, `num2 = "123"` | `"134"` | 个位 1+3=4，十位 1+2=3，百位补 1 |
| `num1 = "456"`, `num2 = "77"` | `"533"` | 个位和十位都产生进位 |
| `num1 = "0"`, `num2 = "0"` | `"0"` | 两数都是 0，结果仍为 `"0"` |
| `num1 = "999"`, `num2 = "1"` | `"1000"` | 连续进位后结果比原数多一位 |

## 题目分析

手工列竖式就是从最低位开始逐位相加，并把进位带到下一位，代码直接模拟这个过程：

- 用 `i`、`j` 分别指向 `num1`、`num2` 的末尾，`carry` 记录进位，初始为 0。
- 每一轮取当前位数字（某个字符串已经走完就按 0 处理），计算 `total = 数字1 + 数字2 + carry`。
- `total % 10` 是当前位的结果，追加到列表；`total // 10` 成为新的 `carry`。
- 两个字符串都走完且 `carry` 为 0 时结束；因为结果是从低位往高位收集的，最后要反转再拼接成字符串。

循环条件必须写成 `while i >= 0 or j >= 0 or carry`：前两项保证两个数长度不同时，长数的剩余高位不会被漏掉；`carry` 保证像 `"999" + "1"` 这种最高位再次进位的情况能在最后补上一位 `1`。

以 `"456" + "77"` 为例：个位 `6 + 7 = 13`，写 `3`、进位 `1`；十位 `5 + 7 + 1 = 13`，写 `3`、进位 `1`；百位 `4 + 0 + 1 = 5`，写 `5`、进位 `0`。收集到的结果是 `3、3、5`，反转后得到 `"533"`。

![LC 415 字符串相加竖式示意：456 加 77 从个位到百位逐列计算，个位和十位各产生进位 1，最终结果为 533](/media/q-lc415-add-strings.svg)

图 1　`"456" + "77"` 的逐位计算过程。蓝色是 `num1`，橙色是 `num2`，绿色是结果；每一列的 `carry` 来自右侧低位。

代码中 `int(num1[i])` 只转换**单个数字字符**，并不是把整个输入字符串转成整数，符合题意。如果不想调用 `int`，也可以用 `ord(num1[i]) - ord('0')` 取数字。

## 参考回答

```python
def add_strings(num1, num2):
    i, j = len(num1) - 1, len(num2) - 1
    carry = 0
    digits = []

    while i >= 0 or j >= 0 or carry:
        total = carry
        if i >= 0:
            total += int(num1[i])
            i -= 1
        if j >= 0:
            total += int(num2[j])
            j -= 1
        digits.append(str(total % 10))
        carry = total // 10

    return "".join(reversed(digits))
```

提交 LeetCode 时把函数名改成 `addStrings` 即可。

### 另一种解法：用 `zip_longest` 对齐两个字符串

`itertools.zip_longest` 可以在较短字符串耗尽后自动补 `"0"`，省去两个下标的边界判断；数字用 `ord` 计算，最后单独处理残留进位。本质仍是逐位模拟。

```python
from itertools import zip_longest


def add_strings(num1, num2):
    carry = 0
    digits = []

    for a, b in zip_longest(reversed(num1), reversed(num2), fillvalue="0"):
        total = ord(a) - ord("0") + ord(b) - ord("0") + carry
        digits.append(str(total % 10))
        carry = total // 10

    if carry:
        digits.append(str(carry))
    return "".join(reversed(digits))
```

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(\max(m, n))$ | 每轮至少消耗一个字符，循环最多执行 $\max(m, n) + 1$ 轮，每轮只做常数次加减与取模 |
| 空间 | $O(\max(m, n))$ | 结果列表最多保存 $\max(m, n) + 1$ 位数字，最终拼接的返回字符串也是同量级 |

其中 $m$、$n$ 分别为 `num1`、`num2` 的长度。字符串反转迭代器不复制原字符串，额外空间主要来自结果列表。

## 关键知识点与面试追问

### 1. 为什么不能直接 `int(num1) + int(num2)`？

除了题目明确禁止使用大整数转换外，实际工程中也有硬性限制：Python 3.11 起默认限制整数字符串转换最多 4300 位（`sys.set_int_max_str_digits`），而本题长度上限是 $10^4$，直接 `int(num1)` 会抛出 `ValueError`。用字符串逐位模拟不受位数限制，也是大数运算的基本写法。

### 2. 进位最大是多少？结果最多有几位？

两个数字每一位最大是 `9`，加上低位进位最大是 `9 + 9 + 1 = 19`，所以 `carry` 只可能是 `0` 或 `1`。结果长度最多为 $\max(m, n) + 1$，多出的一位只会是最高位的 `1`。

### 3. 如果输入带前导零或要支持负数，怎么扩展？

带前导零时逐位相加本身不受影响，但最后反转后可能得到 `"000"` 这类结果，需要去掉多余前导零并保留单独的 `"0"`。支持负数时，先判断符号，再比较绝对值大小，用较大绝对值减去较小绝对值，最后补上符号；加法和减法可以复用同一套逐位循环，只是进位换成借位。

**参考资料**：[LeetCode 415. 字符串相加](https://leetcode.cn/problems/add-strings/)。
