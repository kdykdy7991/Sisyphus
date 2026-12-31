{"id":"q-lc141-linked-list-cycle","title":"LeetCode 141：环形链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 141 环形链表（优先级 S·简单）：快慢指针从 head 同时出发，慢指针每次走 1 步、快指针每次走 2 步；有环时快指针每轮追近 1 步，一定会在环内与慢指针相遇；无环时快指针先走到 null。循环需判断 fast 和 fast.next 都不为空，时间 O(n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 141","快慢指针"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 25 题","factStatus":"LeetCode 141 原题，难度简单，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已用临时脚本与哈希集合法在 2000 组随机链表上对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T08:05:25.000Z"}

## 题目信息

- **题目 ID**：`q-lc141-linked-list-cycle`
- **对应原题**：LeetCode 141. 环形链表（简单）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/linked-list-cycle/)｜[英文站](https://leetcode.com/problems/linked-list-cycle/)
- **考点**：链表、快慢指针
- **优先级**：S · 简单

### 题目描述

给你一个链表的头节点 `head`，判断链表中是否有环。

如果链表中存在某个节点，可以通过连续跟随 `next` 指针再次到达，则链表中存在环。为了表示给定链表中的环，评测系统内部用整数 `pos` 表示链表尾连接到链表中的位置（下标从 0 开始）；`pos = -1` 表示链表无环。注意 `pos` 仅用于构造测试数据，不会传给函数。

- 链表中节点数目范围：$[0, 10^4]$
- $-10^5 \le \text{Node.val} \le 10^5$
- `pos` 为 `-1` 或链表中的有效下标

**LeetCode 方法名**：`hasCycle`，传入头节点，返回布尔值。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `head = [3,2,0,-4], pos = 1` | `true` | 尾节点指向下标 1 的节点 2，形成环 |
| `head = [1,2], pos = 0` | `true` | 尾节点指回下标 0 的节点 1 |
| `head = [1], pos = -1` | `false` | 单节点且无环 |

**进阶**：能否用 $O(1)$ 内存解决？

## 题目分析

记录访问过的节点最直观：遍历时把节点放进哈希集合，如果再次遇到集合里的节点，说明有环。时间 $O(n)$，但需要 $O(n)$ 额外空间，不满足进阶要求。

快慢指针（Floyd 判圈算法）用两个指针解决空间问题：

- 慢指针 `slow` 每次走 1 步；
- 快指针 `fast` 每次走 2 步。

分两种情况：

- **无环**：`fast` 先走到链表末尾，继续前进就会遇到 `null`，此时返回 `false`。`slow` 最多走一半路程。
- **有环**：两个指针迟早都进入环。进入环后，`slow` 每轮走 1 步、`fast` 每轮走 2 步，`fast` 相对于 `slow` 每轮净追近 1 步。设环长为 $L$，两者在环上的距离会从不超过 $L$ 逐轮减到 0，因此在至多 $L$ 轮内必然相遇，返回 `true`。

![上下两部分：上为链表 head=[3,2,0,-4]、pos=1，尾节点 -4 用绿色回边指回下标 1 的节点 2 形成长为 3 的环；下为四轮位置表，slow 走 1 步、fast 走 2 步，初始都在 3，第 1 轮 slow=2 fast=0，第 2 轮 slow=0 fast=2，第 3 轮两者都到 -4 相遇返回 true](/media/q-lc141-linked-list-cycle.svg)

图 1　每轮 `fast` 相对 `slow` 净追近 1 步，环内至多 $L$ 轮必然相遇。

实现上有两个容易写错的地方：

- 循环条件必须是 `while fast and fast.next`。`fast` 为空时不能读 `fast.next`；`fast.next` 为空时 `fast.next.next` 也不存在。
- 先移动指针、再比较。如果进入循环前就比较 `slow` 和 `fast`，它们指向同一个起点，会直接误判为有环。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, x):
        self.val = x
        self.next = None


def has_cycle(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            return True
    return False
```

`slow is fast` 比较的是两个指针是否指向同一个节点对象，不能用 `==` 比较节点值——不同节点的值可能相同，相等不代表成环。

提交 LeetCode 时把函数名改成 `hasCycle`，`ListNode` 用官方定义。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 无环时 `fast` 走完整个链表；有环时进入环前最多 $O(n)$ 步，环内每轮追近 1 步，至多再走 $O(L)$ 轮，合计 $O(n)$ |
| 空间 | $O(1)$ | 只使用 `slow`、`fast` 两个指针 |

## 关键知识点与面试追问

### 1. 如何找到环的入口节点（LeetCode 142）？

快慢指针相遇后，把其中一个指针放回 `head`，然后两个指针都改成每次走 1 步，它们再次相遇的位置就是环的入口。设头到入口的距离为 $a$，入口到相遇点的距离为 $b$，环长为 $L$；相遇时慢指针走了 $a+b$，快指针多绕了若干整环，走了 $a+b+mL=2(a+b)$，所以 $a = mL - b$，模 $L$ 恰好等于从相遇点沿环走到入口的剩余距离 $L-b$。

### 2. 快指针为什么走 2 步，走 3 步行不行？

走 2 步时相对速度为 1，每轮距离减 1，环上任意位置都能踩到，不会跳过慢指针。如果快指针走 3 步，相对速度为 2：例如环长 4、初始距离为 1 时，距离按 $1 \to 3 \to 1 \to 3$ 变化，会一直错过慢指针。走 2 步既不会有这个问题，代码也最简单。

### 3. 哈希集合和最直接的做法，哪种更好？

哈希集合只需比较对象身份，思路直接，但空间 $O(n)$。快慢指针空间 $O(1)$，而且「相遇」这个动作是后续求环入口、判断环长等变体的基础，面试中通常期望写出快慢指针。

**参考资料**：[LeetCode 141. 环形链表](https://leetcode.cn/problems/linked-list-cycle/)。
