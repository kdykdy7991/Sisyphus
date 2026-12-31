{"id":"q-lc21-merge-two-sorted-lists","title":"LeetCode 21：合并两个有序链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 21 合并两个有序链表（优先级 S·简单）：dummy 哑结点 + tail 尾指针，每轮比较两条链表当前头节点、把较小者接到 tail 后面，一条摘空后把另一条剩余部分整段接上，返回 dummy.next；只改指针不新建节点，时间 O(n+m)、空间 O(1)。另给递归写法，说明调用栈空间与递归深度限制。","tags":["手撕算法","LeetCode","LC 21","链表","双指针"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 10 题","factStatus":"LeetCode 21 原题，难度简单，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，迭代与递归两版已在随机数据上与 sorted 结果对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T07:16:05.000Z"}

## 题目信息

- **题目 ID**：`q-lc21-merge-two-sorted-lists`
- **对应原题**：LeetCode 21. 合并两个有序链表（简单）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/merge-two-sorted-lists/)｜[英文站](https://leetcode.com/problems/merge-two-sorted-lists/)
- **考点**：链表、双指针、哑结点
- **优先级**：S · 简单

### 题目描述

将两个升序链表合并为一个新的**升序**链表并返回。新链表是通过拼接给定的两个链表的所有节点组成的。

- 两个链表的节点数目范围是 `[0, 50]`
- `-100 <= Node.val <= 100`
- `list1` 和 `list2` 均按**非递减顺序**排列

**LeetCode 方法名**：`mergeTwoLists`，传入两个头节点 `list1`、`list2`，返回合并后的头节点。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `list1 = [1,2,4]`，`list2 = [1,3,4]` | `[1,1,2,3,4,4]` | 两条链表交错合并 |
| `list1 = []`，`list2 = []` | `[]` | 两条都为空 |
| `list1 = []`，`list2 = [0]` | `[0]` | 一条为空，结果就是另一条 |

## 题目分析

### 1. 每一步该选谁

两条链表都已升序，合并后链表的第一个节点必然是两条链表头节点中较小的那个；摘走一个之后，剩下的问题结构完全一样——还是「合并两条升序链表」。所以整个算法就是一句话：**每轮比较两条链表的当前头节点，把较小的摘下来接到结果末尾**。

### 2. 哑结点：省掉「第一个节点接在哪」的特判

结果链表初始为空，第一个节点没有「前一个节点」可以接。不用哑结点，每轮都得先判断「结果链表是不是空的」，多一处特判。先放一个不存有效数据的 `dummy` 节点，再用 `tail` 指向已合并部分的最后一个节点，初始 `tail = dummy`；这样每个节点（包括第一个）都统一执行 `tail.next = 较小节点`。最后返回 `dummy.next`，正好跳过哑结点。两条链表都为空时 `dummy.next` 就是 `None`，空输入不需要任何额外处理。

### 3. 一条摘空，另一条整段接上

某条链表被摘空后，另一条剩下的部分本身升序，而且每个值都不小于已合并部分的最后一个值，不需要再逐个比较，直接 `tail.next = 剩余头节点` 一次接完。这也是循环条件写成 `while p1 and p2` 的原因：任一为空就退出，收尾交给循环外那一行。

### 4. 手算一遍

`list1 = [1,2,4]`，`list2 = [1,3,4]`：

| 轮次 | 比较 | 摘下的节点 | 已合并部分 |
| --- | --- | --- | --- |
| 1 | 1 ≤ 1 | list1 的 1 | 1 |
| 2 | 2 > 1 | list2 的 1 | 1→1 |
| 3 | 2 ≤ 3 | list1 的 2 | 1→1→2 |
| 4 | 4 > 3 | list2 的 3 | 1→1→2→3 |
| 5 | 4 ≤ 4 | list1 的 4 | 1→1→2→3→4 |
| 收尾 | list1 已空 | — | 整段接上 list2 剩余的 4 |

相等时取哪条都能得到正确结果，这里约定取 `list1`，对应代码里的 `<=`。

![合并过程三个快照：初始时 dummy 与 tail 重合，p1、p2 分别指向两条链表头；第 2 轮后已合并部分为 1→1，tail 指向第二个 1，两条链表各剩两个节点；全部完成时六个节点接成一串，p1、p2 均为 None，返回 dummy.next；底部列出每轮三步](/media/q-lc21-merge-two-sorted-lists.svg)

图 1　三个快照看完整过程：绿色是已合并部分，`tail` 始终停在它的末尾，`p1`、`p2` 各自前移。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def merge_two_lists(list1, list2):
    dummy = ListNode()             # 哑结点：让第一个节点也有「前一个节点」可接
    tail = dummy                   # tail 指向已合并部分的最后一个节点
    p1, p2 = list1, list2

    while p1 and p2:
        if p1.val <= p2.val:       # 相等时先取 list1，保持稳定
            tail.next = p1
            p1 = p1.next
        else:
            tail.next = p2
            p2 = p2.next
        tail = tail.next

    tail.next = p1 if p1 else p2   # 剩下的整段接上，不用再逐个比较
    return dummy.next              # 跳过哑结点
```

几个说明：

- 全程只改 `next` 指针，不新建节点，题目说的「拼接」就是这个意思。
- 提交 LeetCode 时把函数名改成 `mergeTwoLists` 即可，`ListNode` 用官方定义。

### 另一种解法：递归

「摘走较小头节点，剩下的交给同样结构的子问题」天然就是递归：

```python
def merge_two_lists_recursive(list1, list2):
    if list1 is None:              # 一条为空，另一条整段就是答案
        return list2
    if list2 is None:
        return list1
    if list1.val <= list2.val:
        list1.next = merge_two_lists_recursive(list1.next, list2)
        return list1
    else:
        list2.next = merge_two_lists_recursive(list1, list2.next)
        return list2
```

每层只决定「当前谁当头」，把其余节点交给下一层。调用栈深度等于节点总数，空间 $O(n+m)$；本题节点总数不超过 100，不会触发 Python 约 1000 层的递归上限，但链表更长时迭代写法更稳妥。面试默认写迭代，递归作为追问储备。

## 复杂度分析

| 解法 | 时间 | 空间 | 依据 |
| --- | --- | --- | --- |
| 迭代（主解法） | $O(n+m)$ | $O(1)$ | 每轮恰好摘走一个节点，共 $n+m$ 轮，每轮常数次赋值；只有 `dummy`、`tail`、`p1`、`p2` 四个指针，不新建节点 |
| 递归 | $O(n+m)$ | $O(n+m)$ | 每层处理一个节点；调用栈深度等于节点总数 |

$n$、$m$ 是两条链表的长度。本题节点总数不超过 100，两种写法都轻松通过。

## 关键知识点与面试追问

### 1. 相等时为什么用 `<=` 而不是 `<`？

两者都能得到正确的升序结果。`<=` 让相等时优先取 `list1`，保持相等节点在原来两条链表中的先后顺序，也就是「稳定性」。节点只带一个 `val` 时看不出差别，但节点携带附加数据（比如外部排序里的一条记录）时稳定性就有实际意义；归并排序的 merge 步骤同样约定相等取左半。

### 2. 合并后原来的两条链表还在吗？

不在了。节点被重新接线，原头节点虽然还能访问，但顺着 `next` 走到的已经是合并后的链路。调用方如果还要用原链表，必须先复制节点再合并。这正是空间 $O(1)$ 的代价：原地复用节点。

### 3. 这道题和哪些题是同一个模板？

- [LeetCode 88：合并两个有序数组](#/doc/q-lc88-merge-sorted-array)：数组版，从后往前填避免覆盖。
- [LeetCode 23：合并 K 个升序链表](#/doc/q-lc23-merge-k-sorted-lists)：两两合并（分治）或最小堆，两两合并的每一步就是本题。
- 归并排序的 merge 步骤、外部排序的多路归并，底层都是这个「每次取最小」的过程。

**参考资料**：[LeetCode 21 题解区](https://leetcode.cn/problems/merge-two-sorted-lists/solution/)。