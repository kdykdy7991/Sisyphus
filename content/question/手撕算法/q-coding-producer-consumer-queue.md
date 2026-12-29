{"id":"q-coding-producer-consumer-queue","title":"如何实现线程安全的生产者消费者队列？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"对应 LeetCode 1188 设计有限阻塞队列（中等、优先级 A）：用 deque + 一把 Lock + 两个 Condition（not_full / not_empty）实现 enqueue / dequeue / size，从竞态条件讲起，说明为何需要 Lock、为何还要 Condition、为何必须 while 复检，并给出含基础功能、满/空阻塞、多线程并发的 assert 测试与复杂度分析。","tags":["手撕算法","AI 工程","Lock","Condition","线程安全","阻塞与唤醒","多线程","Python","LeetCode 1188"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 54 题；对应 LeetCode 1188 设计有限阻塞队列（中等，会员题）；参考实现与测试已在本机实际运行验证。","factStatus":"题目本质是 LeetCode 1188 的原题（方法名 enqueue/dequeue/size，禁止使用内置有界阻塞队列）；80 题清单第 54 题是其泛化表述（put/get）。Python 参考实现与四组 assert 测试已在本机多次运行通过，文中容量与数值为教学示例。","updatedAt":"2026-12-29T01:41:21.000Z"}

## 题目信息

