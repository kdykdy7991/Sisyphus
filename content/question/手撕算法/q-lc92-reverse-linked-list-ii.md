{"id":"q-lc92-reverse-linked-list-ii","title":"LeetCode 92：反转链表 II","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 92 反转链表 II：头插法一次遍历反转区间 [left, right]，pre 定位到区间前一个节点，循环 right−left 次把 cur.next 摘出插到 pre 后；讲清 pre、cur、moved 三个指针的分工与 dummy 的作用，时间 O(n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 92","链表","指针操作"],"related":["q-lc206-reverse-linked-list"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 22 题","updatedAt":"2026-12-31T09:15:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc92-reverse-linked-list-ii`
- **对应原题**：LeetCode 92. 反转链表 II（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/reverse-linked-list-ii/)｜[英文站](https://leetcode.com/problems/reverse-linked-list-ii/)
- **考点**：链表、指针操作
- **优先级**：A · 中等

### 题目描述

给定单链表的头节点 `head` 和两个整数 `left`、`right`（位置从 1 开始计数，`left <= right`），反转链表中从第 `left` 个节点到第 `right` 个节点的部分，返回反转后的链表。进阶要求**一次遍历**完成。

**LeetCode 方法名**：`reverseBetween`，传入头节点和 `left`、`right`，返回新头节点。链表长度范围为 $1 \leq n \leq 500$，$1 \leq left \leq right \leq n$。

| 输入 | 输出 | 原因 |
| --- | --- | --- |
| `head = [1,2,3,4,5]`，`left = 2`，`right = 4` | `[1,4,3,2,5]` | 反转中间一段，1 和 5 位置不变 |
| `head = [1,2,3,4,5]`，`left = 1`，`right = 5` | `[5,4,3,2,1]` | 整条链反转，等价于 LeetCode 206 |
| `head = [5]`，`left = 1`，`right = 1` | `[5]` | 单节点区间，反转后不变 |

## 题目分析

整体反转（[LC 206](#/doc/q-lc206-reverse-linked-list)）用三个指针从左到右逐个改向即可，但**区间反转**多出两个接缝：区间左边要接住反转后的头，区间尾巴要接住右边剩下的部分。处理接缝最顺手的写法是**头插法**：先把 `pre` 定位到区间前一个节点，然后反复把 `cur.next` 摘出来、插到 `pre` 后面。每插一次，区间里就有一个节点就位，插 $right - left$ 次后区间完成反转，接缝自动接好。

![LC 92 反转链表 II 头插法过程：三个快照展示 pre 与 cur 的位置、待反转区间（橙色虚线框）以及每步摘出的节点](/media/q-lc92-reverse-linked-list-ii.svg)

图 1　`head = [1,2,3,4,5]`、`left = 2`、`right = 4` 的两次摘插。`pre` 始终停在节点 1，`cur` 始终停在节点 2（它反转后是区间尾）；第 1 步摘 3 插到 1 后面，第 2 步摘 4 插到 1 后面。移动中的节点用橙色标出，橙色箭头是摘插后新建立的连接。

整个过程中只有三个指针在动：`pre` 固定指向区间入口前一格，`cur` 固定是区间第一个节点（反转后它落到区间尾），真正移动的是每轮被摘出的 `moved`。理解了「谁不动、谁在动」，四行指针交换就不容易写错。

## 参考回答

```python
def reverse_between(head, left, right):
    dummy = ListNode(0, head)
    pre = dummy
    for _ in range(left - 1):
        pre = pre.next            # pre 走到区间前一个节点

    cur = pre.next                # 区间第一个节点，反转后是区间尾
    for _ in range(right - left):
        moved = cur.next          # 待摘出的节点
        cur.next = moved.next     # cur 跨过 moved，保持链不断
        moved.next = pre.next     # moved 接上 pre 后面的部分
        pre.next = moved          # pre 指向 moved，完成头插
    return dummy.next
```

四行指针交换的顺序有讲究：必须先用 `cur.next = moved.next` 把 `moved` 从链上摘下来（此时 `moved.next` 还没被覆盖），再让 `moved` 重新接入。如果先写 `moved.next = pre.next`，`moved` 原来的后继就丢了。`right - left` 是循环次数——区间里有 $right - left + 1$ 个节点，第一个已经就位。

提交 LeetCode 时将函数名改为 `reverseBetween` 即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | `pre` 前进 $left - 1$ 步，摘插循环 $right - left$ 次，合计不超过链表长度，一次遍历 |
| 空间 | $O(1)$ | 只用 `dummy`、`pre`、`cur`、`moved` 四个指针 |

## 关键知识点与面试追问

### `dummy` 头节点为什么不可省？

当 `left = 1` 时，区间第一个节点就是头节点，「区间前一个节点」不存在，`pre` 无处可指，返回值也会随反转改变。`dummy` 统一了这两种情况：`pre` 从 `dummy` 出发走 $left - 1$ 步永远有落点，返回 `dummy.next` 也永远正确。这是链表题「虚拟头节点消特判」的典型应用。

### 三指针迭代（LC 206 写法）能直接用在区间上吗？

能，但要额外处理接缝：先把区间内部按 LC 206 的方式翻转，记下进入区间前的节点和区间尾的后继，最后把两边接上。正确分支更多、边界更碎；头插法把「翻转」和「接缝」合并成同一种摘插动作，代码更短。面试讲清两者的取舍即可，这和「206 反转为什么必须先存 nxt」是同一类指针细节。

**参考资料**：[LeetCode 92. 反转链表 II](https://leetcode.cn/problems/reverse-linked-list-ii/)。
