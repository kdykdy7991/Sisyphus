{"id":"q-lc19-remove-nth-node-from-end-of-list","title":"LeetCode 19：删除链表的倒数第 N 个节点","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 19 删除链表的倒数第 N 个节点（优先级 A·中等）：加 dummy 统一处理删头节点，快慢指针从 dummy 出发，fast 先走 n+1 步，随后与 slow 同步前进直到 fast 为空；此时 slow 停在待删节点的前驱，执行 slow.next = slow.next.next；时间 O(n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 19","快慢指针"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 33 题","factStatus":"LeetCode 19 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现与两遍扫描解法均为纯标准库 Python，已在示例、删头/删尾/单节点边界以及长度 1 到 29 的所有 n 取值上对拍一致（临时脚本运行，未落盘）。","updatedAt":"2026-12-31T08:54:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc19-remove-nth-node-from-end-of-list`
- **对应原题**：LeetCode 19. 删除链表的倒数第 N 个节点（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/remove-nth-node-from-end-of-list/)｜[英文站](https://leetcode.com/problems/remove-nth-node-from-end-of-list/)
- **考点**：链表、快慢指针
- **优先级**：A · 中等

### 题目描述

给你一个链表，删除链表的倒数第 `n` 个节点，并且返回链表的头节点。

约束：链表中节点的数目为 `sz`，$1 \le sz \le 30$，$0 \le \text{Node.val} \le 100$，$1 \le n \le sz$。

**LeetCode 方法名**：`removeNthFromEnd`，传入头节点 `head` 与整数 `n`，返回删除后的链表头节点。节点结构使用官方定义：

```python
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next
```

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `head = [1,2,3,4,5]`, `n = 2` | `[1,2,3,5]` | 倒数第 2 个节点是 4，删掉后 3 直接指向 5 |
| `head = [1]`, `n = 1` | `[]` | 只有一个节点，删除后链表为空 |
| `head = [1,2]`, `n = 1` | `[1]` | 删除尾节点 2 |

## 题目分析

单链表只能从头往后走，如果不知道链表总长度，就无法直接定位“倒数第 `n` 个”。而且删除一个节点时，真正要改动的是它的**前驱节点**的 `next`，所以目标不是停在待删节点，而是停在它的前一个节点。

最朴素的思路是两遍扫描：第一遍数出总长度 `L`，第二遍从头走 `L - n` 步到达待删节点的前驱，再把前驱的 `next` 跳过待删节点。时间 $O(n)$、空间 $O(1)$，但需要走两遍。快慢指针利用两指针之间的固定间距，一遍就能解决：让 `fast` 先走 `n + 1` 步，再让 `fast`、`slow` 同步前进；当 `fast` 走到链表末尾之外的 `None` 时，`slow` 正好比它落后 `n + 1` 个位置，也就是停在待删节点的前驱上。

为什么是 `n + 1` 步而不是 `n` 步？因为最后要操作的是待删节点的**前驱**：若两指针只差 `n` 步，`fast` 到 `None` 时 `slow` 会踩在待删节点上，单链表无法回头修改它的前驱。多留一步，`slow` 就刚好停在待删节点前面。

同时，链表题常见的边界是**删除头节点**（`n` 等于链表长度）。给链表加一个虚拟头节点 `dummy`，令 `dummy.next = head`，并让 `fast`、`slow` 都从 `dummy` 出发：所有节点（包括原来的头节点）都有前驱，删除头节点就退化成普通的 `slow.next = slow.next.next`，最后统一返回 `dummy.next` 即可，不需要分支特判。

以 `head = [1,2,3,4,5]`、`n = 2` 为例：

1. 初始化 `dummy → 1 → 2 → 3 → 4 → 5`，`fast`、`slow` 都在 `dummy`。
2. `fast` 先走 `n + 1 = 3` 步：依次经过 `1`、`2`，停在 `3`；`slow` 仍在 `dummy`。
3. `fast`、`slow` 同步前进：`fast` 到 `4` 时 `slow` 到 `1`；`fast` 到 `5` 时 `slow` 到 `2`；`fast` 到 `None` 时 `slow` 停在 `3`。
4. 节点 `3` 正是待删节点 `4` 的前驱，执行 `slow.next = slow.next.next`，链表变为 `1 → 2 → 3 → 5`，返回 `dummy.next`。

![LC 19 删除链表倒数第 N 个节点示意图：n 等于 2 时 fast 先走 3 步，同步右移后 slow 停在节点 3，节点 4 被标记为待删除](/media/q-lc19-remove-nth-node-from-end-of-list.svg)

图 1　`head = [1,2,3,4,5]`、`n = 2` 的两阶段示意。① `fast` 先从 `dummy` 走 `n + 1 = 3` 步到节点 `3`；② 同步右移到 `fast = None`，`slow` 停在节点 `3`，待删的节点 `4` 由前驱 `3` 跳过。

## 参考回答

```python
class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def remove_nth_from_end(head, n):
    dummy = ListNode(0, head)
    fast = slow = dummy
    for _ in range(n + 1):
        fast = fast.next
    while fast:
        fast = fast.next
        slow = slow.next
    slow.next = slow.next.next
    return dummy.next
```

几个容易忽略的点：

- `for _ in range(n + 1)` 不会越界：题目保证 `n <= sz`，从 `dummy` 出发最多走 `sz + 1` 步恰好到达 `None`。
- 循环结束时 `slow` 一定有待删的后继节点，因此 `slow.next = slow.next.next` 安全：当 `n = sz` 时 `slow` 停在 `dummy`，删掉的是头节点。
- 不能直接返回 `head`，因为头节点可能已经被删除，必须返回 `dummy.next`。

提交 LeetCode 时把函数名改为 `removeNthFromEnd`，`ListNode` 使用官方定义。

### 另一种解法：两遍扫描

若不想在指针间距上绕弯，可以先统计长度再删除，同样满足题目要求：

```python
def remove_nth_from_end_two_pass(head, n):
    length = 0
    cur = head
    while cur:
        length += 1
        cur = cur.next
    dummy = ListNode(0, head)
    cur = dummy
    for _ in range(length - n):
        cur = cur.next
    cur.next = cur.next.next
    return dummy.next
```

两遍扫描同样需要 `dummy` 来处理删除头节点的情况，时间与空间复杂度与快慢指针相同，区别只是多走了一遍链表；快慢指针的优势在于只遍历一次，并且把“倒数第 `n` 个”转化为“两指针间距”，是链表题中更通用的技巧。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 快指针先走 $n+1$ 步，再走完剩余节点；两个指针合计移动不超过 $2n$ 步，两遍扫描也是 $O(n)$ |
| 空间 | $O(1)$ | 只新建了一个 `dummy` 节点并维护 `fast`、`slow` 两个指针，没有递归栈 |

其中 $n$ 是链表节点数。

## 关键知识点与面试追问

### 为什么 `fast` 要先走 `n + 1` 步？只走 `n` 步会怎样？

删除节点需要修改它的前驱的 `next`，所以 `slow` 最终必须停在待删节点**前面一个位置**。`slow` 从 `dummy` 出发、`fast` 先领先 `n + 1` 步，当 `fast` 走到末尾后的 `None` 时，`slow` 正好落后 `n + 1` 个节点，即停在第 `sz - n` 个节点（原链表倒数第 `n + 1` 个），它就是待删节点的前驱。如果 `fast` 只先走 `n` 步，结束时 `slow` 会停在待删节点本身，单链表无法回退去改它的前驱，除非再额外记录前驱或从头重走。

### 不使用 `dummy` 能做吗？需要多处理什么？

可以，但需要单独判断是否删除头节点：先让 `fast` 从 `head` 走 `n` 步，如果此时 `fast is None`，说明 `n` 等于链表长度，直接返回 `head.next`；否则令 `fast` 走到 `fast.next is None`（即停在尾节点），同时 `slow` 从 `head` 同步前进，此时 `slow` 停在待删节点的前驱，再执行跳过。相比之下，`dummy` 把“删头节点”和“删中间节点”合并成同一条 `slow.next = slow.next.next`，代码更短、也更不容易漏边界。

### `n` 恰好等于链表长度时，快慢指针版本会怎样执行？

此时 `fast` 从 `dummy` 走 `n + 1 = sz + 1` 步后直接变成 `None`，`while fast` 循环一次也不执行，`slow` 仍停在 `dummy`。接着执行 `slow.next = slow.next.next`，即把 `dummy.next` 从原来的头节点改为第二个节点，相当于删除了头节点，最后返回 `dummy.next` 就是新的头节点；若链表只有一个节点，返回值正好是 `None`（空链表）。整个过程不需要额外判断，这正是 `dummy` 的价值。

**参考资料**：[LeetCode 19 题解区](https://leetcode.cn/problems/remove-nth-node-from-end-of-list/solution/)。