- **对应原题**：[LeetCode 1188. 设计有限阻塞队列（Design Bounded Blocking Queue）](https://leetcode.cn/problems/design-bounded-blocking-queue/) · 难度：中等 · 分类：多线程、并发编程（官方会员题，可看免费的 [GitHub 中文题目及题解](https://github.com/Hulva/leetcode1/blob/main/solution/1100-1199/1188.Design%20Bounded%20Blocking%20Queue/README.md) 与 [英文原题](https://leetcode.com/problems/design-bounded-blocking-queue/)）
- **优先级**：A
- **考点**：Lock、Condition、线程安全、阻塞与唤醒

### 题目描述

实现一个线程安全的有界阻塞队列，支持多个生产者和消费者同时操作。

| 接口 | 功能 |
| --- | --- |
| `BoundedBlockingQueue(capacity)` | 初始化指定容量的队列 |
| `enqueue(element)` | 向队尾添加元素，队列满时阻塞等待 |
| `dequeue()` | 从队首取出元素，队列空时阻塞等待 |
| `size()` | 返回当前队列中的元素数量 |

要求保证先进先出（FIFO），**不能直接使用已经实现线程安全和阻塞机制的 `queue.Queue`**。

## 题目分析

这道题的核心是解决两个问题：**线程安全**和**阻塞等待**。

### 1. 什么是线程安全？

线程安全是指多个线程同时操作同一份数据时，程序依然能够保证结果正确。

假设我们使用普通队列实现生产者的入队操作：

```python
def enqueue(element):
    if len(queue) < capacity:
        queue.append(element)
```

队列容量为 3，当前已经有两个元素 A、B。此时两个生产者同时尝试放入数据。

- 初始队列：`[A, B, 空]`（容量 3）
- 生产者 1 检查长度为 2，允许插入 C；生产者 2 也检查长度为 2，允许插入 D
- 两个生产者各自 `append` 后，队列变成 `[A, B, C, D]`，最终长度为 4，超过容量限制

两个生产者分别执行的逻辑都没有问题，但交叉执行后结果却错了。这种现象称为**竞态条件（Race Condition）**。

![竞态条件：无锁时两个生产者交叉执行导致队列越界，以及加锁后检查与修改在同一临界区串行的结果](/media/q-pcq-race-condition.svg)

图 1　竞态条件与加锁后的串行执行对比。

### 2. 如何保证线程安全？

使用 `Lock`（互斥锁），将「检查队列状态」和「修改队列」放在同一个加锁区域内。

```python
def enqueue(element):
    with lock:
        if len(queue) < capacity:
            queue.append(element)
```

加锁后，同一时间只有一个线程能够执行这段代码。生产者 1 插入 C 并释放锁后，生产者 2 才能检查队列长度；此时它会发现队列已经满了，不再插入数据。这样就保证了队列不会超出容量限制。

### 3. 为什么有了 Lock 还需要 Condition？

因为题目要求实现**阻塞队列**。

队列满时，生产者不能直接放弃入队，而是需要等待消费者取出元素。假设我们直接用 `Lock` 和 `while` 实现等待：

```python
with lock:
    while len(queue) >= capacity:
        pass

    queue.append(element)
```

这段代码存在两个问题：

- 生产者不断循环检查队列，浪费 CPU 资源；
- 生产者一直持有锁，消费者无法获得锁并取出元素，导致程序永远无法继续执行。

因此需要引入 `Condition`（条件变量）。Condition 允许线程在条件不满足时，**释放锁并暂停执行**，等待其他线程修改队列状态后将其唤醒：

1. 生产者获取锁 → 检查队列是否已满 → 发现已满 → 调用 `Condition.wait()` → 释放锁并等待（暂停执行，不再空转）
2. 消费者获取锁 → 取出一个元素，产生空位 → 调用 `notify()` → 通知等待中的生产者，然后释放锁
3. 生产者重新获取锁 → 重新检查队列，满足条件后插入数据

**Lock 解决线程之间如何安全地访问数据，Condition 解决线程什么时候等待、什么时候继续执行。**

![Condition 的 wait 与 notify 协作流程：忙等的两个问题，以及生产者释放锁挂起、消费者取出元素后 notify 唤醒的完整过程](/media/q-pcq-condition-flow.svg)

图 2　为什么有了 Lock 还需要 Condition：wait / notify 协作流程。

### 4. 整体设计

使用 `deque` 存储数据，一把 `Lock` 保护共享队列，两个 `Condition` 分别管理生产者和消费者。

| 组件 | 作用 |
| --- | --- |
| `deque` | 存储队列元素，支持高效入队和出队 |
| `Lock` | 保证同一时间只有一个线程操作队列 |
| `not_full` | 管理等待队列出现空位的生产者 |
| `not_empty` | 管理等待队列出现数据的消费者 |

两个条件变量共用同一把锁，因为生产者和消费者操作的是同一个队列。

## 参考回答

```python
from collections import deque
from threading import Lock, Condition


class BoundedBlockingQueue:

    def __init__(self, capacity):
        if capacity <= 0:
            raise ValueError("capacity must be positive")

        self.capacity = capacity
        self.queue = deque()

        # 两个条件变量共用同一把锁
        self.lock = Lock()
        self.not_full = Condition(self.lock)
        self.not_empty = Condition(self.lock)

    def enqueue(self, element):
        with self.not_full:
            # 队列满时，释放锁并等待
            # 被唤醒后，重新检查队列是否已满
            while len(self.queue) >= self.capacity:
                self.not_full.wait()

            self.queue.append(element)

            # 通知一个等待数据的消费者
            self.not_empty.notify()

    def dequeue(self):
        with self.not_empty:
            # 队列空时，释放锁并等待
            # 被唤醒后，重新检查队列是否为空
            while not self.queue:
                self.not_empty.wait()

            element = self.queue.popleft()

            # 通知一个等待空位的生产者
            self.not_full.notify()

            return element

    def size(self):
        with self.lock:
            return len(self.queue)
```

**代码执行过程**：

- 生产者 `enqueue`：获取锁 → 检查队列是否已满 → 满则等待 → 有空位则插入元素 → 通知消费者 → 释放锁。
- 消费者 `dequeue`：获取锁 → 检查队列是否为空 → 空则等待 → 有数据则取出元素 → 通知生产者 → 释放锁。
- 获取长度 `size`：获取锁 → 读取队列长度 → 释放锁。

其中，`with self.not_full` 和 `with self.not_empty` 获取的都是 `self.lock` 这同一把锁，离开 `with` 代码块时会自动释放锁。

## 测试代码

测试覆盖基础功能、满队列阻塞、空队列阻塞和多线程并发四种场景。以下代码可以直接追加到上述类的后面运行；只用标准库 `assert`，不依赖第三方测试框架。

### 1. 基础功能测试

验证队列先进先出、长度正确以及非法容量校验。

```python
from threading import Thread, Event


def test_basic():
    queue = BoundedBlockingQueue(2)

    queue.enqueue(1)
    queue.enqueue(2)

    assert queue.size() == 2
    assert queue.dequeue() == 1
    assert queue.dequeue() == 2
    assert queue.size() == 0

    try:
        BoundedBlockingQueue(0)
    except ValueError:
        pass
    else:
        raise AssertionError("非法容量校验失败")

    print("基础功能测试通过")
```

### 2. 满队列阻塞测试

创建容量为 1 的队列，先放入一个元素，再启动生产者线程尝试放入第二个元素，验证生产者是否阻塞，以及消费者取出元素后生产者能否恢复执行。

```python
def test_full_blocking():
    queue = BoundedBlockingQueue(1)
    queue.enqueue(1)

    started = Event()
    finished = Event()

    def producer():
        started.set()
        queue.enqueue(2)
        finished.set()

    t = Thread(target=producer, daemon=True)
    t.start()

    assert started.wait(timeout=1)

    # 队列已满，生产者应该阻塞
    assert not finished.wait(timeout=0.1)
    assert queue.size() == 1

    # 取出元素，释放空位
    assert queue.dequeue() == 1

    # 生产者应该被唤醒并完成入队
    assert finished.wait(timeout=1)
    assert queue.dequeue() == 2
    assert queue.size() == 0

    t.join(timeout=1)
    assert not t.is_alive()

    print("满队列阻塞测试通过")
```

### 3. 空队列阻塞测试

启动消费者线程从空队列取出元素，验证消费者是否阻塞，以及生产者放入元素后消费者能否恢复执行。

```python
def test_empty_blocking():
    queue = BoundedBlockingQueue(1)

    started = Event()
    finished = Event()
    results = []

    def consumer():
        started.set()
        results.append(queue.dequeue())
        finished.set()

    t = Thread(target=consumer, daemon=True)
    t.start()

    assert started.wait(timeout=1)

    # 队列为空，消费者应该阻塞
    assert not finished.wait(timeout=0.1)

    # 放入元素，唤醒消费者
    queue.enqueue(100)

    assert finished.wait(timeout=1)
    assert results == [100]
    assert queue.size() == 0

    t.join(timeout=1)
    assert not t.is_alive()

    print("空队列阻塞测试通过")
```

这里使用 `Event` 记录线程的执行状态：`started` 表示线程已经启动、即将执行队列操作，`finished` 表示线程已完成队列操作；`wait(timeout)` 在指定时间内等待事件发生，返回是否成功等到事件。通过检查 `finished` 是否发生，可以判断线程是否在观察时间内完成操作。

### 4. 多线程并发测试

启动三个生产者和三个消费者，每个生产者生产 100 个元素，每个消费者消费 100 个元素，验证是否存在数据丢失、重复消费或线程无法结束的问题。

```python
def test_concurrent():
    queue = BoundedBlockingQueue(5)

    results = []
    result_lock = Lock()

    def producer(start):
        for i in range(start, start + 100):
            queue.enqueue(i)

    def consumer():
        for _ in range(100):
            element = queue.dequeue()

            with result_lock:
                results.append(element)

    producers = [
        Thread(
            target=producer,
            args=(i * 100,),
            daemon=True
        )
        for i in range(3)
    ]

    consumers = [
        Thread(target=consumer, daemon=True)
        for _ in range(3)
    ]

    threads = producers + consumers

    for t in threads:
        t.start()

    for t in threads:
        t.join(timeout=5)
        assert not t.is_alive(), "线程执行超时"

    # 验证没有数据丢失或重复消费
    assert len(results) == 300
    assert sorted(results) == list(range(300))
    assert queue.size() == 0

    print("多线程并发测试通过")
```

三个生产者分别生产 `0～99`、`100～199`、`200～299`，经容量为 5 的共享阻塞队列，由三个消费者各取出 100 个；由于多个消费者的执行顺序不确定，因此对最终结果排序后再与 `0～299` 比较。

![多线程并发测试示意：三生产者三消费者共享容量为 5 的阻塞队列，汇总结果排序后应恰好包含 0~299](/media/q-pcq-concurrent-test.svg)

图 3　多线程并发测试的 producer / queue / consumer 数据流向与断言目标。

### 5. 执行测试

```python
if __name__ == "__main__":
    test_basic()
    test_full_blocking()
    test_empty_blocking()
    test_concurrent()
```

预期输出：

```
基础功能测试通过
满队列阻塞测试通过
空队列阻塞测试通过
多线程并发测试通过
```

以上测试适合笔试场景。阻塞测试依赖线程调度和时间窗口，并发测试也无法覆盖所有可能的线程执行顺序；正式工程测试还需要更严格的同步控制和整体超时保护。上述代码已在本机运行验证通过。

## 复杂度分析

| 操作 | 时间复杂度 | 原因 |
| --- | --- | --- |
| `enqueue()` | O(1) | `deque` 队尾插入 |
| `dequeue()` | O(1) | `deque` 队首取出 |
| `size()` | O(1) | 直接获取队列长度 |

以上为数据操作的时间复杂度，不包含锁竞争和线程阻塞的等待时间。

队列存储空间复杂度为 $O(\text{capacity})$。如果计入条件变量维护的等待线程记录，还需要考虑等待线程数量。

## 关键知识点与面试追问

### 1. `Condition` 的 `wait()` 做了什么？

`wait()` 主要完成三个操作：

1. 释放当前持有的锁；
2. 阻塞当前线程，等待通知；
3. 被唤醒后，重新获取锁，再从 `wait()` 返回。

例如，生产者发现队列已满，调用 `wait()` 后释放锁，消费者才能获得锁并取出元素，为生产者腾出空位。如果等待时不释放锁，消费者就无法修改队列，生产者也就永远无法继续执行。

### 2. 为什么使用 `while` 而非 `if`？

线程被唤醒后，等待条件不一定仍然成立。先看两种代码的区别：

使用 `if`：

```python
with self.not_empty:
    if not self.queue:
        self.not_empty.wait()

    return self.queue.popleft()
```

使用 `while`：

```python
with self.not_empty:
    while not self.queue:
        self.not_empty.wait()

    return self.queue.popleft()
```

`wait()` 返回后，`if` 会直接执行后面的出队操作，而 `while` 会重新检查队列是否为空。

假设有两个消费者 A、B，一个生产者 P，可以按下面的步骤逐步观察线程执行过程（切换「用 while / 用 if」查看最后一步的不同结局）：

| while 与 if 的执行观察器 | 消费者 A | 生产者 P | 消费者 B | 共享队列 | 锁持有者 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 步骤 1 | 等待中 | 尚未执行 | 尚未执行 | 空 空 空 | 空闲 | A 发现队列为空，调用 wait()，释放锁并进入等待。 |
| 步骤 2 | 等待中 | 尚未执行 | 等待中 | 空 空 空 | 空闲 | B 也发现队列为空，调用 wait() 并进入等待。 |
| 步骤 3 | 已唤醒待竞争锁 | enqueue(10) 后释放锁 | 已唤醒待竞争锁 | 10 空 空 | 空闲 | P 放入元素并通知等待者，notify 不直接交锁，A、B 重新竞争锁。 |
| 步骤 4 | 待竞争锁 | 已完成 | 抢到锁，取走 10 | 空 空 空 | 空闲 | B 抢先拿到锁并取走 10，队列重新变空。 |
| 步骤 5（while） | 复检为空继续 wait | 已完成 | 已完成 | 空 空 空 | A | A 拿到锁后复检发现队列已空，继续等待，安全。 |
| 步骤 5（if） | 直接 popleft 抛出异常 | 已完成 | 已完成 | 空 空 空 | A | 不复检直接出队，空队列抛 IndexError。 |

这里的关键是，**`notify()` 只负责通知线程，并不会直接将锁交给被通知的线程**。消费者 A 被通知后，还需要重新竞争锁；在这个过程中，消费者 B 可能抢先获得锁并取走数据。

此外，某些线程实现还可能出现**虚假唤醒（Spurious Wakeup）**，即没有收到有效通知，线程也可能从等待中返回。

这两种情况的原因不同，但解决方法相同：使用 `while`，每次醒来后重新检查条件。

### 3. 为什么使用两个 Condition？

因为生产者和消费者等待的条件不同。

| 条件变量 | 谁在等待 | 等待什么 | 谁负责通知 |
| --- | --- | --- | --- |
| `not_full` | 生产者 | 队列出现空位 | 消费者 |
| `not_empty` | 消费者 | 队列出现数据 | 生产者 |

如果只使用一个 Condition，生产者和消费者就会在同一个条件变量上等待。此时使用 `notify()`，可能唤醒不应该继续执行的线程，甚至导致本来可以继续执行的线程一直等待；通常需要使用 `notify_all()` 配合条件检查。使用两个 Condition 可以有针对性地唤醒对应类型的线程，减少无效唤醒。

### 4. 为什么两个 Condition 共用一把锁？

因为生产者和消费者操作的是同一个共享队列。如果分别使用两把锁，生产者持有自己的锁时，消费者仍然可以获得另一把锁并修改队列，这就无法保证「检查队列状态」和「修改队列」之间的互斥性。共用一把锁，可以保证同一时间只有一个线程检查和修改队列。

### 5. `notify()` 和 `notify_all()` 有什么区别？

| 方法 | 作用 |
| --- | --- |
| `notify()` | 通知一个等待中的线程 |
| `notify_all()` | 通知所有等待中的线程 |

本题每次入队只增加一个元素、每次出队只释放一个空位，因此通知一个对应类型的线程即可。如果使用 `notify_all()`，可能导致大量线程同时醒来并竞争同一把锁，但最终只有一个线程能获得数据或空位，其他线程还需要重新等待。需要注意，`notify()` 和 `notify_all()` 都不会立即释放锁。

### 6. 为什么使用 `deque`，而不是 `list`？

因为队列需要频繁执行队尾插入和队首删除操作。

| 操作 | `list` | `deque` |
| --- | --- | --- |
| 队尾插入 | O(1)，均摊 | O(1) |
| 队首删除 | O(n) | O(1) |
| 获取长度 | O(1) | O(1) |

`list.pop(0)` 删除第一个元素后需要移动后续元素，`deque.popleft()` 可以直接从队首取出元素，因此更适合实现队列。

### 7. Python 已经有 GIL，为什么还需要 Lock？

GIL（全局解释器锁）在启用它的 CPython 中限制同一时间执行 Python 字节码的线程数量，但不能保证多个操作作为一个整体执行。

例如：

```python
if len(queue) < capacity:
    queue.append(element)
```

检查队列长度和插入元素是两个操作，线程可能在两者之间发生切换。因此，即使存在 GIL，也需要使用 `Lock` 保证整个检查和修改过程的线程安全。

### 8. 实际开发中需要自己实现吗？

通常不需要。Python 标准库已经提供了线程安全的阻塞队列 `queue.Queue`：

```python
from queue import Queue

queue = Queue(maxsize=10)

queue.put(1)      # 队列满时阻塞
queue.get()       # 队列空时阻塞
queue.qsize()     # 获取当前队列长度
```

实际开发中优先使用标准库。本题主要考察是否理解线程安全、锁、条件变量以及阻塞与唤醒机制的底层实现。

**参考资料**：[LeetCode 1188. 设计有限阻塞队列](https://leetcode.cn/problems/design-bounded-blocking-queue/)、[Python `threading` 官方文档](https://docs.python.org/zh-cn/3/library/threading.html)、[Python `queue` 官方文档](https://docs.python.org/zh-cn/3/library/queue.html)、[Python `collections.deque` 官方文档](https://docs.python.org/zh-cn/3/library/collections.html#collections.deque)。
