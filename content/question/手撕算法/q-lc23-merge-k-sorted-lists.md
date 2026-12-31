{"id":"q-lc23-merge-k-sorted-lists","title":"LeetCode 23：合并 K 个升序链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 23 合并 K 个升序链表（优先级 A·困难）：小顶堆保存每条链表尚未取出的头节点，每次弹出最小值接到结果尾部并补入同链表后继，堆元组用链表下标打破值相等；时间 O(N log k)、空间 O(k)。另含分治两两合并解法。","tags":["手撕算法","LeetCode","LC 23","堆","分治"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 23 题","factStatus":"LeetCode 23 原题，难度困难，题面、示例与约束取自 LeetCode 中文站；堆解法与分治解法均为纯标准库 Python，已在三组官方示例、空链表边界与 100 组随机链表上临时对拍验证（未落盘）。","updatedAt":"2026-12-31T09:00:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc23-merge-k-sorted-lists`
- **对应原题**：LeetCode 23. 合并 K 个升序链表（困难）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/merge-k-sorted-lists/)｜[英文站](https://leetcode.com/problems/merge-k-sorted-lists/)
- **考点**：堆、分治、链表归并
- **优先级**：A · 困难

### 题目描述

给你一个链表数组 `lists`，其中每个链表都已经按**升序**排列。请将所有链表合并到一个升序链表中，返回合并后的链表。

约束：链表个数 $k = lists.length$，$0 \le k \le 10^4$；每条链表长度 $0 \le lists[i].length \le 500$；节点值 $-10^4 \le val \le 10^4$；所有链表节点总数不超过 $10^4$。

**LeetCode 方法名**：`mergeKLists(lists)`，传入链表头节点数组 `lists`，返回合并后的链表头节点；没有任何节点时返回 `None`（题面数组形式输出为空列表 `[]`）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `lists = [[1,4,5],[1,3,4],[2,6]]` | `[1,1,2,3,4,4,5,6]` | 三条有序链表逐节点取最小值 |
| `lists = []` | `[]` | 没有任何链表，直接返回空 |
| `lists = [[]]` | `[]` | 只有一条空链表，结果仍为空 |

## 题目分析

最直接的想法是复用"合并两条有序链表"：先合并前两条，再把结果和第三条合并……但每次合并都要把已经变长的结果链表重新扫一遍，$k$ 很大时会退化到 $O(kN)$。题目难点在于**每次只从 $k$ 个候选里挑一个最小值**，而不是反复重扫整条结果链。

### 1. 为什么用堆

合并后的下一个节点，一定来自 $k$ 条链表**当前头节点**中的最小值。也就是说候选集合大小固定为 $k$，每次操作是"取最小、再补进一个新候选"。

小顶堆恰好支持这两种操作：插入和弹出堆顶都是 $O(\log k)$。把所有非空链表的头节点入堆，之后循环执行：

1. 弹出堆顶节点，它就是当前全局最小值，接到结果链表尾部；
2. 如果这个节点还有 `next`，把它的后继入堆，代表这条链表的新候选头。

总共有 $N$ 个节点，每个节点入堆、出堆各一次，时间 $O(N \log k)$，堆里最多同时存 $k$ 个节点。

### 2. 两个容易踩的实现细节

- **元组需要下标打破平局**：Python 的 `heapq` 是纯小顶堆，通常存 `(val, node)`；当两条链表头节点值相等时，元组比较会去比较 `ListNode` 对象，直接报 `TypeError`。改成 `(val, i, node)`，`i` 是链表下标即可。同一时刻每条链表在堆里最多只有一个节点，因此下标不会重复，比较到第二项就能分出大小，永远不会落到节点对象上。
- **虚拟头节点 `dummy`**：结果链表的第一个节点同样没有前驱，用 `dummy` 作为哨兵、`tail` 从 `dummy` 出发，所有节点都走同一套 `tail.next = node; tail = node` 的接法，最后返回 `dummy.next` 即可；全程为空时自然返回 `None`。

### 3. 图示推演

![LC 23 小顶堆合并示意：三条链表 1 4 5、1 3 4、2 6 的头节点 1、1、2 入堆；四步中依次弹出 1 并补入 4、弹出 1 并补入 3、弹出 2 并补入 6、弹出 3 并补入 4，最后得到 1 1 2 3 4 4 5 6](/media/q-lc23-merge-k-sorted-lists.svg)

图 1　`k = 3` 时的堆合并过程。橙色是当前入堆的候选头节点，每次只把被弹出节点的后继补回堆；绿色是已经按序输出的结果。

### 4. 另一种思路：分治两两合并

如果不想用堆，也可以把 $k$ 条链表两两配对合并：第一轮合并 $k/2$ 对，得到 $k/2$ 条有序链表；第二轮再两两合并……共约 $\log_2 k$ 轮，每轮所有节点恰好被扫描一次，总时间同样是 $O(N \log k)$。堆更贴合"在线取最小"的模型，分治则指针操作更简单、常数更小。

## 参考回答

```python
import heapq


class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def merge_k_lists(lists):
    heap = []
    for i, node in enumerate(lists):
        if node is not None:
            heapq.heappush(heap, (node.val, i, node))

    dummy = ListNode(0)
    tail = dummy

    while heap:
        val, i, node = heapq.heappop(heap)
        tail.next = node
        tail = node
        if node.next is not None:
            # 同一条链表的下一个节点继续用下标 i 作为平局标识
            heapq.heappush(heap, (node.next.val, i, node.next))

    return dummy.next
```

提交 LeetCode 时将函数名改为 `mergeKLists`，`ListNode` 使用官方定义。

### 另一种解法：分治法两两合并

复用上面的 `ListNode` 定义，合并两条有序链表的 `merge_two` 与主流程都不需要额外 `import`：

```python
def merge_two(a, b):
    dummy = ListNode(0)
    tail = dummy
    while a is not None and b is not None:
        if a.val <= b.val:
            tail.next = a
            a = a.next
        else:
            tail.next = b
            b = b.next
        tail = tail.next
    tail.next = a if a is not None else b
    return dummy.next


def merge_k_lists(lists):
    if not lists:
        return None
    while len(lists) > 1:
        merged = []
        for i in range(0, len(lists), 2):
            if i + 1 < len(lists):
                merged.append(merge_two(lists[i], lists[i + 1]))
            else:
                merged.append(lists[i])   # 落单的链表直接带入下一轮
        lists = merged
    return lists[0]
```

分治版要注意两个边界：`lists` 为空要直接返回 `None`；每轮配对时若当前轮链表个数是奇数，最后一条没有搭档，必须原样放进下一轮，否则会丢链表。

## 复杂度分析

| 指标 | 复杂度 | 计算依据 |
| --- | --- | --- |
| 堆解法时间 | $O(N \log k)$ | 共 $N$ 个节点，每个节点入堆、出堆各一次，堆大小不超过 $k$，单次操作 $O(\log k)$ |
| 堆解法空间 | $O(k)$ | 堆中最多同时保存 $k$ 条链表的当前头节点；`dummy` 与几个指针为 $O(1)$ |
| 分治解法时间 | $O(N \log k)$ | 每轮把所有节点扫描合并一次，链表条数每轮减半，共 $\lceil \log_2 k \rceil$ 轮 |
| 分治解法空间 | $O(k)$ | 每轮保存合并后的链表头数组，最大 $O(k)$；合并操作本身只用常数个指针 |

其中 $N$ 为所有链表的节点总数，$k$ 为链表条数（$k = 0$ 或 $1$ 时退化为 $O(1)$ / $O(N)$ 的常数级处理）。

## 关键知识点与面试追问

### 1. 逐个合并、小顶堆、分治两两合并，三种做法怎么选？

逐个合并每次重扫已有结果，最坏 $O(kN)$，只适合 $k$ 很小的情况；堆和分治都是 $O(N \log k)$，其中堆每次操作带对数级的堆调整，分治只做指针比较，通常常数更小。但如果所有链表不是一次给全、而是流式逐条到达，分治需要等全部链表到齐，堆则可以来一条入一条、边收边输出，更适合在线场景。

### 2. $k = 10^4$ 但绝大多数链表为空，堆会不会被撑爆？

不会。只有非空链表才会入堆，所以堆的实际大小不超过 $\min(k, N)$，空链表根本不会进入堆。实现上也可以在循环前过滤掉 `None`。另外若一次性建堆，可以用 `heapq.heapify` 对非空头节点列表建堆，把建堆从逐个 `heappush` 的 $O(k \log k)$ 降到 $O(k)$，不过整体复杂度仍由 $N$ 次弹出主导。

### 3. 如果要求不能修改传入的链表节点，代码要怎么改？

当前两种解法都是直接改写节点的 `next` 指针，会把输入链表"拼"成新链表。若输入必须保持不变，需要在弹出/合并时新建 `ListNode(val)` 再接到结果后面，额外空间从 $O(k)$ 变为 $O(N)$，时间仍是 $O(N \log k)$。

**参考资料**：[LeetCode 23 题解区](https://leetcode.cn/problems/merge-k-sorted-lists/solution/)。
