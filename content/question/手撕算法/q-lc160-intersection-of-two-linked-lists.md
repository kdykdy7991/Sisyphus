{"id":"q-lc160-intersection-of-two-linked-lists","title":"LeetCode 160：相交链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 160 相交链表（优先级 A·简单）：双指针 pa、pb 同步前进，走到末尾后切换到对方链表头继续走；两指针总路程分别为 a+c+b 与 b+c+a，因此会在交点相遇，不相交则同时为 None；时间 O(m+n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 160","双指针"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 30 题","factStatus":"LeetCode 160 原题，难度简单，题面、示例与约束取自 LeetCode 中文站；参考实现与长度差替代解法、哈希集合对照解法均为纯标准库 Python，已在示例与 2000 组随机相交或不相交链表上按节点身份对拍验证（临时运行，未落盘）。","updatedAt":"2026-12-31T08:47:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc160-intersection-of-two-linked-lists`
- **对应原题**：LeetCode 160. 相交链表（简单）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/intersection-of-two-linked-lists/)｜[英文站](https://leetcode.com/problems/intersection-of-two-linked-lists/)
- **考点**：链表、双指针
- **优先级**：A · 简单

### 题目描述

给你两个单链表的头节点 `headA` 和 `headB`，找出并返回两个单链表相交的起始节点。如果两个链表不存在相交节点，返回 `null`。

题目保证整个链式结构中不存在环。函数返回结果后，链表必须保持其原始结构。评测时比较的是**节点引用**，不是节点值。

为了表示相交，评测系统用 `intersectVal`、`skipA`、`skipB` 描述输入：`intersectVal` 是相交起始节点的值，`listA` 从 `skipA` 开始、`listB` 从 `skipB` 开始共用同一条尾段；若 `intersectVal = 0`，则 `skipA = skipB = 0` 且两链表不相交。

约束：

- `listA` 中节点数目为 $m$，`listB` 中节点数目为 $n$
- $1 \le m, n \le 3 \times 10^4$
- $1 \le \text{Node.val} \le 10^5$
- $0 \le \text{skipA} < m$，$0 \le \text{skipB} < n$

**LeetCode 方法名**：`getIntersectionNode`，传入头节点 `headA`、`headB`，返回相交起始节点或 `None`（`null`）。

**进阶**：能否设计时间复杂度 $O(m+n)$、空间复杂度 $O(1)$ 的解法？

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `intersectVal = 8`, `listA = [4,1,8,4,5]`, `listB = [5,6,1,8,4,5]`, `skipA = 2`, `skipB = 3` | 节点 8 | 两链表从节点 8 开始共用尾段 `8 → 4 → 5` |
| `intersectVal = 2`, `listA = [1,9,1,2,4]`, `listB = [3,2,4]`, `skipA = 3`, `skipB = 1` | 节点 2 | 从节点 2 开始共用尾段 `2 → 4` |
| `intersectVal = 0`, `listA = [2,6,4]`, `listB = [1,5]`, `skipA = 0`, `skipB = 0` | `null` | 两条链表没有公共节点 |

## 题目分析

最直接的思路是用哈希集合记录 `headA` 走过的节点，再遍历 `headB` 看是否遇到集合里的节点。时间 $O(m+n)$，但需要 $O(m+n)$ 空间，不满足进阶要求。

双指针换头法只需要两个指针，把两条链表的长度差“抵消”掉：

- `pa` 从 `headA` 出发，`pb` 从 `headB` 出发，每次同时前进 1 步。
- `pa` 走到末尾（`None`）后，下一步切换到 `headB` 继续走；`pb` 走到末尾后切换到 `headA` 继续走。
- 当 `pa is pb` 时返回该节点；若两链表不相交，它们最终会同时变成 `None`，循环结束返回 `None`。

为什么一定能相遇？设 `headA` 独有前缀长度为 $a$，`headB` 独有前缀长度为 $b$，公共尾段长度为 $c$：

- `pa` 先走完 A 的全部 $a+c$ 个节点，再走 B 的独有前缀 $b$ 个节点到达交点，总步数 $a+c+b$；
- `pb` 先走完 B 的全部 $b+c$ 个节点，再走 A 的独有前缀 $a$ 个节点到达交点，总步数 $b+c+a$。

两者总步数相同，所以会同时到达交点。如果两链表不相交（$c=0$），两者都走 $a+b$ 步后同时变成 `None`，循环正常结束。

以第一组示例为例：`listA = [4,1,8,4,5]`、`listB = [5,6,1,8,4,5]`，则 $a=2$、$b=3$、$c=3$。`pa` 走完 A 的 5 个节点后换到 B 头，再走 `5,6,1` 共 3 个节点到达 8；`pb` 走完 B 的 6 个节点后换到 A 头，再走 `4,1` 共 2 个节点到达 8，两者都用了 8 步，在节点 8 相遇。

![LC 160 相交链表双指针换头示意：A 独有前缀 4 和 1，B 独有前缀 5 6 1，公共尾段 8 4 5；pa 与 pb 各走 8 步后在节点 8 相遇](/media/q-lc160-intersection-of-two-linked-lists.svg)

图 1　两条链表在节点 8 相交。`pa` 与 `pb` 换头后总步数相等，因此同时到达交点；不相交时则同时到达 `None`。

实现时注意两点：

- 比较必须用 `is`（判断是否同一个节点对象），不能用节点值比较，因为不同链表节点完全可能有相同的值。
- 切换到对方链表头的判断写成 `pa = pa.next if pa else headB`。`pa` 为空时直接跳到 `headB`，不要在 `pa.next` 上再访问一次。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, x):
        self.val = x
        self.next = None


def get_intersection_node(headA, headB):
    pa, pb = headA, headB
    while pa is not pb:
        pa = pa.next if pa else headB
        pb = pb.next if pb else headA
    return pa
```

提交 LeetCode 时把函数名改成 `getIntersectionNode`，`ListNode` 使用官方定义。

### 另一种解法：先算长度差，让长链表先走

分别遍历两条链表求出长度，让较长的链表先走 `len_long - len_short` 步，之后两个指针同步前进，第一次指向同一节点时即为交点。时间 $O(m+n)$、空间 $O(1)$，但需要两次遍历，代码比换头法略长。

```python
def get_intersection_node(headA, headB):
    def length(head):
        count = 0
        while head:
            count += 1
            head = head.next
        return count

    len_a, len_b = length(headA), length(headB)
    if len_a > len_b:
        headA, headB = headB, headA
        len_a, len_b = len_b, len_a

    for _ in range(len_b - len_a):
        headB = headB.next

    while headA is not headB:
        headA = headA.next
        headB = headB.next
    return headA
```

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(m+n)$ | `pa` 最多走完 A 和 B 各一遍，`pb` 同理，总步数约为 $2(m+n)$，每步常数操作 |
| 空间 | $O(1)$ | 只使用 `pa`、`pb` 两个指针，没有额外数据结构 |

其中 $m$、$n$ 分别为两条链表的节点数。长度差解法同样是时间 $O(m+n)$、空间 $O(1)$；哈希集合解法时间为 $O(m+n)$，空间为 $O(m+n)$。

## 关键知识点与面试追问

### 1. 为什么用 `is` 比较，而不是 `==` 或比较 `val`？

相交指的是两个指针指向**同一个节点对象**，不是值相等。不同节点完全可能有相同的 `val`，按值比较会误判。Python 中 `is` 直接比较对象身份，语义最准确；即使自定义类默认的 `==` 也是按身份比较，显式写 `is` 也能避免以后重写 `__eq__` 时引入歧义。

### 2. 换头法和长度差法怎么选？哈希集合呢？

哈希集合代码最直观，但需要 $O(m+n)$ 额外空间，只适合不要求空间优化的场景。换头法与长度差法都满足进阶要求：换头法只遍历一轮、代码更短，但每个指针会经历一次“换头”；长度差法思路更符合直觉，但要多遍历一轮求长度。面试中写出换头法并讲清 $a+c+b = b+c+a$ 最有说服力。

### 3. 如果链表可能有环，还能直接这样做吗？

不能。本题保证链表无环，换头法依赖“走完一条链表后一定到达 `None`”。如果链表有环，指针可能永远在环里循环。此时需要先用快慢指针（[LeetCode 141](#/doc/q-lc141-linked-list-cycle)）判断是否有环并求环入口，再按“两条链表是否共享同一个环”分类讨论，复杂度会明显上升。

**参考资料**：[LeetCode 160. 相交链表](https://leetcode.cn/problems/intersection-of-two-linked-lists/)。
