{"id":"q-lc206-reverse-linked-list","title":"LeetCode 206：反转链表","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"对应 LeetCode 206 反转链表（简单、优先级 S）：用 prev / cur / nxt 三个指针迭代，逐个把 next 指向反过来；讲清为何必须先存 nxt、为何 prev 初始化为 None、循环何时结束，并给出基础、空链表与单节点边界、原地反转、两次反转四组 assert 测试与复杂度分析。","tags":["手撕算法","LeetCode","LC 206","链表","指针操作"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 3 题；对应 LeetCode 206 反转链表（简单）；参考实现与测试已在本机实际运行验证。","factStatus":"题目为 LeetCode 206 原题，难度简单，题面、示例与约束取自 LeetCode 中文站。Python 参考实现与四组 assert 测试已在本机多次运行通过。","updatedAt":"2026-12-29T01:57:32.000Z"}

## 题目信息

- **题目 ID**：`q-lc206-reverse-linked-list`
- **对应原题**：[LeetCode 206. 反转链表（Reverse Linked List）](https://leetcode.cn/problems/reverse-linked-list/) · 难度：简单 · [英文原题](https://leetcode.com/problems/reverse-linked-list/)
- **优先级**：S
- **考点**：链表、指针操作、原地反转
- **LeetCode 方法名**：`reverseList`，传入头节点，返回反转后的头节点

### 题目描述

给你单链表的头节点 `head`，请你反转链表，并返回反转后的链表。

**约束**：

- 链表中节点的数目范围是 `[0, 5000]`
- `-5000 <= Node.val <= 5000`

**进阶**：链表可以选用迭代或递归方式完成反转。你能否用 $O(1)$ 的额外空间解决？

| 示例 | 输入 | 输出 | 说明 |
| --- | --- | --- | --- |
| 1 | `head = [1,2,3,4,5]` | `[5,4,3,2,1]` | |
| 2 | `head = [1,2]` | `[2,1]` | |
| 3 | `head = []` | `[]` | 空链表反转后仍为空 |

## 题目分析

链表只能顺着 `next` 往后走，节点里没有「前一个节点」的引用。反转链表做的事只有一件：**把每个节点的 `next` 从「指向后一个」改成「指向前一个」**。

难点在于改写顺序。`cur.next = prev` 一旦执行，`cur` 原来的后继节点就再也找不到了，链表从那里断开。所以必须先把它存下来，这就是第三个指针 `nxt` 的作用。

| 指针 | 含义 |
| --- | --- |
| `prev` | 已反转部分的头节点 |
| `cur` | 当前正在处理的节点 |
| `nxt` | 暂存 `cur` 原来的下一个节点 |

每轮循环按固定顺序做四件事，顺序不能调换：

1. `nxt = cur.next`：先存后继
2. `cur.next = prev`：反转当前节点的指向
3. `prev = cur`：已反转部分扩大一个节点
4. `cur = nxt`：前进到下一个未处理的节点

![反转链表执行过程：四行依次为初始、第 1 轮后、第 2 轮后、全部完成；节点位置不变，绿色为已反转、蓝色为未处理，None 从右侧逐步移到左侧，底部列出每轮循环的四个步骤](/media/q-lc206-reverse-linked-list.svg)

图 1　三指针逐轮反转：节点位置始终不变，只有边的方向在变。

以 `1 → 2 → 3 → 4 → 5` 为例：

| 轮次 | 执行前的 `cur` | 存下的 `nxt` | 反转后的边 | 执行后 `prev` / `cur` |
| --- | --- | --- | --- | --- |
| 1 | 1 | 2 | `1.next = None` | 1 / 2 |
| 2 | 2 | 3 | `2.next = 1` | 2 / 3 |
| 3 | 3 | 4 | `3.next = 2` | 3 / 4 |
| 4 | 4 | 5 | `4.next = 3` | 4 / 5 |
| 5 | 5 | None | `5.next = 4` | 5 / None |

第 5 轮结束后 `cur` 为 `None`，循环结束。此时 `prev` 指向原来的尾节点 5，它就是反转后的新头节点。

`prev` 初始化为 `None`，正好让原来的头节点 1 反转后指向 `None`，成为新的尾节点。

**为什么选迭代**：三个指针、四个赋值，代码固定好记，额外空间只有三个指针。

## 参考回答

```python
class ListNode:
    """LeetCode 官方链表节点定义。"""

    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next


def reverse_list(head):
    prev = None
    cur = head

    while cur:
        nxt = cur.next      # 先存下原来的后继，否则改写 next 后就找不到了
        cur.next = prev     # 反转当前节点的指向
        prev = cur          # 已反转部分的头前移
        cur = nxt           # 前进到下一个未处理的节点

    # cur 为 None 说明全部节点处理完，prev 是原来的尾节点，即新的头
    return prev
```

## 测试代码

测试覆盖基础场景、边界场景、原地反转和两次反转。以下代码可以直接追加到上述实现后面运行；只用标准库 `assert`，不依赖第三方测试框架。

```python
def build(values):
    """由列表构造链表，返回头节点。"""
    head = None
    for val in reversed(values):
        head = ListNode(val, head)
    return head


def to_list(head):
    """把链表转回列表，便于断言。"""
    values = []
    while head:
        values.append(head.val)
        head = head.next
    return values


def test_basic():
    """典型场景：示例 1 与示例 2。"""
    assert to_list(reverse_list(build([1, 2, 3, 4, 5]))) == [5, 4, 3, 2, 1]
    assert to_list(reverse_list(build([1, 2]))) == [2, 1]
    print("基础功能测试通过")


def test_boundary():
    """边界场景：空链表与单节点。"""
    assert reverse_list(None) is None
    assert to_list(reverse_list(build([7]))) == [7]
    print("边界情况测试通过")


def test_in_place():
    """原地反转：不新建节点，原头节点反转后变成尾节点。"""
    head = build([1, 2, 3])
    old_head = head

    new_head = reverse_list(head)

    assert new_head.val == 3
    assert new_head is not old_head
    assert old_head.next is None          # 常见错误：忘记让原头节点指向 None
    assert to_list(new_head) == [3, 2, 1]
    print("原地反转测试通过")


def test_reverse_twice():
    """反转两次应恢复原样，说明没有丢节点也没有成环。"""
    assert to_list(reverse_list(reverse_list(build([1, 2, 3, 4])))) == [1, 2, 3, 4]
    print("两次反转测试通过")


if __name__ == "__main__":
    test_basic()
    test_boundary()
    test_in_place()
    test_reverse_twice()
```

预期输出：

```
基础功能测试通过
边界情况测试通过
原地反转测试通过
两次反转测试通过
```

上述代码已在本机运行验证通过。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 每个节点恰好进入一次循环体，循环体只有 4 次赋值 |
| 空间 | $O(1)$ | 只用 `prev`、`cur`、`nxt` 三个指针，不新建节点 |

## 关键知识点与面试追问

### 1. 递归怎么写？为什么空间不是 $O(1)$？

```python
def reverse_list(head):
    if head is None or head.next is None:
        return head

    new_head = reverse_list(head.next)   # 先把后面的链表反转好
    head.next.next = head                # 让下一个节点指回自己
    head.next = None                     # 自己的 next 置空，避免成环
    return new_head
```

递归一路走到最后一个节点，它就是新的头节点；回溯时逐层把「下一个节点的 `next`」改回自己，再把自己的 `next` 置空。

调用栈深度等于链表长度 $n$，所以空间是 $O(n)$。Python 默认递归深度上限约 1000，链表过长会抛 `RecursionError`；迭代写法没有这个风险。

### 2. 能不能用一行赋值写完循环体？

可以：

```python
cur.next, prev, cur = prev, cur, cur.next
```

Python 的多重赋值会**先把右侧全部求值**并存成元组，再依次赋值给左侧。因此右侧的 `cur.next` 取的是修改前的旧值，语义与四行写法完全一致。但这种写法可读性差，笔试中建议仍写成四行，便于检查顺序。

### 3. 这道题在哪些链表题里会复用？

- [LeetCode 92：反转链表 II](#/doc/q-lc92-reverse-linked-list-ii)：先走到 `left` 的前一个节点，对中间一段做本题的反转，再把两端接回去。
- [LeetCode 25：K 个一组反转链表](#/doc/q-lc25-reverse-nodes-in-k-group)：每 `K` 个节点做一次本题的反转，再把各段依次接好。

**参考资料**：[LeetCode 206. 反转链表](https://leetcode.cn/problems/reverse-linked-list/)、[LeetCode 官方题解（迭代与递归）](https://leetcode.cn/problems/reverse-linked-list/solution/fan-zhuan-lian-biao-by-leetcode-solution-d1k2/)。
