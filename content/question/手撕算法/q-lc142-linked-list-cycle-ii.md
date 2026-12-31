{"id":"q-lc142-linked-list-cycle-ii","title":"LeetCode 142：环形链表 II","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 142 环形链表 II（优先级 A·中等）：先用快慢指针判圈并在环内找到相遇点，再把一个指针放回 head、两指针同速每次走 1 步，再次相遇处即入环点；核心推导 a = kL - b，即 a 与 c 对环长同余；时间 O(n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 142","快慢指针"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 36 题","factStatus":"LeetCode 142 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已用临时脚本在示例、空链表、单节点自环与 2000 组随机链表上同哈希集合法对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T08:37:54.000Z"}

## 题目信息

- **题目 ID**：`q-lc142-linked-list-cycle-ii`
- **对应原题**：LeetCode 142. 环形链表 II（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/linked-list-cycle-ii/)｜[英文站](https://leetcode.com/problems/linked-list-cycle-ii/)
- **考点**：链表、快慢指针、数学推导
- **优先级**：A · 中等

### 题目描述

给定一个链表的头节点 `head`，返回链表开始入环的第一个节点；如果链表无环，返回 `null`。

如果链表中有某个节点可以通过连续跟随 `next` 指针再次到达，则链表中存在环。为了表示给定链表中的环，评测系统内部用整数 `pos` 表示链表尾连接到链表中的位置（下标从 0 开始）；`pos = -1` 表示链表无环。注意 `pos` 仅用于构造测试数据，不会传给函数。**不允许修改给定链表。**

约束：链表中节点数目在 $[0, 10^4]$ 内，$-10^5 \le \text{Node.val} \le 10^5$，`pos` 为 `-1` 或链表中的有效下标。

**LeetCode 方法名**：`detectCycle`，传入头节点 `head`，返回入环的节点，无环时返回 `None`。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `head = [3,2,0,-4], pos = 1` | 返回下标 1 的节点（值为 `2`） | 尾节点 `-4` 指回节点 `2`，入环点是第二个节点 |
| `head = [1,2], pos = 0` | 返回下标 0 的节点（值为 `1`） | 尾节点指回第一个节点，整个链表都是环 |
| `head = [1], pos = -1` | 返回 `None` | 只有一个节点且无环 |

**进阶**：能否使用 $O(1)$ 额外空间解决？

## 题目分析

用哈希集合记录访问过的节点最直接，但需要 $O(n)$ 额外空间，不满足进阶要求。最优解用快慢指针把过程分成两个阶段：先在环内找到**相遇点**，再从相遇点推出**入环点**。

第一阶段与 [LeetCode 141：环形链表](#/doc/q-lc141-linked-list-cycle) 相同：慢指针 `slow` 每次走 1 步，快指针 `fast` 每次走 2 步。若 `fast` 先走到 `null`，说明无环，直接返回 `None`；否则两者一定在环内相遇。

第二阶段的关键是算清楚各段距离。设：

- `head` 到入环点的距离为 `a`；
- 入环点沿环走到相遇点的距离为 `b`；
- 相遇点沿环回到入环点的剩余距离为 `c`，环长 `L = b + c`。

相遇时慢指针走了 `a + b`，快指针走了 `2(a + b)`。快指针比慢指针多绕了若干整圈，因此：

$$2(a + b) = a + b + kL \quad\Rightarrow\quad a + b = kL \quad\Rightarrow\quad a = kL - b = (k - 1)L + c$$

也就是说，`a` 与 `c` 对环长 `L` 同余：从 `head` 走 `a` 步到达入环点；从相遇点走 `a` 步，先绕 `k - 1` 整圈再走 `c` 步，也正好到达入环点。于是让一个指针回到 `head`，另一个留在相遇点，两者每次都只走 1 步，同时出发后再次相遇的位置就是入环点。

![LC 142 环形链表 II 示意图：head 到入环点距离为 a，入环点到相遇点距离为 b，相遇点沿环回到入环点剩余 c，绿色回边构成环；下方推导出 a 与 c 对环长同余，两指针同速前进会在入环点相遇](/media/q-lc142-linked-list-cycle-ii.svg)

图 1　以 `[3,2,0,-4]`、`pos = 1` 为例，`a = 1`、`b = 2`、`c = 1`、`L = 3`。相遇后把 `ptr` 放回 `head`，`ptr` 与 `slow` 每次各走 1 步，在节点 `2` 处相遇。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, x):
        self.val = x
        self.next = None


def detect_cycle(head):
    slow = fast = head

    # 阶段一：快慢指针判圈并找到相遇点
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            # 阶段二：一个指针回到 head，两指针同速前进，再次相遇即入环点
            ptr = head
            while ptr is not slow:
                ptr = ptr.next
                slow = slow.next
            return ptr

    return None
```

循环条件 `while fast and fast.next` 必须同时判断两者，否则访问 `fast.next.next` 会越界。节点比较用 `is` 判断是否为同一个对象，不能用 `==` 比较节点值，因为不同节点的值可能相同。找到相遇点之前要「先移动、再比较」，否则两个指针起点相同会直接误判。

提交 LeetCode 时把函数名改成 `detectCycle`，`ListNode` 用官方定义。

### 另一种解法：哈希集合

从 `head` 开始遍历，用集合记录每个访问过的节点对象：第一次遇到已经在集合里的节点，就是入环点；走到 `None` 说明无环。

```python
def detect_cycle_hash(head):
    seen = set()
    node = head
    while node:
        if node in seen:
            return node
        seen.add(node)
        node = node.next
    return None
```

这种写法思路直接、不易写错，但需要 $O(n)$ 空间，不满足进阶要求；面试中通常期望写出快慢指针版本。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 阶段一 `slow` 最多走遍链表，`fast` 走两倍步数；阶段二两个指针各走不超过 `a + L \le n` 步，合计仍是线性 |
| 空间 | $O(1)$ | 只使用 `slow`、`fast`、`ptr` 三个指针，原地操作，不修改链表结构 |

哈希集合解法时间同为 $O(n)$，但空间为 $O(n)$。设 `n` 为链表节点数，快慢指针版本额外空间恒为常数。

## 关键知识点与面试追问

### 1. 为什么一定能用上述公式？相遇时 `slow` 会不会已经在环里转了不止一圈？

不会。`slow` 刚进入环时，`fast` 已经在环内，两者在环上的距离小于环长 `L`。此后每轮 `fast` 相对 `slow` 净追近 1 步，所以至多再走 `L - 1` 轮就会相遇，`slow` 在环内走过的距离 `b < L`，还没有绕完一整圈。这正是设 `slow` 路程为 `a + b` 的前提。

### 2. 如何顺便求出环的长度？

两种时机都可以。其一，在阶段一得到相遇点 `meet` 后，固定一个指针，让另一个指针从 `meet.next` 开始每次走 1 步并计数，直到再次回到 `meet`，走过的步数就是环长 `L`。其二，阶段二找到入环点后，从入环点出发绕环一周计数，结果相同。

### 3. 为什么不能先求出环长再从头走？

可以，但会多走一遍链表：先从相遇点绕环算出长度 `L`，再让一个指针从 `head` 先走 `L` 步，两个指针同速前进直到相遇，相遇点就是入环点。这个做法正确，但阶段二直接利用 `a ≡ c (mod L)` 的结论更简洁，不需要显式求环长，代码也更短。

**参考资料**：[LeetCode 142. 环形链表 II](https://leetcode.cn/problems/linked-list-cycle-ii/)。
