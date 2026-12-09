{"id":"q-interview-160","title":"实现支持 TTL 过期和容量淘汰的 LRU 缓存，说明 get/put、过期清理和复杂度要求。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"将过期与访问顺序分开，用 OrderedDict 写简单版，再用最小堆定位过期条目，处理续期旧记录与有界空间。","tags":["算法","缓存","LRU","堆","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:04:19.484Z","source":"《12_字节跳动抖音》面经，原条目 160。LRU 语义参考 LeetCode 146，TTL 行为为本文题设。","factStatus":"原面经仅记录带过期属性的 LRU。本文声明了按条目 TTL 和单线程口径，代码已使用可控时钟对拍。"}

## 题目信息

原问「实现带过期属性的 LRU」。这里先约定一套便于手写的规则：容量按键数算，每次 `put(key, value, ttl)` 指定有效期（Time to Live，TTL，单位为秒）。`get` 命中会更新访问顺序，不延长 TTL。覆盖写入会重新计时。时间达到截止时间就算过期。写入前先清理过期项，容量仍不够才淘汰最近最少使用（Least Recently Used，LRU）的有效项。示例按单线程、非负整数容量、有限 TTL 编写。缺失默认返回 `None`，调用方要区分缓存里的 `None` 时可传独立哨兵值。

## 参考回答

**我会先用一个有序字典把 LRU 写出来。** 左边是最久没用的，右边是最近用过的。读到一个键，先看截止时间，过期就删，有效就把它挪到右边。写之前我先扫一遍，把过期的清掉。真的超过容量了，再从左边删最久没用的。时钟用 `monotonic`，这样系统时间被校准也不会把有效期往回拨。

```python
from collections import OrderedDict
from time import monotonic


class ScanTTLCache:
    def __init__(self, capacity, clock=monotonic):
        self.capacity = capacity
        self.clock = clock
        self.items = OrderedDict()

    def get(self, key, default=None):
        entry = self.items.get(key)
        if entry is None:
            return default
        value, expires = entry
        if expires <= self.clock():
            del self.items[key]
            return default
        self.items.move_to_end(key)
        return value

    def put(self, key, value, ttl):
        now = self.clock()
        expired = [k for k, (_, expires) in self.items.items()
                   if expires <= now]
        for k in expired:
            del self.items[k]

        self.items.pop(key, None)
        if self.capacity == 0 or ttl <= 0:
            return
        self.items[key] = (value, now + ttl)
        if len(self.items) > self.capacity:
            self.items.popitem(last=False)
```

**能不能每次写入都少扫一点？我再放一个按截止时间排的小根堆。** 比如 A 最久没用，但还能活 10 秒。B 刚被访问过，却已经到期。容量满了时我应该先清掉 B，不能只看字典最左边的 A。小根堆可以先找到最早到期的项，有序字典则继续管谁最近用过。

还有个坑。A 续期以后，堆里还留着 A 原来的截止时间。旧记录弹出来时，如果直接按键删，就会把新的 A 一起删掉。我的做法是每次写入分配一个新编号，堆里弹出时先对一下编号，对得上才删。

```python
from heapq import heapify, heappop, heappush
from itertools import count


class HeapTTLCache:
    # 复用上方的 OrderedDict 和 monotonic 导入。
    def __init__(self, capacity, clock=monotonic):
        self.capacity = capacity
        self.clock = clock
        self.items = OrderedDict()
        self.deadlines = []
        self.writes = count()

    def get(self, key, default=None):
        entry = self.items.get(key)
        if entry is None:
            return default
        value, expires, _ = entry
        if expires <= self.clock():
            del self.items[key]
            return default
        self.items.move_to_end(key)
        return value

    def put(self, key, value, ttl):
        now = self.clock()
        while self.deadlines and self.deadlines[0][0] <= now:
            _, version, expired_key = heappop(self.deadlines)
            entry = self.items.get(expired_key)
            if entry is not None and entry[2] == version:
                del self.items[expired_key]

        self.items.pop(key, None)
        if self.capacity == 0 or ttl <= 0:
            return

        expires = now + ttl
        version = next(self.writes)
        self.items[key] = (value, expires, version)
        heappush(self.deadlines, (expires, version, key))
        if len(self.items) > self.capacity:
            self.items.popitem(last=False)

        if len(self.deadlines) > 2 * self.capacity:
            self.deadlines = [(end, rev, k)
                              for k, (_, end, rev) in self.items.items()]
            heapify(self.deadlines)
```

## 深入理解

### 到期顺序和访问顺序是两回事

![容量为二时，刚访问过的 B 到期，先清理 B 再加入 C，仍有效的 A 保留下来](/media/ttl-lru-expiry-order.svg)

> **先处理过期，再看容量**。时刻 4 访问 B 会把 B 放到最近使用端，截止时间仍为 5。时刻 5 写入 C，B 已过期，先删 B，A 和 C 正好装满。
>
> 本题绘制。访问顺序操作见 [Python OrderedDict 文档](https://docs.python.org/3/library/collections.html#ordereddict-objects)，过期清理的行为可对照 [cachetools TTLCache 文档](https://cachetools.readthedocs.io/en/latest/#cachetools.TTLCache)。

想一想如果只在 `get` 时检查过期。你没有再去读 B，写 C 时 B 就还占着位置，这时候直接按 LRU 删会错删有效的 A。反过来，`get` 只要检查自己读的那一个键就够了。其他过期项可以等下一次写入清理。这个实现没有后台定时器，缓存空闲时，过期数据可能暂留内存。

### 为什么堆还要重建

覆盖或容量淘汰时，有序字典里的条目已经更新，堆里的旧记录还没到期。反复覆盖同一把键，旧记录可能积累。因此当堆长度超过容量的两倍，就用现存条目重新建堆。写入编号还能在截止时间相同时打破平局，堆无须比较键本身。

| 写法 | `get` | `put` | 额外空间 |
| --- | --- | --- | --- |
| 扫一遍清过期 | 平均 $O(1)$ | $O(C)$ | $O(C)$ |
| 小根堆 | 平均 $O(1)$ | 均摊 $O(\log(C+1))$ | $O(C)$ |

$C$ 是容量。堆版单次写入可能连着弹出许多到期记录，或做一次 $O(C)$ 的重建。每条堆记录最多弹出一次，重建之间需要积累足够多的写入，才有上面的均摊界。

## 可能追问

- **TTL 为 0 或负数怎么办？** 该键立即失效，旧值也移除。容量为 0 时，每次写入都不会留下缓存。
- **并发怎么处理？** 别把读当成无副作用。`get` 可能删除条目或改变顺序。多线程版本要让字典、堆和顺序的相关更新处于同一临界区。
- **如果访问也续期呢？** 那就成了滑动过期。每次命中都要更新截止时间。用这套堆方案时还要写入新的堆记录，因此命中的时间开销也要重新算。

## 来源

- 用户提供的 `12_字节跳动抖音.md:86`，原条目 `160`。
- [LeetCode 146 · LRU Cache](https://leetcode.com/problems/lru-cache/) 用于核对 LRU 基本操作。
- [Python heapq 文档](https://docs.python.org/3/library/heapq.html#priority-queue-implementation-notes) 与 [time.monotonic 文档](https://docs.python.org/3/library/time.html#time.monotonic)。
