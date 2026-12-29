{"id":"q-coding-token-bucket-rate-limiter","title":"如何实现令牌桶限流器？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用惰性补充实现令牌桶限流器（优先级 S）：记下上次补充的时间点，每次请求到来时按 elapsed × rate 现算令牌数并封顶到 capacity；补充与扣减放在同一把锁里防超发，使用单调时钟；含突发容量、按时间补充、容量上限、多线程不超发四组 assert 测试与复杂度分析。","tags":["手撕算法","AI 工程","Token Bucket","限流","线程安全"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 52 题；参考实现与测试已在本机实际运行验证。","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（支持突发容量、按时间补充令牌、使用单调时钟）取自原题面。Python 参考实现与四组 assert 测试已在本机多次运行通过。","updatedAt":"2026-12-29T02:15:36.000Z"}

## 题目信息

- **题目 ID**：`q-coding-token-bucket-rate-limiter`
- **对应原题**：无，工程实现题
- **考点**：Token Bucket、限流、线程安全
- **优先级**：S
- **练习要求**：支持突发容量、按时间补充令牌；使用单调时钟
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/11_rate_limiter_and_retry.py)

### 题目描述

实现一个令牌桶限流器 `TokenBucket`：

- 桶里最多装 `capacity` 个令牌，这个上限就是允许的最大突发量
- 令牌以 `rate` 个/秒的速度补充，补充后总数不超过 `capacity`
- 每次请求到来时取 1 个令牌：够就放行，不够就拒绝

| 场景 | 期望行为 |
| --- | --- |
| 刚创建 | 桶是满的，可以立刻连续放行 `capacity` 个请求 |
| 请求持续到来 | 放行速度被 `rate` 限制，桶里攒的令牌很快被取空 |
| 长时间没有请求 | 令牌补到 `capacity` 后封顶，不会无限增长 |

要求多线程同时调用时不超发。

## 题目分析

### 1. 为什么需要 rate 和 capacity 两个参数

`rate` 决定长期平均能放行多少，`capacity` 决定短时间内最多能放行多少。两者缺一不可：

- 只有 `rate`：流量被压成一条均匀的细线，突发流量全被拒；
- 只有 `capacity`：桶满之后令牌不再增加，失去限流作用。

### 2. 为什么不靠后台线程补令牌

开一个定时线程往桶里加令牌，线程会一直醒着，还得处理它的启动和退出。更简单的做法是**惰性补充**：记下上次补充的时间点 `last`，每次请求到来时用 `now - last` 算出这段时间该补多少。桶里的令牌数完全是算出来的，没有任何后台任务。

因为 `elapsed × rate` 可能是小数，令牌数用浮点数保存，判断时看它够不够 1 个。

![令牌桶的三个状态：初始满桶时请求放行并扣走一个令牌；经过 0.5 秒后按速率补充 2 个但被容量封顶为 4；桶被取空后下一个请求被拒绝；底部给出惰性补充公式与加锁要求](/media/q-coding-token-bucket-rate-limiter.svg)

图 1　惰性补充与容量封顶：`rate = 4` 个/秒、`capacity = 4`。

### 3. 为什么必须加锁

`allow()` 里「检查令牌够不够」和「扣令牌」是两步，两个线程交叉执行时会超发——两个线程都看到还剩 1 个令牌，各自扣减后桶变成负数。这和 [生产者消费者队列](#/doc/q-coding-producer-consumer-queue) 里的竞态条件是同一个问题，所以补充和扣减要放在同一把锁里。

## 参考回答

```python
import time
from threading import Lock


class TokenBucket:

    def __init__(self, rate, capacity):
        self.rate = rate              # 每秒补充的令牌数
        self.capacity = capacity      # 桶容量，也就是允许的最大突发量
        self.tokens = capacity        # 初始满桶
        self.last = time.monotonic()  # 上次补充的时间点
        self.lock = Lock()

    def allow(self):
        """取 1 个令牌：够就扣减并放行，不够就一个都不扣、返回 False。"""
        with self.lock:
            self._refill()

            if self.tokens < 1:
                return False

            self.tokens -= 1
            return True

    def _refill(self):
        """按经过的时间补令牌，总数不超过容量。"""
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
```

`allow()` 的执行过程：获取锁 → 按经过的时间补令牌 → 够 1 个就扣减并返回 `True`，不够直接返回 `False` → 释放锁。注意拒绝时**不扣令牌**，否则令牌数会变成负数，之后的请求全被误拒。

## 测试代码

测试覆盖突发容量、按时间补充、容量上限和线程安全四种场景。以下代码可以直接追加到上述实现后面运行；只用标准库 `assert`。

```python
import time
from threading import Thread, Lock


def test_burst():
    """突发容量：初始满桶，连续取 capacity 个都放行，再多就拒绝。"""
    bucket = TokenBucket(rate=1, capacity=3)

    assert bucket.allow() is True
    assert bucket.allow() is True
    assert bucket.allow() is True
    assert bucket.allow() is False      # 桶已空，速率只有 1/s，来不及补

    print("突发容量测试通过")


def test_refill():
    """按时间补充：取空后等待一段时间，令牌按 rate 恢复。"""
    bucket = TokenBucket(rate=100, capacity=100)

    for _ in range(100):
        assert bucket.allow() is True
    assert bucket.allow() is False

    time.sleep(0.05)                    # 约补充 100 × 0.05 = 5 个
    assert bucket.allow() is True

    print("按时间补充测试通过")


def test_capacity_limit():
    """补充有上限：长时间不请求，令牌数也不会超过容量。"""
    bucket = TokenBucket(rate=1000, capacity=5)

    time.sleep(0.05)                    # 按速率能补 50 个，但只能补到 5
    for _ in range(5):
        assert bucket.allow() is True
    assert bucket.allow() is False

    print("容量上限测试通过")


def test_thread_safety():
    """线程安全：多线程同时请求，放行总数不超过 容量 + 期间补充的令牌。"""
    bucket = TokenBucket(rate=10, capacity=50)

    allowed = []
    counter_lock = Lock()

    def worker():
        for _ in range(100):
            if bucket.allow():
                with counter_lock:
                    allowed.append(1)

    threads = [Thread(target=worker) for _ in range(10)]

    start = time.monotonic()
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=5)
        assert not t.is_alive(), "线程执行超时"
    elapsed = time.monotonic() - start

    # 放行数不会超过 初始容量 + 运行期间补充的数量
    assert len(allowed) <= 50 + elapsed * 10 + 1
    assert len(allowed) >= 50

    print("线程安全测试通过")


if __name__ == "__main__":
    test_burst()
    test_refill()
    test_capacity_limit()
    test_thread_safety()
```

预期输出：

```
突发容量测试通过
按时间补充测试通过
容量上限测试通过
线程安全测试通过
```

上述代码已在本机运行验证通过。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(1)$ | 一次加锁、一次算术、一次比较，与桶里有多少令牌无关 |
| 空间 | $O(1)$ | 只保存 `rate`、`capacity`、`tokens`、`last` 和一把锁 |

以上是算法本身的执行开销，不包含线程等锁的时间。

## 关键知识点与面试追问

### 1. 令牌桶和漏桶有什么区别？

- **令牌桶**：桶里攒令牌，突发时可以把攒下的令牌一次用掉，因此允许短时超过平均速率。
- **漏桶**：请求先进队列，桶以固定速率往外漏，输出速率始终是恒定的，突发会被削平成匀速。

需要吸收突发流量选令牌桶，需要输出速率绝对平稳选漏桶。

### 2. 为什么用 `time.monotonic()` 而不是 `time.time()`？

`time.time()` 是系统墙上时钟，会被 NTP 校时或手动修改，可能出现时间回拨；一旦回拨，`now - last` 变成负数，令牌数被减掉，限流器就误拒请求了。`time.monotonic()` 只保证单调递增，适合算时间差。

### 3. 如果不希望直接拒绝，而是让请求排队等待呢？

把 `allow()` 改成阻塞接口：令牌不够时用 `Condition` 等待，等待时长是 `(1 - tokens) / rate` 秒，然后由定时唤醒或由后续请求唤醒后重新检查。实现上仍要先在锁内补充再判断，避免唤醒后令牌已被别的线程取走。

### 4. 多台机器都要限流怎么办？

单机版的锁只能保护本进程。分布式场景一般用 Redis 存令牌数和时间戳，配合 Lua 脚本把「补充 + 扣减」做成一次原子操作；或者退一步，每个实例按 `rate / 实例数` 分配本地配额。

**参考资料**：[Python `time` 官方文档（`monotonic`）](https://docs.python.org/zh-cn/3/library/time.html#time.monotonic)、[Python `threading` 官方文档](https://docs.python.org/zh-cn/3/library/threading.html)。
