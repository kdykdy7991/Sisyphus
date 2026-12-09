{"id":"q-interview-217","title":"如何深拷贝带随机指针的链表，保证新旧节点不共享引用？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"先用旧节点到新节点的映射做深拷贝，再用节点交织省掉映射表。","tags":["算法","链表","哈希表","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:04:19.484Z","source":"《18_华林证券》面经，原条目 217。题设参照 LeetCode 138。","factStatus":"原面经记录题名，链表约束按 LeetCode 138 展开。Python 实现核对复制结构与节点身份。"}

## 题目信息

每个节点有整数值、`next` 和 `random`。`next` 串成普通链表，`random` 可以指向链里任一节点（包括自己），也可以为空。复制后两条链的节点值与连法一样，新链的两个指针都只能指向新节点或空。空链返回 `None`。

## 参考回答

**我会先把所有新节点造出来，再来接线。** 假设 A 的随机指针跳到 B，我得先有 B 的副本，才能让 A 的副本跳到它。第一遍沿 `next` 遍历，给每个旧节点造一个新节点，记在「旧节点 → 新节点」的字典里。第二遍再接 `next` 和 `random`，两个指针都从字典里找对应的新节点。

```python
class Node:
    def __init__(self, value, next=None, random=None):
        self.val = value
        self.next = next
        self.random = random


def copy_random_list(head):
    copies = {None: None}
    old = head
    while old is not None:
        copies[old] = Node(old.val)
        old = old.next

    old = head
    while old is not None:
        new = copies[old]
        new.next = copies[old.next]
        new.random = copies[old.random]
        old = old.next

    return copies[head]
```

**如果面试官问能不能省掉字典，我就把副本临时插在旧节点后面。** 想象把 `A → B → C` 改成 `A → A' → B → B' → C → C'`。现在想找 B 的副本，直接走 B 的下一步就到了。原来 A 跳到 B，现在 A 的副本就该跳到 `A.random.next`，也就是 B 的副本。随机指针接完后再把两条链拆开，原链也要接回去。

```python
def copy_random_list_interleaved(head):
    if head is None:
        return None

    old = head
    while old is not None:
        old.next = Node(old.val, next=old.next)
        old = old.next.next

    old = head
    while old is not None:
        new = old.next
        if old.random is not None:
            new.random = old.random.next
        old = new.next

    new_head = head.next
    old = head
    while old is not None:
        new = old.next
        next_old = new.next
        old.next = next_old
        new.next = next_old.next if next_old is not None else None
        old = next_old

    return new_head
```

## 深入理解

### 插进去容易，拆的时候怎么接回去

看 `A → A' → B → B'`。`A'.next` 还指着旧的 B，我先用它把 `A.next` 恢复成 B。B 还没拆，`B.next` 仍然是 B 的副本，所以可以顺手把 `A'.next` 接到 `B.next`。接完这两条线，再把工作指针移到 B。

![原链 A 到 B、插入 A' 与 B'、复制随机指针，以及最后恢复成两条独立链表](/media/copy-random-list-weave-trace.svg)

> **把副本插在原节点后面**。实线是 `next`，虚线是 `random`。原来 A 的随机指针跳到 B，交织后从 B 再走一步就到 `B'`。随机指针全部接好，才开始拆链。
>
> 本题绘制。交织、赋值和拆链三步参考 [NeetCode 138](https://neetcode.io/solutions/copy-list-with-random-pointer)。

两种写法都只遍历常数趟，耗时 $O(n)$（字典版按哈希查找平均时间计）。字典版额外空间为 $O(n)$，交织版只用常数个临时引用。两者都要创建 $n$ 个输出节点。原链在复制期间要保持可读，或者可能被其他线程读到时，我会选字典版。

## 可能追问

- **节点值相同怎么办？** 字典用旧节点做键。这里的 `Node` 保留 Python 默认的对象身份语义，所以两个值同为 7 的节点仍是两个键。
- **随机指针能指向自己或形成环吗？** 可以。两种方法只沿 `next` 遍历，`random` 只用于接线，所以不会沿随机指针绕圈。
- **怎么验证真的深拷贝了？** 分别沿两条链收集节点，先确认两组对象没有交集。再逐个比较节点值及 `random` 在各自链中的下标，对空指针也做检查。交织版还要确认原链的两种指针恢复原状。

## 来源

- 用户提供的 `18_华林证券.md:99`，原条目 `217`。
- [LeetCode 138 · Copy List with Random Pointer](https://leetcode.com/problems/copy-list-with-random-pointer/)。
