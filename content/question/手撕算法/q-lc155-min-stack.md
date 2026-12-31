{"id":"q-lc155-min-stack","title":"LeetCode 155：最小栈","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 155 最小栈（A·中等）：数据栈与辅助栈等长同步，辅助栈每层保存当前栈深对应的最小值，push 时压入 min(val, 旧最小值)，pop 同步弹出；push/pop/top/getMin 均 O(1)，空间 O(n)。","tags":["手撕算法","LeetCode","LC 155","数据结构设计"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 47 题","factStatus":"LeetCode 155 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现与单栈元组写法均为纯标准库 Python，已在题目示例与 300 组随机操作序列上对拍验证（未落盘）。","updatedAt":"2026-12-31T09:20:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc155-min-stack`
- **对应原题**：LeetCode 155. 最小栈（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/min-stack/)｜[英文站](https://leetcode.com/problems/min-stack/)
- **考点**：数据结构设计、栈
- **优先级**：A · 中等

### 题目描述

设计一个支持 `push`、`pop`、`top` 操作，并能在**常数时间**内检索到最小元素的栈。

实现 `MinStack` 类：

- `MinStack()`：初始化栈对象；
- `push(val)`：将元素 `val` 推入栈中；
- `pop()`：删除栈顶的元素；
- `top()`：获取栈顶元素；
- `getMin()`：检索栈中的最小元素。

约束：$-2^{31} \le \text{val} \le 2^{31} - 1$；`pop`、`top`、`getMin` 总在非空栈上调用；最多调用 $3 \times 10^4$ 次 `push`、`pop`、`top` 和 `getMin`。

**LeetCode 方法名**：实现类 `MinStack`，包含 `__init__()`、`push(val)`、`pop()`、`top()`、`getMin()` 五个方法。`push`、`pop` 无返回值，`top` 与 `getMin` 返回整数。

输入为操作序列与参数列表，输出为每次调用对应的返回值（`push`/`pop` 对应 `null`）：

| 调用序列 | 输出 | 过程说明 |
| --- | --- | --- |
| `MinStack()` | `null` | 初始化空栈 |
| `push(-2)`、`push(0)`、`push(-3)` | `null`、`null`、`null` | 栈从底到顶为 `[-2, 0, -3]` |
| `getMin()` | `-3` | 当前栈中最小值为 `-3` |
| `pop()` | `null` | 弹出栈顶 `-3` |
| `top()` | `0` | 栈顶变为 `0` |
| `getMin()` | `-2` | 最小值恢复为 `-2` |

## 题目分析

栈的 `push`、`pop`、`top` 本身就是 $O(1)$，难点在于：**最小值会随着 `pop` 变化**。如果只用一个变量记录当前最小值，当最小值被弹出后，无法知道下一个最小值是谁。

关键观察是：**最小值与栈深度一一绑定**。栈中每一个位置（每压入一个元素，栈就多一层）都有一个"从栈底到该层的当前最小值"。把这些值按同样的节奏存进第二个栈，问题就解决了：

- **数据栈 `stack`**：正常保存所有元素；
- **辅助栈 `min_stack`**：第 $i$ 层保存数据栈前 $i$ 层（含第 $i$ 层）的最小值，与数据栈等长；
- `push(val)`：数据栈压入 `val`，辅助栈压入 `min(val, min_stack[-1])`（辅助栈为空时直接压入 `val`）；
- `pop()`：两个栈同时弹出栈顶；
- `top()`：返回数据栈栈顶；
- `getMin()`：返回辅助栈栈顶。

![LC 155 最小栈双栈同步示意：数据栈从栈底到栈顶为 -2、0、-3，辅助栈为 -2、-2、-3，栈顶 -3 即 getMin 结果；pop 后两栈同步弹出，getMin 恢复为 -2](/media/q-lc155-min-stack.svg)

图 1　`push(-2)`、`push(0)`、`push(-3)` 后两栈逐层对应；`pop()` 同步弹出两栈栈顶，`getMin()` 立刻取到恢复后的最小值 `-2`。

以示例为例：`push(-2)` 时数据栈 `[-2]`、辅助栈 `[-2]`；`push(0)` 时 0 比辅助栈顶 -2 大，辅助栈仍压入 `-2`，变为 `[-2, -2]`；`push(-3)` 时 -3 更小，辅助栈压入 `-3`，变为 `[-2, -2, -3]`，`getMin()` 取栈顶得到 `-3`。执行 `pop()` 后两栈同步弹出 -3，数据栈变为 `[-2, 0]`、辅助栈变为 `[-2, -2]`，此时 `top() = 0`、`getMin() = -2`，完全正确。

辅助栈压入的是"到当前层为止的最小值"而不是"只在出现更小值时压入"，好处是两栈严格等长、`push` 和 `pop` 永远一一对应，`getMin` 不需要判断辅助栈是否为空，也不需要在 `pop` 时比较被弹出的值是否等于最小值。代价是辅助栈与数据栈同规模，仍是 $O(n)$ 空间。

## 参考回答

```python
class MinStack:
    def __init__(self):
        self.stack = []        # 数据栈
        self.min_stack = []    # 辅助栈：每层保存当前栈深对应的最小值

    def push(self, val):
        self.stack.append(val)
        if self.min_stack:
            self.min_stack.append(min(val, self.min_stack[-1]))
        else:
            self.min_stack.append(val)

    def pop(self):
        self.stack.pop()
        self.min_stack.pop()

    def top(self):
        return self.stack[-1]

    def getMin(self):
        return self.min_stack[-1]
```

四个操作都只访问列表尾部或做一次比较，为 $O(1)$。提交 LeetCode 时类名与方法名保持题目模板一致。

### 另一种解法：单栈存二元组

也可以只用一个栈，每个元素存成 `(val, cur_min)` 二元组，其中 `cur_min` 是压入该元素后栈内的最小值。`top()` 取栈顶元组的第一个值，`getMin()` 取第二个值，`pop()` 直接弹出整个元组。它省掉了第二个栈对象，逻辑同样清晰，只是每个元素多存了一个引用，内存常数略大。

```python
class MinStack:
    def __init__(self):
        self.stack = []    # 每个元素是 (val, 压入后的当前最小值)

    def push(self, val):
        if self.stack:
            cur_min = min(val, self.stack[-1][1])
        else:
            cur_min = val
        self.stack.append((val, cur_min))

    def pop(self):
        self.stack.pop()

    def top(self):
        return self.stack[-1][0]

    def getMin(self):
        return self.stack[-1][1]
```

## 复杂度分析

| 操作 / 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| `push` | $O(1)$ | 数据栈追加一个元素，辅助栈做一次 `min` 比较后追加 |
| `pop` | $O(1)$ | 两个栈各弹出栈顶一次 |
| `top` | $O(1)$ | 读取数据栈最后一个元素 |
| `getMin` | $O(1)$ | 读取辅助栈最后一个元素 |
| 空间 | $O(n)$ | 数据栈存 $n$ 个元素，辅助栈等长再存 $n$ 个最小值；单栈二元组写法同样为 $O(n)$ |

$n$ 为当前栈中元素个数。辅助栈让"查询最小值"从 $O(n)$ 扫描降为一次栈顶访问，代价是每次入栈多做一次比较、多存一个最小值。

## 关键知识点与面试追问

### 1. 辅助栈能不能只在出现更小值时压入，以节省空间？

可以，这是常见的空间优化写法：`push(val)` 时仅在 `val <= min_stack[-1]` 时才把 `val` 压入辅助栈；`pop()` 时若数据栈弹出的元素正好等于 `min_stack[-1]`，辅助栈才弹出。这样辅助栈长度可以小于数据栈，但每次 `pop` 多了一次比较，且判断条件要写成 `<=` 而不是 `<`——否则连续压入相等最小值（如两次 -3）时，弹出一个 -3 就会把辅助栈里的 -3 也弹掉，导致后续 `getMin` 出错。等长同步法用一点额外空间换取更简单的边界，工程上更不容易写错。

### 2. 差值法（单栈保存 `val - min`）是怎么回事？

栈里只存当前值与旧最小值的差值，同时用一个变量维护最小值：新值更小时，更新最小值并把旧的差值关系反过来编码；`pop` 时通过栈顶差值反推出旧最小值。这样能把空间压到接近单栈，但需要处理数值溢出与恢复公式，可读性差。Python 的整数不会溢出，可以写，但面试中优先给出等长辅助栈或二元组写法，再提差值法作为优化思路即可。

### 3. 如果要求"常数时间取最小值"的队列还成立吗？

不成立。栈的 `pop` 只影响栈顶一层，所以每层保存当时的最小值就能在弹出后恢复；队列从队首出队，会影响队首之后所有元素的局部最小值，无法照搬双栈同步。队列求最小值通常需要**单调队列**或两个"最小栈"拼成队列并在出队时倒栈；如果只是想删除任意值/维护窗口最值，应先看清操作端是否只有一端，再决定用辅助栈还是单调结构。

**参考资料**：[LeetCode 155 题解区](https://leetcode.cn/problems/min-stack/solution/)。
