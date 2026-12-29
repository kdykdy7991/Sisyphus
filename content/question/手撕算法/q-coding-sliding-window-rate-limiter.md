{"id":"q-coding-sliding-window-rate-limiter","title":"如何实现滑动窗口限流器？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用队列实现精确窗口日志版滑动窗口限流器（优先级 A）：队列保存已放行请求的时间戳，每次请求先从队首弹出早于 now − window 的过期记录，再看剩余数量是否到 limit，到则拒绝、不到则放行并记录时间戳；三步放在同一把锁里防并发超发；含窗口内计数、窗口滑出、拒绝不入队、线程安全、边界五组 assert 测试与复杂度分析，并说明计数近似版的做法与取舍。","tags":["手撕算法","AI 工程","Sliding Window","队列","限流","线程安全"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 53 题；参考实现与测试已在本机实际运行验证。","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（实现精确窗口日志、说明计数近似版和线程安全）取自原题面。Python 参考实现与五组 assert 测试已在本机多次运行通过。","updatedAt":"2026-12-29T02:22:07.000Z"}

## 题目信息

- **题目 ID**：`q-coding-sliding-window-rate-limiter`
- **对应原题**：无，工程实现题
- **考点**：Sliding Window、队列
- **优先级**：A
- **练习要求**：实现精确窗口日志；说明计数近似版和线程安全
- **相关资料**：[开源参考实现](https://github.com/Yugandhar-Wall/rate-limiter)

### 题目描述

实现一个滑动窗口限流器 `SlidingWindowLimiter`：

- 窗口长度 `window` 秒内最多放行 `limit` 个请求
- 每次请求到来时，判断「最近 `window` 秒内已放行的数量」是否达到 `limit`：没到就放行，达到就拒绝
- 要求多线程同时调用时不超发

| 场景 | 期望行为 |
| --- | --- |
| 短时间内连续来 `limit + 1` 个请求 | 前 `limit` 个放行，第 `limit + 1` 个被拒绝 |
| 被拒的请求 | 不占用名额，也不影响后续判断 |
| 时间推进超过一个窗口 | 最早的记录过期，名额腾出来，新请求可以放行 |
| 长时间没有请求 | 队列被清空，等于整个窗口的额度都可用 |

## 题目分析

### 1. 精确窗口日志：把「数量」变成「时间戳队列」

要判断「最近 `window` 秒放行了多少个」，最直接的办法是把每个已放行请求的时间戳都存下来，队列 `log` 里队首最旧、队尾最新。请求到来时只看队列里还剩多少条落在窗口内。

判断分两步，顺序不能反：

1. **先清过期**：从队首开始，把时间戳 ≤ `now - window` 的记录弹出去。队列是按时间递增的，所以只需从队首弹出，一旦队首没过期就可以停。
2. **再看数量**：剩下的全是窗口内的记录，`len(log) >= limit` 就拒绝，否则放行并把 `now` 追加到队尾。

清过期必须在判数量之前。顺序反了会把已经过期的记录也算进去，导致名额被永久占住。

![滑动窗口限流器：now = 1.5 秒时窗口 [0.5, 1.5] 内已有 3 条记录到达上限，新请求被拒绝且不入队；now 推进到 2.0 秒后窗口右移，最早的 0.6 滑出队列，窗口内只剩 2 条，新请求放行并记录时间戳](/media/q-coding-sliding-window-rate-limiter.svg)

图 1　窗口随时间右移，过期记录从队首弹出：`limit = 3`、`window = 1` 秒。

### 2. 边界：恰好满一个窗口算过期

清过期的条件是 `log[0] <= now - window`，带等号。也就是「恰好 `window` 秒前」的那条记录算过期，窗口是左开右闭 `(now - window, now]`。

用 `<` 还是 `<=` 只差一个瞬间，实际影响极小，但写的时候要有意识地选一个，别随手写。

### 3. 为什么必须加锁

`allow()` 里「判长度」和「追加时间戳」是两步，两个线程交叉执行时会超发——两个线程都看到还剩 1 个名额，各自追加后窗口内变成 2 条。这和 [令牌桶限流器](#/doc/q-coding-token-bucket-rate-limiter) 里「检查 + 扣减」的竞态是同一类问题，所以清过期、判长度、追加三步要放在同一把锁里。

## 参考回答

```python
import time
from collections import deque
from threading import Lock


class SlidingWindowLimiter:
    """精确窗口日志版滑动窗口限流器。"""

    def __init__(self, limit, window):
        self.limit = limit            # 窗口内最多放行多少个请求
        self.window = window          # 窗口长度（秒）
        self.log = deque()            # 已放行请求的时间戳，队首最旧
        self.lock = Lock()

    def allow(self):
        """窗口内放行数没到上限就放行并记录时间戳，否则拒绝且不记录。"""
        with self.lock:
            now = time.monotonic()

            # 1. 滑出窗口：队首早于 now - window 的记录全部弹出
            while self.log and self.log[0] <= now - self.window:
                self.log.popleft()

            # 2. 剩下的都是窗口内的记录，数量到上限就拒绝
            if len(self.log) >= self.limit:
                return False

            # 3. 放行才记录时间戳
            self.log.append(now)
            return True
```

`allow()` 的执行过程：获取锁 → 取当前时间 → 从队首弹出过期记录 → 数量到上限就返回 `False` → 否则把 `now` 追加到队尾并返回 `True` → 释放锁。

用 `deque` 而不是 `list`，是因为 `popleft()` 是 $O(1)$，而 `list.pop(0)` 是 $O(n)$。

## 测试代码

测试覆盖窗口内计数、窗口滑出、拒绝不入队、线程安全和边界五种场景。以下代码可以直接追加到上述实现后面运行；只用标准库 `assert`。

```python
import time
from threading import Thread, Lock


def test_within_window():
    """窗口内计数：放行 limit 个后，第 limit+1 个被拒绝。"""
    limiter = SlidingWindowLimiter(limit=3, window=10)

    assert limiter.allow() is True
    assert limiter.allow() is True
    assert limiter.allow() is True
    assert limiter.allow() is False     # 窗口 10 秒内还没滑出任何记录

    print("窗口内计数测试通过")


def test_window_slides():
    """窗口滑出：时间推进后最早的记录过期，名额腾出来。"""
    limiter = SlidingWindowLimiter(limit=3, window=0.6)

    assert limiter.allow() is True      # t ≈ 0.0
    time.sleep(0.3)
    assert limiter.allow() is True      # t ≈ 0.3
    assert limiter.allow() is True      # t ≈ 0.3
    assert limiter.allow() is False     # 窗口内已有 3 个

    time.sleep(0.35)                    # t ≈ 0.65，最早那条（0.0）已滑出
    assert limiter.allow() is True      # 窗口内剩 2 个，腾出 1 个名额
    assert limiter.allow() is False     # 又满了

    print("窗口滑出测试通过")


def test_rejected_not_logged():
    """拒绝不入队：被拒的请求不占名额，也不影响后续滑出。"""
    limiter = SlidingWindowLimiter(limit=2, window=10)

    assert limiter.allow() is True
    assert limiter.allow() is True
    for _ in range(5):
        assert limiter.allow() is False

    assert len(limiter.log) == 2        # 只有放行的 2 条记录

    print("拒绝不入队测试通过")


def test_thread_safety():
    """线程安全：多线程同时请求，放行总数恰好等于上限。"""
    limiter = SlidingWindowLimiter(limit=50, window=30)   # 窗口够长，期间不会滑出

    allowed = []
    counter_lock = Lock()

    def worker():
        for _ in range(100):
            if limiter.allow():
                with counter_lock:
                    allowed.append(1)

    threads = [Thread(target=worker) for _ in range(10)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=5)
        assert not t.is_alive(), "线程执行超时"

    assert len(allowed) == 50           # 1000 次请求只放行 50 个

    print("线程安全测试通过")


def test_boundary():
    """边界：时间戳恰好等于 now - window 的记录算过期（用固定时钟精确控制）。"""
    limiter = SlidingWindowLimiter(limit=1, window=1.0)
    real = time.monotonic

    time.monotonic = lambda: 0.0
    assert limiter.allow() is True

    time.monotonic = lambda: 0.9        # 还没满一个窗口，旧记录仍在
    assert limiter.allow() is False

    time.monotonic = lambda: 1.0        # 恰好满一个窗口，旧记录过期
    assert limiter.allow() is True

    time.monotonic = real

    print("边界测试通过")


if __name__ == "__main__":
    test_within_window()
    test_window_slides()
    test_rejected_not_logged()
    test_thread_safety()
    test_boundary()
```

预期输出：

```
窗口内计数测试通过
窗口滑出测试通过
拒绝不入队测试通过
线程安全测试通过
边界测试通过
```

上述代码已在本机运行验证通过。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | 均摊 $O(1)$ | 每条时间戳只进队一次、出队一次；单次调用最多弹出本次期间过期的记录，长期平均下来每个请求摊到一次 `popleft()` |
| 空间 | $O(\text{limit})$ | 队列里最多同时保留 `limit` 条记录，窗口内的记录数不会超过上限 |

单次调用最坏情况是 $O(\text{limit})$（一次弹掉整个队列），但这只在长时间没请求后第一次调用时出现。

以上是算法本身的执行开销，不包含线程等锁的时间。

## 关键知识点与面试追问

### 1. 计数近似版怎么做？和精确版怎么选？

精确版要存下每条时间戳，内存随 `limit` 增长。`limit` 很大时（比如百万级 QPS × 60 秒窗口）存不下，就改用计数近似：

- **固定窗口计数**：把时间切成固定长度的格子，每格一个计数器，到点清零。内存 $O(1)$，但有边界问题——窗口交界处前后两个格子各放行满额，实际在不到一个窗口的时间里放行了 `2 × limit` 个。
- **滑动窗口计数**：保留当前格和上一格两个计数器，按上一格剩余时间的占比加权估算窗口内的数量，比如 `上一格计数 × 剩余比例 + 当前格计数`。内存也是 $O(1)$，边界问题被大幅缓解，但仍是估算，极端情况下会偏差几个。

面试时先写精确版（好懂、无边界问题），被追问「limit 太大怎么办」再答计数近似版。

### 2. 和令牌桶、漏桶的区别？

滑动窗口限制的是「任意 `window` 秒内不超过 `limit` 个」，约束的是窗口内的总量，窗口内可以一口气放满 `limit` 个。令牌桶限制的是长期平均速率，同时允许攒下的令牌在突发时一次用掉。三者都能限流，选哪个取决于要控制的是「平均速率」还是「时间段总量」。

### 3. 多个线程抢锁会不会成为瓶颈？

会。`allow()` 的临界区很短（弹出几条 + 一次比较 + 一次追加），单锁够用。真成了瓶颈可以改用分片：把请求按 key 哈希到 N 个独立的限流器上，各用各的锁，代价是整体额度变成近似值。

### 4. 多台机器都要限流怎么办？

单机版的锁只能保护本进程。分布式场景一般用 Redis 的有序集合存时间戳，配合 Lua 脚本把「清过期 + 判数量 + 追加」做成一次原子操作；或者退一步，每个实例按 `limit / 实例数` 分配本地配额。

**参考资料**：[Python `collections.deque` 官方文档](https://docs.python.org/zh-cn/3/library/collections.html#collections.deque)、[Python `threading` 官方文档](https://docs.python.org/zh-cn/3/library/threading.html)。
