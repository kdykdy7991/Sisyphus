{"id":"q-lc143-reorder-list","title":"LeetCode 143：重排链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 143 重排链表（优先级 A·中等）：快慢指针找到中点并断开，三指针反转后半段，再像拉链一样交替合并两个半段；全程只改 next 指针、不交换节点值，时间 O(n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 143","链表综合"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 26 题","factStatus":"LeetCode 143 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现与数组替代解法均为纯标准库 Python，已在示例与 2000 组随机链表上对拍验证，并检查节点对象身份未被替换（临时运行，未落盘）。","updatedAt":"2026-12-31T08:45:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc143-reorder-list`
- **对应原题**：LeetCode 143. 重排链表（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/reorder-list/)｜[英文站](https://leetcode.com/problems/reorder-list/)
- **考点**：链表、快慢指针、反转链表、合并链表
- **优先级**：A · 中等

### 题目描述

给定一个单链表 `L` 的头节点 `head`，链表节点依次为 `L0 → L1 → … → Ln-1`。请将链表重新排列为：

`L0 → Ln → L1 → Ln-1 → L2 → Ln-2 → …`

不能只修改节点内部的值，必须实际交换节点，即调整 `next` 指针。

约束：

- 链表的节点数目范围为 $[1, 5 \times 10^4]$
- $1 \le \text{Node.val} \le 1000$

**LeetCode 方法名**：`reorderList`，传入头节点 `head`，原地修改链表，不返回任何值（返回 `None`）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `head = [1,2,3,4]` | `[1,4,2,3]` | 取 1、4、2、3 交替排列 |
| `head = [1,2,3,4,5]` | `[1,5,2,4,3]` | 取 1、5、2、4，中间节点 3 收尾 |
| `head = [1]` | `[1]` | 只有一个节点，无需重排 |

## 题目分析

目标排列可以拆成两个半段的**拉链式交错**：前半段保持原顺序，后半段倒序后逐个插到前半段节点之间。直接按这个目标拆解成三步：

1. **找中点并断开**：快慢指针 `slow`、`fast`，`fast` 每次走 2 步、`slow` 每次走 1 步，循环结束时 `slow` 停在前半段的最后一个节点。记录 `second = slow.next`，再把 `slow.next` 置为 `None`，链表就干净地分成两半。
2. **反转后半段**：对 `second` 执行标准的三指针反转，得到从原尾节点开始的后半段。
3. **交替合并**：`first` 从 `head` 出发，`second` 从反转后的新头出发，每次各取一个节点接在后面，直到 `second` 用完。

为什么必须“先断开再反转”？如果不断开，反转后半段时沿着 `next` 会一路走回前半段，把整条链表都反转；而且前半段尾部仍指向旧的后半段头，合并时容易形成环。断开之后两个半段互相独立，后续操作互不干扰。

以 `head = [1,2,3,4,5]` 为例：快慢指针让 `slow` 停在 `3`，断开后前半段是 `1 → 2 → 3`，后半段是 `4 → 5`；反转后半段得到 `5 → 4`；交替合并依次接上 `1、5、2、4`，最后剩下前半段的 `3`，结果为 `1 → 5 → 2 → 4 → 3`。

![LC 143 重排链表三步示意：找中点断开、反转后半段、交替合并得到 1 5 2 4 3](/media/q-lc143-reorder-list.svg)

图 1　以 `head = [1,2,3,4,5]` 为例的三步过程。蓝色是前半段 `first`，橙色是反转后的后半段 `second`。

实现时有两个边界细节：

- **前半段不能比后半段短**：`fast` 从 `head.next` 出发、`slow` 从 `head` 出发，循环结束时前半段长度为 $\lceil n/2 \rceil$，后半段长度为 $\lfloor n/2 \rfloor$。合并时只循环到 `second` 用完，剩余的前半段尾节点自然保留在末尾。如果前半段更短，`second` 会有节点剩下却已经没有 `first` 可以穿插。
- **合并前先保存后继**：修改 `first.next = second` 和 `second.next = first_next` 之前，必须先存下 `first_next` 与 `second_next`，否则原来的后继会丢失。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def reorder_list(head):
    if not head or not head.next:
        return

    # 1. 快慢指针找中点，slow 是前半段的最后一个节点
    slow, fast = head, head.next
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next

    # 2. 断开前后两半，反转后半段
    second = slow.next
    slow.next = None
    prev = None
    while second:
        nxt = second.next
        second.next = prev
        prev = second
        second = nxt
    second = prev

    # 3. 交替合并两个半段
    first = head
    while second:
        first_next = first.next
        second_next = second.next
        first.next = second
        second.next = first_next
        first = first_next
        second = second_next
```

提交 LeetCode 时把函数名改成 `reorderList`，`ListNode` 使用官方定义。节点数为 1 或 2 时也能正确处理：节点数为 2 时后半段只有一个节点，合并后顺序不变。

### 另一种解法：把节点存入数组，双指针重连

先把所有节点按顺序放进数组，再用左右两个下标 `i`、`j` 依次连接 `nodes[i] → nodes[j] → nodes[i+1] → …`，最后把中间节点的 `next` 置空。写法更直观，但需要 $O(n)$ 的额外空间。

```python
def reorder_list(head):
    if not head:
        return

    nodes = []
    cur = head
    while cur:
        nodes.append(cur)
        cur = cur.next

    i, j = 0, len(nodes) - 1
    while i < j:
        nodes[i].next = nodes[j]
        i += 1
        if i == j:
            break
        nodes[j].next = nodes[i]
        j -= 1
    nodes[i].next = None
```

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 找中点快慢指针走 $O(n)$，反转后半段走 $O(n/2)$，交替合并走 $O(n/2)$，各阶段都是线性扫描 |
| 空间 | $O(1)$ | 只使用了 `slow`、`fast`、`prev`、`first`、`second` 等常数个指针，迭代实现无递归栈；不计输入链表本身 |

其中 $n$ 为链表节点数。另一种数组解法时间为 $O(n)$，空间为 $O(n)$。

## 关键知识点与面试追问

### 1. 为什么题目强调不能只改节点值？

如果只要求最终的**值序列**正确，完全可以把值复制到数组里重排再写回节点，代码更短，但这样节点的身份和外部引用都被破坏了。例如其他指针或哈希表可能仍指向原来的节点对象，只改 `val` 会让这些引用指向错误的逻辑位置。题目要求实际调整 `next`，考的正是原地指针操作。

### 2. `fast` 从 `head` 还是 `head.next` 出发，有区别吗？

两种写法都能找到中点，但切分出的两半长度不同。本题写法让 `slow` 停在前半段最后一个节点，前半段长度 $\lceil n/2 \rceil$，后半段长度 $\lfloor n/2 \rfloor$。若让 `fast` 也从 `head` 出发，偶数长度时前半段会多一个节点，同样能完成合并；关键是保证前半段不短于后半段。面试时说明这一不变量，比死记初始化方式更可靠。

### 3. 递归写法可行吗？为什么这里更推荐迭代？

可以用递归：先递归到后半段，利用栈回溯时“从后往前”拿到节点，再与前半段交替合并。思路巧妙，但递归深度为 $n/2$，节点数达到 $5 \times 10^4$ 时会超过 Python 默认递归深度，需要手动调高 `sys.setrecursionlimit`，且栈空间为 $O(n)$。三步迭代法空间 $O(1)$、没有栈溢出风险，更适合面试书写。

**参考资料**：[LeetCode 143. 重排链表](https://leetcode.cn/problems/reorder-list/)。
