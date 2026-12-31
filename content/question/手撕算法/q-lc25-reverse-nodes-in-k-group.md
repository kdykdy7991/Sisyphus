{"id":"q-lc25-reverse-nodes-in-k-group","title":"LeetCode 25：K 个一组翻转链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 25 K 个一组翻转链表（优先级 A·困难）：用虚拟头节点 dummy 统一第一组的前驱；每轮先向后探测 k 个节点，不足则直接返回，够则复用三指针反转这一段（prev 初始化为 nxt，使新尾自动接上下一组），再把 pre.next 指向新头、pre 移到新尾。时间 O(n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 25","链表","指针操作"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 5 题","factStatus":"LeetCode 25 原题，难度困难，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在示例与多组随机链表上临时对拍验证（未落盘）。","updatedAt":"2026-12-31T08:05:25.000Z"}

## 题目信息

- **题目 ID**：`q-lc25-reverse-nodes-in-k-group`
- **对应原题**：LeetCode 25. K 个一组翻转链表（困难）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/reverse-nodes-in-k-group/)｜[英文站](https://leetcode.com/problems/reverse-nodes-in-k-group/)
- **考点**：链表、指针操作、分组反转
- **优先级**：A · 困难

### 题目描述

给你链表的头节点 `head`，每 `k` 个节点一组进行翻转，并返回修改后的链表。

- `k` 是一个正整数，且小于或等于链表的长度；
- 如果节点总数不是 `k` 的整数倍，那么请将最后剩余的节点保持原有顺序；
- 不能只是改变节点内部的值，而是需要实际进行节点交换。

约束：$1 \le k \le n \le 5000$，$0 \le \text{Node.val} \le 1000$，$n$ 为链表节点数。

**LeetCode 方法名**：`reverseKGroup`，传入头节点 `head` 与整数 `k`，返回翻转后的头节点。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `head = [1,2,3,4,5]`, `k = 2` | `[2,1,4,3,5]` | 前两组各 2 个节点翻转，剩下的 `5` 不足 2 个，保持原样 |
| `head = [1,2,3,4,5]`, `k = 3` | `[3,2,1,4,5]` | 第一组 3 个翻转，剩下的 `[4,5]` 不足 3 个，保持原样 |
| `head = [1,2,3,4,5]`, `k = 1` | `[1,2,3,4,5]` | 每组 1 个节点，翻转等于不动 |

## 题目分析

把链表按每 `k` 个节点切成一段，每段复用 [LeetCode 206：反转链表](#/doc/q-lc206-reverse-linked-list) 的三指针反转，再把各段首尾接回去。真正难的是**探测**和**接头**，而不是反转本身。

### 1. 先探测，再反转

反转一旦开始就会改写 `next`，如果走到一半发现剩余节点不足 `k` 个，再把指针改回去很麻烦。所以每轮先从头往后数 `k` 个节点：数得到，才动手反转这一段；数不到，说明剩下的不足 `k` 个，直接把已处理部分接上剩余部分返回。

### 2. 接头要理清四个位置

设上一组反转后的尾节点是 `pre`，本组从 `pre.next` 开始。探测到第 `k` 个节点记为 `group_tail`（它反转后成为本组的新头），它的下一个节点是 `nxt`（下一组的头）：

| 位置 | 反转前 | 反转后 |
| --- | --- | --- |
| `pre` | 上一组的尾 | 不变，仍是上一组的尾 |
| `pre.next` | 本组的头 `group_head` | 应指向本组的新头 `group_tail` |
| `group_tail` | 本组的尾 | 变成新头，接在 `pre` 后面 |
| `group_head` | 本组的头 | 变成新尾，应指向 `nxt` |

第一组没有前驱，直接操作 `head` 就得单独讨论。加一个虚拟头节点 `dummy` 指向 `head`，令 `pre = dummy`，所有组都用同一套接头逻辑，最后返回 `dummy.next` 即可。

### 3. 反转时让新尾自动接上下一组

普通反转把 `prev` 初始化为 `None`，于是原头节点（反转后的新尾）指向 `None`。这里把 `prev` 初始化为 `nxt`，从 `group_head` 反转到 `nxt` 前停止（`while cur is not nxt`）：反转完，`group_head`（新尾）的 `next` 自然就是 `nxt`，不用再单独接下一段；而 `prev` 正好停在 `group_tail`（新头），只要 `pre.next = group_tail`，再把 `pre` 移到 `group_head`，本组就处理完了。

### 4. 手算一遍

以 `1 → 2 → 3 → 4 → 5`、`k = 2` 为例：

| 轮次 | `pre` | 探测到的 `group_tail` | `nxt` | 反转段 | 本轮后链表 |
| --- | --- | --- | --- | --- | --- |
| 1 | `dummy` | `2` | `3` | `[1, 2]` | `dummy → 2 → 1 → 3 → 4 → 5` |
| 2 | `1` | `4` | `5` | `[3, 4]` | `dummy → 2 → 1 → 4 → 3 → 5` |
| 3 | `3` | 数 2 个时遇到 `None` | — | 不反转，直接返回 `dummy.next` | `2 → 1 → 4 → 3 → 5` |

第 3 轮从 `3` 往后只能数到 `5` 一个节点，`kth` 变为 `None`，说明剩余不足 `k` 个，保持 `3 → 5` 原样返回。

![四行链表快照：第 1 轮从 dummy 起探测 2 个节点，橙色圈出 1 和 2，标出 pre、group_head、kth=2、nxt=3；反转 1 与 2 时 prev 初值取 nxt=3，使新尾 1.next 自动指向 3，pre.next=2、pre 移到 1；第 2 轮同样反转 3 与 4 得 4、3，pre 移到 3；第 3 轮从 3 往后只剩 1 个节点不足 k=2，不反转，直接返回 dummy.next 得 2、1、4、3、5](/media/q-lc25-reverse-nodes-in-k-group.svg)

图 1　每轮先探测满 `k` 个再反转，新尾自动接上下一组，绿色为已翻转好的组。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def reverse_k_group(head, k):
    dummy = ListNode(0, head)   # 虚拟头，让第一组也有前驱
    pre = dummy                 # 上一组反转后的尾节点

    while True:
        # 先探测从 pre.next 起是否还有 k 个节点
        kth = pre
        for _ in range(k):
            kth = kth.next
            if kth is None:
                return dummy.next   # 剩余不足 k 个，保持原顺序

        group_head = pre.next   # 本组原来的头，反转后成为尾
        nxt = kth.next          # 下一组的头

        # 反转 [group_head, nxt)：prev 初值取 nxt，使新尾自动指向下一组
        prev, cur = nxt, group_head
        while cur is not nxt:
            tmp = cur.next
            cur.next = prev
            prev = cur
            cur = tmp

        # 接回链表：pre 指向新头 kth，pre 前进到本组新尾 group_head
        pre.next = kth
        pre = group_head
```

提交 LeetCode 时把函数名改成 `reverseKGroup`，`ListNode` 用官方定义。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 每个节点恰好被探测一次、反转一次，每次都是常数次指针操作 |
| 空间 | $O(1)$ | 只用了 `dummy` 和固定几个指针，迭代实现，无递归调用栈 |

$n$ 为链表节点数。探测循环和反转循环各走遍全部节点一次，因此是 $2n$ 量级，仍是 $O(n)$。

## 关键知识点与面试追问

### 1. 这道题和 LC 206、LC 92 是什么关系？

三道题的核心都是同一套三指针反转，差别只在「反转哪一段」和「怎么接回去」：[LeetCode 206](#/doc/q-lc206-reverse-linked-list) 反转整条链表，`prev` 初始化为 `None`；[LeetCode 92：反转链表 II](#/doc/q-lc92-reverse-linked-list-ii) 先定位到 `left` 的前驱，只反转 `[left, right]`；本题则反复反转定长区间。掌握 206 的四个赋值后，这两题只需额外处理边界定位与接头。

### 2. `k = 1` 或链表长度恰好等于 `k` 时代码还对吗？

都对。`k = 1` 时每组探测到 1 个节点，反转循环一次都不执行（`cur` 已经是 `nxt`），只是 `pre.next = kth`、`pre = group_head` 逐节点前进，最后返回原链表；链表长度恰好等于 `k` 时处理完唯一一组后，下一轮探测第一步就遇到 `None`，同样正确返回 `dummy.next`。虚拟头节点让这两种情况都不需要特判。

**参考资料**：[LeetCode 25 题解区](https://leetcode.cn/problems/reverse-nodes-in-k-group/solution/)。
