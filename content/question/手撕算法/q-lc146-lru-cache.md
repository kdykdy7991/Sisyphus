{"id":"q-lc146-lru-cache","title":"LeetCode 146：LRU 缓存","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 146 LRU 缓存（中等）：用哈希表 key→节点实现 O(1) 定位，用带虚拟头尾的双向链表按使用顺序组织节点，get/put 命中都移到头部，容量超限淘汰尾部最久未使用节点并从哈希表删除对应 key，get/put 平均 O(1)。","tags":["手撕算法","LeetCode","LC 146","哈希表","双向链表","数据结构设计"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 2 题","factStatus":"LeetCode 146 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在示例上临时运行验证（未落盘）。","updatedAt":"2026-12-31T08:36:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc146-lru-cache`
- **对应原题**：LeetCode 146. LRU 缓存（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/lru-cache/)｜[英文站](https://leetcode.com/problems/lru-cache/)
- **考点**：哈希表、双向链表、数据结构设计

### 题目描述

请你设计并实现一个满足 **LRU（最近最少使用）缓存** 约束的数据结构。

实现 `LRUCache` 类：

- `LRUCache(int capacity)`：以正整数 `capacity` 初始化 LRU 缓存；
- `int get(int key)`：如果关键字 `key` 存在于缓存中，则返回其对应的值，否则返回 `-1`；
- `void put(int key, int value)`：如果 `key` 已存在，则变更其数据值 `value`；如果不存在，则向缓存中插入该组键值。如果插入导致缓存数量超过 `capacity`，则逐出**最久未使用**的关键字。

函数 `get` 和 `put` 必须以 $O(1)$ 的平均时间复杂度运行。

约束：$1 \le \text{capacity} \le 3000$，$0 \le key \le 10^4$，$0 \le value \le 10^5$，最多调用 $2 \times 10^5$ 次 `get` 和 `put`。

| 操作 | 返回值 | 缓存顺序（左侧最近使用） |
| --- | --- | --- |
| `put(1, 1)` | — | `[1]` |
| `put(2, 2)` | — | `[2, 1]` |
| `get(1)` | `1` | `[1, 2]` |
| `put(3, 3)` | — | `[3, 1]`，淘汰 2 |
| `get(2)` | `-1` | `[3, 1]` |
| `put(4, 4)` | — | `[4, 3]`，淘汰 1 |
| `get(3)` | `3` | `[3, 4]` |
| `get(4)` | `4` | `[4, 3]` |

## 题目分析

LRU 要同时做两件事：按 `key` 快速找到节点，以及按使用顺序快速调整位置和淘汰最久未使用的节点。单一结构做不到两端都快：哈希表查找 $O(1)$ 但没有顺序，链表有顺序但查找要遍历。所以标准做法是**哈希表 + 双向链表**：

- 哈希表 `cache` 存 `key → 节点引用`，`get` 和 `put` 定位节点平均 $O(1)$；
- 双向链表按使用顺序串起节点：**越靠近头部越新，越靠近尾部越旧**。链表节点的 `prev` / `next` 让摘除任意节点、把节点插到头部都只需改常数个指针；
- 头部和尾部各放一个**虚拟节点** `head`、`tail`，空链表和只有一个节点时不用写特判。

因此 `get` 命中、`put` 更新已有键，都是「把节点从当前位置摘下来，再插到 `head` 后面」；`put` 新键则是插到头部后如果超过 `capacity`，就删除 `tail.prev`（最久未使用节点），并同步从哈希表里删掉它。

![LRU 结构：哈希表 cache 的 key=1 指向节点 1、key=2 指向节点 2；双向链表为 head ↔ 节点 1 ↔ 节点 2 ↔ tail，节点 1 在头部是最近使用，节点 2 靠近尾部是最久未使用；get/put 命中后把节点摘下来插到 head 后面，超容量时淘汰 tail.prev 并从 cache 删除它的 key](/media/q-lc146-lru-cache.svg)

图 1　执行 `put(1,1)`、`put(2,2)`、`get(1)` 之后的结构。节点里同时保存 `key` 与 `value`，淘汰时才能用节点的 `key` 删掉哈希表条目。

以 `capacity = 2` 为例看完整过程：

![LRU 容量为 2 的过程：put(1,1) 后缓存为 [1]；put(2,2) 后为 [2,1]；get(1) 命中返回 1 并把 1 移到头部得 [1,2]；put(3,3) 插入头部后变成 [3,1,2] 超容量，淘汰尾部 key=2，最终 cache = {1,3}、顺序 [3,1]](/media/q-lc146-lru-cache-trace.svg)

图 2　每次操作后的缓存顺序与哈希表键集合：绿色是本次访问或新插入的节点，红色虚线是被淘汰的节点。

## 参考回答

```python
class Node:
    def __init__(self, key=0, value=0):
        self.key = key
        self.value = value
        self.prev = None
        self.next = None


class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.cache = {}          # key -> Node
        self.head = Node()       # 虚拟头：head.next 是最近使用的节点
        self.tail = Node()       # 虚拟尾：tail.prev 是最久未使用的节点
        self.head.next = self.tail
        self.tail.prev = self.head

    def _remove(self, node):
        node.prev.next = node.next
        node.next.prev = node.prev

    def _add_to_front(self, node):
        node.next = self.head.next
        node.prev = self.head
        self.head.next.prev = node
        self.head.next = node

    def get(self, key):
        node = self.cache.get(key)
        if node is None:
            return -1
        self._remove(node)
        self._add_to_front(node)
        return node.value

    def put(self, key, value):
        node = self.cache.get(key)
        if node is not None:
            node.value = value
            self._remove(node)
            self._add_to_front(node)
            return

        node = Node(key, value)
        self.cache[key] = node
        self._add_to_front(node)
        if len(self.cache) > self.capacity:
            lru = self.tail.prev
            self._remove(lru)
            del self.cache[lru.key]
```

提交 LeetCode 时保留类名 `LRUCache` 与 `get`、`put` 的方法签名即可。

## 复杂度分析

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `get` | 平均 $O(1)$ | — | 哈希表查找平均 $O(1)$，摘除与头插各改常数个指针 |
| `put` | 平均 $O(1)$ | — | 命中时改值并移动；未命中时头插，超容量时再删尾部节点与一个哈希表条目 |
| 整体 | — | $O(\text{capacity})$ | 哈希表最多存 `capacity` 个条目，双向链表最多 `capacity + 2` 个节点（含两个虚拟节点） |

## 关键知识点与面试追问

### 节点里为什么必须保存 `key`？

淘汰 `tail.prev` 节点时，需要执行 `del cache[key]` 把哈希表里的记录同步删掉。哈希表的方向是 `key → node`，没有 `node → key` 的反向映射，因此节点自己必须存一份 `key`；只存 `value` 不行，因为不同 key 可能有相同 value，无法反推该删哪个键。

### 为什么用双向链表，单链表不行吗？

`get` 或 `put` 命中时要摘除链表中任意位置的节点并移到头部。双向链表有 `prev` 指针，摘除只需 `node.prev.next = node.next` 和 `node.next.prev = node.prev`，是 $O(1)$；单链表要删除某个节点必须先找到它的前驱，只能从头遍历，平均 $O(n)$，无法满足要求。

### Python 里可以直接用 `OrderedDict` 吗？

可以。`collections.OrderedDict` 底层就是哈希表加双向链表，`move_to_end(key)` 把键移到末尾表示最近使用，`popitem(last=False)` 淘汰头部节点，几行就能实现。面试时先说明标准库替代方案、再手写哈希表加双向链表能体现对底层结构的理解；如果面试官要求手写数据结构，则不能直接用。

### 多线程并发访问这个缓存会有什么问题？

`get` 中的查找、摘除、头插和 `put` 中的插入、淘汰是多个步骤，不加锁会在并发下破坏链表指针或让缓存数量超过 `capacity`。简单做法是用一把锁包住整个操作，但所有请求串行化；高并发场景常按 key 哈希拆成多个独立分片各自加锁，或者使用带并发控制的 LRU 实现。
