{"id":"q-lc148-sort-list","title":"LeetCode 148：排序链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 148 排序链表（优先级 B·中等）：用归并排序，快慢指针找中点并断开成两条链表，递归排序后两两归并；另给自底向上迭代版满足 O(1) 空间进阶要求。时间 O(n log n)。","tags":["手撕算法","LeetCode","LC 148","归并排序"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 40 题","factStatus":"LeetCode 148 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；两种参考实现为纯标准库 Python，已用临时脚本在 3000 组随机链表（含空表、单节点、重复值、负数）上与 sorted 对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T08:40:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc148-sort-list`
- **对应原题**：LeetCode 148. 排序链表（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/sort-list/)｜[英文站](https://leetcode.com/problems/sort-list/)
- **考点**：归并排序、链表、快慢指针
- **优先级**：B · 中等

### 题目描述

给你链表的头结点 `head`，请将其按升序排列并返回排序后的链表。

- 链表中节点的数目在范围 $1 \le n \le 5 \times 10^4$ 内
- $-10^4 \le \text{Node.val} \le 10^4$
- **进阶**：可以在 $O(n \log n)$ 时间复杂度和常数级空间复杂度下，对链表进行排序吗？

**LeetCode 方法名**：`sortList`，传入头节点 `head`，返回排序后的头节点。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `head = [4,2,1,3]` | `[1,2,3,4]` | 升序排列 |
| `head = [-1,5,3,4,0]` | `[-1,0,3,4,5]` | 含负数 |
| `head = [1]` | `[1]` | 单节点直接返回 |

## 题目分析

数组排序常用的快排、堆排依赖按下标随机访问，在链表上不好写；归并排序只需要顺着链表顺序扫描，合并时改指针即可，不需要额外数组，所以链表排序几乎都选归并。核心就两步：**切半**与**归并**。

### 1. 快慢指针找中点并断开

令 `slow, fast = head, head.next`，只要 `fast and fast.next` 就让 `slow` 走 1 步、`fast` 走 2 步。循环结束时 `slow` 停在左半的最后一个节点：$n$ 为偶数时正好对半切（4 个节点切成 2+2），$n$ 为奇数时左半多一个（3 个节点切成 2+1）。取 `mid = slow.next`，再令 `slow.next = None` 把链表断成两条，分别递归排序。

这个初始化比 `slow, fast = head, head` 更省心：长度 $\ge 2$ 时循环至少推进一次，且两半都非空、长度严格变小，递归一定能到底（长度 1 直接返回）。

### 2. 归并两个有序链表

用虚拟头 `dummy` 作起点，每次取 `a`、`b` 两表头中较小的接到 `tail` 后面；**相等时取左侧**（`a.val <= b.val`），这样相同值的原有先后顺序不变，排序是稳定的。某一侧走完后，把另一侧剩下的整段直接接上即可。

![链表归并排序示例：head=[4,2,1,3] 先由慢指针停在 2 处拆成 [4,2] 与 [1,3]，再各拆成单节点；回溯时先合成 [2,4] 和 [1,3]，最后合成 [1,2,3,4]](/media/q-lc148-sort-list.svg)

图 1　自顶向下切分到单节点，回溯时逐层归并；蓝色与黄色区分两半，绿色为已排好序的段。

## 参考回答

### 解法一：自顶向下递归

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def merge(a, b):
    dummy = ListNode(0)
    tail = dummy
    while a and b:
        if a.val <= b.val:   # 相等取左侧，保持排序稳定
            tail.next = a
            a = a.next
        else:
            tail.next = b
            b = b.next
        tail = tail.next
    tail.next = a if a else b
    while tail.next:         # 走到合并后链表的末尾，返回头尾方便串联
        tail = tail.next
    return dummy.next, tail


def sort_list(head):
    if head is None or head.next is None:
        return head
    slow, fast = head, head.next
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
    mid = slow.next
    slow.next = None         # 断成两条独立链表

    left = sort_list(head)
    right = sort_list(mid)
    return merge(left, right)[0]
```

`merge` 顺带返回合并后链表的尾节点，是给下面的迭代版复用；递归版只用它的第一个返回值。提交 LeetCode 时把函数名改成 `sortList`，`ListNode` 用官方定义。

### 另一种解法：自底向上迭代（$O(1)$ 空间）

不递归，而是先数出长度，再按步长 `step = 1, 2, 4, ...` 把链表切成长度不超过 `step` 的小段两两归并：第一轮把相邻单节点合成有序的 2 节点段，第二轮把相邻 2 节点段合成 4 节点段，直到 `step >= length`。整轮扫描时 `prev` 指向待合并段的前驱，`cur` 指向下一段的起点，合并后把 `prev` 移到该段末尾，再处理下一段。

```python
def sort_list_iter(head):
    if head is None or head.next is None:
        return head
    length = 0
    cur = head
    while cur:
        length += 1
        cur = cur.next

    dummy = ListNode(0, head)
    step = 1
    while step < length:
        prev, cur = dummy, dummy.next
        while cur:
            left = left_tail = cur
            for _ in range(step - 1):          # 切出左半，最多 step 个节点
                if left_tail.next is None:
                    break
                left_tail = left_tail.next
            right = left_tail.next
            left_tail.next = None              # 断开左半

            tail = right
            for _ in range(step - 1):          # 切出右半，最多 step 个节点
                if tail is None or tail.next is None:
                    break
                tail = tail.next
            nxt = tail.next if tail else None  # 先记住下一段的起点
            if tail:
                tail.next = None               # 断开右半

            prev.next, prev = merge(left, right)
            cur = nxt
        step *= 2
    return dummy.next
```

尾部不足 `step` 个节点时按实际长度切分即可，右半可能为空，`merge` 会直接接上左半，不需要特殊判断。

## 复杂度分析

| 解法 | 时间 | 空间 | 依据 |
| --- | --- | --- | --- |
| 自顶向下递归 | $O(n \log n)$ | $O(\log n)$ | 每层把全部节点各处理一次，共切分 $\log n$ 层；递归调用栈深度等于层数 |
| 自底向上迭代 | $O(n \log n)$ | $O(1)$ | 步长每次翻倍，共 $\log n$ 轮，每轮把整条链表归并一遍；只用固定几个指针，无递归栈 |

$n$ 为链表节点数；两种解法都只修改原有节点的 `next` 指针，不新建节点，归并本身的空间开销为 $O(1)$。

## 关键知识点与面试追问

### 1. 两种解法怎么选？

面试中先写递归版：代码短、边界少，能稳定体现「快慢指针找中点 + 合并两个有序链表」两个核心点。若面试官点出进阶要求「常数级空间」，再把迭代版补上：它本质是把递归的切分层数从下往上展开，代价是切分段的指针操作更繁琐，写错的风险更高。实际口头表达时说清「迭代只是省掉递归栈，合并逻辑完全共用」即可。

### 2. 为什么不用快速排序或堆排序？

快排需要双向移动指针并做分区交换，在单链表上既别扭又容易退化到 $O(n^2)$；堆排需要按下标随机访问父子节点，链表上定位代价高。归并排序恰好只需要顺序遍历和改指针，且链表合并无需像数组那样申请辅助空间，是链表排序的自然选择。

**参考资料**：[LeetCode 148 题解区](https://leetcode.cn/problems/sort-list/solution/)。
