{"id":"q-lc232-implement-queue-using-stacks","title":"LeetCode 232：用栈实现队列","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 232 用栈实现队列（A·简单）：用 in_stack 入队、out_stack 出队，out 为空时把 in 整体倒过去，使 out 栈顶恒为队首；push/empty O(1)，pop/peek 均摊 O(1)、最坏 O(n)，空间 O(n)。","tags":["手撕算法","LeetCode","LC 232","栈","队列"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 42 题","factStatus":"LeetCode 232 原题，难度简单，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在题目示例与 500 组随机操作序列上临时对拍验证（未落盘）。","updatedAt":"2026-12-31T09:10:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc232-implement-queue-using-stacks`
- **对应原题**：LeetCode 232. 用栈实现队列（简单）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/implement-queue-using-stacks/)｜[英文站](https://leetcode.com/problems/implement-queue-using-stacks/)
- **考点**：栈、队列
- **优先级**：A · 简单

### 题目描述

请你**仅使用两个栈**实现一个先入先出（FIFO）的队列，并支持队列的全部四种操作：

- `push(x)`：将元素 `x` 推到队列的队尾；
- `pop()`：从队列开头移除并返回元素；
- `peek()`：返回队列开头的元素；
- `empty()`：如果队列为空返回 `true`，否则返回 `false`。

你只能使用标准的栈操作（`push to top`、`peek/pop from top`、`size`、`is empty`），所用的语言也许不支持栈，可以自行用列表模拟。所有操作都保证合法。

约束：$1 \le x \le 9$；最多调用 $100$ 次 `push`、`pop`、`peek` 和 `empty`；每次调用 `pop` 和 `peek` 都保证队列非空。

**LeetCode 方法名**：实现类 `MyQueue`，包含 `__init__()`、`push(x)`、`pop()`、`peek()`、`empty()` 五个方法。`push`、`pop` 无返回值，`peek` 返回队首整数，`empty` 返回布尔值。

| 调用序列 | 返回结果 | 说明 |
| --- | --- | --- |
| `push(1)`、`push(2)` | 无 | 队列为 `[1, 2]`，队首是 1 |
| `peek()` | `1` | 返回队首但不出队 |
| `pop()` | `1` | 移除队首 1，队列变为 `[2]` |
| `empty()` | `false` | 队列中还有 2 |
| `pop()` | `2` | 移除 2，队列变空 |
| `empty()` | `true` | 队列已空 |

## 题目分析

栈是后入先出、队列是先入先出，单靠一个栈把元素压进去，最底下的元素出不来。经典做法是**用两个栈分工**：一个只管入队，一个只管出队。

规定 `in_stack` 负责接收 `push`，`out_stack` 负责提供 `pop` 和 `peek`。新元素一律压入 `in_stack`；当 `out_stack` 为空时，把 `in_stack` 里的元素逐个弹出并压入 `out_stack`。倒一遍之后顺序被反转，最早入队的元素正好来到 `out_stack` 的栈顶，于是 `out_stack` 的栈顶就是队首。

![LC 232 用两个栈实现队列示意：in_stack 从栈底到栈顶为 1、2、3，out_stack 为空时整体倒栈后从栈底到栈顶为 3、2、1，out_stack 栈顶 1 就是队首](/media/q-lc232-implement-queue-using-stacks.svg)

图 1　`push(1)`、`push(2)`、`push(3)` 后 `out_stack` 为空，整体倒栈使 1 来到 `out_stack` 栈顶；此后 `peek`/`pop` 只操作 `out_stack` 栈顶。

两个细节决定实现是否正确：

1. **只在 `out_stack` 为空时倒栈**。`out_stack` 非空时它的栈顶就是当前队首，直接取即可；如果每次操作都倒栈，顺序会来回反转。
2. **倒栈必须一次性倒空 `in_stack`**。否则 `in_stack` 里剩下的元素会压在新元素上面，导致顺序错乱。倒栈后 `out_stack` 从栈顶到栈底按入队先后排列。

以 `push(1); push(2); push(3); pop(); peek()` 为例：三次 `push` 后 `in_stack = [1, 2, 3]`（底到顶）、`out_stack = []`；第一次 `pop()` 发现 `out_stack` 为空，把 `in_stack` 依次弹出 3、2、1 压入 `out_stack`，得到 `out_stack = [3, 2, 1]`（底到顶），弹出栈顶 1，返回 1；随后 `peek()` 时 `out_stack` 非空，直接返回栈顶 2。

## 参考回答

```python
class MyQueue:
    def __init__(self):
        self.in_stack = []    # 入队：新元素都压在这里
        self.out_stack = []   # 出队：栈顶始终是队首

    def push(self, x):
        self.in_stack.append(x)

    def _move(self):
        # 只有 out_stack 为空时才把 in_stack 一次性倒过去
        if not self.out_stack:
            while self.in_stack:
                self.out_stack.append(self.in_stack.pop())

    def pop(self):
        self._move()
        return self.out_stack.pop()

    def peek(self):
        self._move()
        return self.out_stack[-1]

    def empty(self):
        return not self.in_stack and not self.out_stack
```

`_move` 封装了倒栈逻辑，`pop` 和 `peek` 共用；`empty` 必须同时检查两个栈，只看 `out_stack` 会在元素还堆在 `in_stack` 时误判为空。

提交 LeetCode 时类名保持 `MyQueue`，方法签名与题目模板一致即可。

## 复杂度分析

| 操作 | 时间复杂度 | 依据 |
| --- | --- | --- |
| `push` | $O(1)$ | 直接向 `in_stack` 追加一个元素 |
| `pop` / `peek` | 均摊 $O(1)$，最坏 $O(n)$ | `out_stack` 非空时只访问栈顶；为空时需要把 `in_stack` 中至多 $n$ 个元素倒过去 |
| `empty` | $O(1)$ | 判断两个列表是否都为空 |
| 空间 | $O(n)$ | 两个栈合起来保存队列中的 $n$ 个元素，没有额外复制 |

均摊的依据：每个元素一生只会进入 `in_stack` 一次、至多被倒入 `out_stack` 一次、最终从 `out_stack` 弹出一次，每次进出都是 $O(1)$ 的栈操作。因此连续执行 $n$ 次操作的总代价是 $O(n)$，平均到每次操作就是 $O(1)$；只有恰好触发倒栈的那一次 `pop`/`peek` 是 $O(n)$。

## 关键知识点与面试追问

### 1. 为什么这里说均摊 $O(1)$，而不是直接说 $O(1)$？

单次 `pop` 确实可能扫描整个 `in_stack`，但把代价摊到整个操作序列上是 $O(1)$：每个元素最多被搬运一次，不会出现"刚倒过去又倒回来"的情况。面试时主动区分"单次最坏"与"均摊"会显得更严谨；如果要求每次操作严格 $O(1)$ 最坏，就需要换用链表或其他结构，单纯双栈做不到。

### 2. 反过来，怎么用队列实现栈？

用一个队列即可：`push(x)` 时先把 `x` 入队，再把队列中前面已有的 `size - 1` 个元素依次出队再入队，这样新元素被转到队尾，队首重新变成"栈顶"；`pop`/`top` 都直接操作队首。也可以每次 `push` 后把元素循环移动，或者用两个队列轮流倒。两种实现都要接受 `push` 为 $O(n)$，而本题的双栈方案让 `push` 保持 $O(1)$。

### 3. 为什么 `pop` 之后不需要把 `out_stack` 倒回 `in_stack`？

因为 `out_stack` 本身就是按出队顺序排列的：栈顶是当前队首，往下是后续元素。继续 `pop` 只会依次取出更晚入队的元素，顺序完全正确。只有当 `out_stack` 被清空、又有新元素从 `in_stack` 过来时，才需要下一次整体倒栈。

**参考资料**：[LeetCode 232 题解区](https://leetcode.cn/problems/implement-queue-using-stacks/solution/)。
