{"id":"q-coding-async-concurrency-limit","title":"如何实现异步任务并发数量控制？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用 asyncio.Semaphore 实现异步任务并发数量控制（优先级 S·★）：信号量内部是一个计数器，acquire 时减 1、到 0 就挂起当前协程，release 时加 1 并唤醒一个等待者；用 async with 包裹任务可保证异常或取消时也归还许可，避免许可泄漏。时间上调度开销 O(1)，总耗时取决于最慢的任务和并发上限。","tags":["手撕算法","AI 工程","asyncio","Semaphore","并发控制"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 55 题","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（限制同时运行的协程、确保异常后释放许可）取自原题面；实现依据为 asyncio.Semaphore 官方文档。","updatedAt":"2026-12-29T03:25:08.000Z"}

## 题目信息

- **题目 ID**：`q-coding-async-concurrency-limit`
- **对应原题**：无，工程实现题
- **考点**：asyncio、Semaphore
- **优先级**：S · ★
- **练习要求**：限制同时运行的协程；确保异常后释放许可
- **相关资料**：[asyncio 同步原语官方文档（`Semaphore`）](https://docs.python.org/zh-cn/3/library/asyncio-sync.html#asyncio.Semaphore)

### 题目描述

实现一个异步任务的并发控制工具：给定一批协程和并发上限 `limit`，让任意时刻最多只有 `limit` 个协程在运行，其余排队等待。

| 场景 | 期望行为 |
| --- | --- |
| 10 个协程、上限 3 | 同一时刻最多 3 个在跑，跑完一个补一个 |
| 某个协程抛异常 | 许可被归还，后面的协程不受影响 |
| 某个协程被取消 | 许可被归还，不会永久占用 |
| 上限大于任务数 | 全部同时运行，等价于直接 `gather` |

## 题目分析

### 1. 为什么不能直接 gather

`asyncio.gather(*coros)` 会把所有协程一次性提交给事件循环，10 个协程就是 10 个同时在跑。实际场景里这会出问题：

- **下游有并发或连接数限制**：数据库连接池只有 5 个连接，100 个查询同时发过去只会排队超时；
- **内存和文件句柄有限**：每个协程持有一个大缓冲区或一个 HTTP 连接，同时开太多会耗尽；
- **限流配额是按并发算的**：很多 API 的限制是「同时最多 N 个请求」而不是「每秒 N 个」。

所以需要一把「闸门」，放行前先数一数现在有几个在跑。

### 2. 信号量就是这把闸门

`asyncio.Semaphore(limit)` 内部维护一个计数器，初始值是 `limit`：

- `acquire()`：计数器减 1。如果减完是负数（已经没有许可），当前协程**挂起**在等待队列里，不阻塞整个事件循环；
- `release()`：计数器加 1，并唤醒等待队列里的一个协程。

「挂起」和「阻塞」的区别是关键：`asyncio` 版本在等待时把控制权交还给事件循环，其他协程继续跑；`threading.Semaphore` 会直接卡住整个线程。

### 3. 必须保证异常时归还许可

最常见的错误写法是手动配对：

```python
await sem.acquire()
await do_work()        # 如果这里抛异常
sem.release()          # 这一行永远不会执行，许可永久泄漏
```

泄漏的许可不会再回来，跑够 `limit` 次异常后整个系统就死锁了。正确做法是用 `async with sem`，它在 `__aexit__` 里释放许可，异常和取消都会走到。

![三张卡片展示并发上限为 2 时的运行过程：初始 2 个许可，A 和 B 各取一个同时运行；C 和 D 到来时许可为 0，进入等待队列挂起；A 完成后归还许可，C 被唤醒接手](/media/q-coding-async-concurrency-limit.svg)

图 1　并发上限为 2 时许可的流转：许可数决定谁能运行，任务完成即归还。

### 4. 为什么不用线程池

`ThreadPoolExecutor(max_workers=limit)` 也能限制并发，但它用线程承载任务，对 `async` 函数要先 `run_in_executor` 包一层，开销和心智负担都更大。既然任务本身就是协程，直接用信号量最自然。

## 参考回答

```python
import asyncio


async def _limited(sem, coro):
    """在信号量保护下运行一个协程；异常或取消时也保证归还许可。"""
    async with sem:
        return await coro


async def run_limited(coros, limit):
    """并发执行 coros，任意时刻最多 limit 个在运行。"""
    sem = asyncio.Semaphore(limit)
    return await asyncio.gather(*(_limited(sem, c) for c in coros))
```

`_limited` 把「取许可 → 执行 → 还许可」包成一体，调用方只需把协程交给 `run_limited`。因为用的是 `async with`，无论任务正常返回、抛异常还是被取消，许可都会归还。

`run_limited` 本身不关心顺序：`gather` 会按传入顺序收集结果，等待队列是先进先出。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 单次取/还许可 | $O(1)$ | 计数器加减加一次队列操作 |
| 调度总开销 | $O(n)$ | $n$ 个任务各取一次、还一次许可 |
| 空间 | $O(n)$ | `gather` 要保存 $n$ 个任务和它们的结果 |

以上是调度本身的执行开销。**整体耗时**取决于任务自身耗时和并发上限：设任务平均耗时 $t$、任务数 $n$、上限 $L$，理想情况下约 $n \cdot t / L$（前提是任务耗时接近；有一个特别慢的任务会拖长尾部）。

## 关键知识点与面试追问

### 1. 为什么必须用 `async with`，手动 `acquire`/`release` 行不行？

手动配对在任务抛异常时会泄漏许可——`release()` 那行不执行，许可永久丢失，跑够 `limit` 次异常后系统死锁。`async with` 靠 `__aexit__` 保证释放，异常和取消都覆盖。

### 2. 怎么手写一个 `Semaphore`？

核心是「计数器 + 等待队列」，等待要用 `asyncio.Future` 而不是 `Condition`，这样可以精确唤醒指定的一个等待者：

```python
import asyncio


class SimpleSemaphore:
    def __init__(self, value):
        self.value = value
        self.waiters = []          # 等待中的 Future

    async def acquire(self):
        if self.value > 0:
            self.value -= 1
            return
        fut = asyncio.get_running_loop().create_future()
        self.waiters.append(fut)
        await fut                 # 挂起，不阻塞事件循环

    def release(self):
        if self.waiters:
            self.waiters.pop(0).set_result(None)   # 直接把许可交给队首
        else:
            self.value += 1
```

`release` 时如果还有等待者，许可直接传给队首而不经过计数器，这样能保证公平性（先到先得）。

### 3. 限并发和限速率（QPS）有什么区别？

- **限并发**：管「同时有几个在跑」，任务跑得慢就自然降速。适合保护连接池、内存这类资源。
- **限速率**：管「每秒最多发几个」，不管跑多久。适合对付按时间窗口计费的配额，用令牌桶实现，见 [令牌桶限流器](#/doc/q-coding-token-bucket-rate-limiter)。

两者经常配合使用：先限并发保护自己，再限速率保护下游。

### 4. `gather` 和 `TaskGroup` 怎么处理子任务失败？

`asyncio.gather` 默认只要有一个任务抛异常就立刻把异常抛给调用方，但**其他任务不会被取消**，仍在后台跑；传 `return_exceptions=True` 则把所有异常当作结果收集，异常不中断其他任务。

`asyncio.TaskGroup`（3.11+）语义相反：一个任务失败会取消组内其余任务，等它们全部收尾后再抛 `ExceptionGroup`。需要「一个失败全部回滚」时用它更合适。

### 5. 上限设多大合适？

按最稀缺的资源反推：数据库连接池大小、下游允许的并发数、机器能承受的内存占用。经验上从小往大调，观察错误率和延迟拐点；超过拐点后并发再高也只是把排队从自己这里挪到下游。

**参考资料**：[asyncio 同步原语官方文档](https://docs.python.org/zh-cn/3/library/asyncio-sync.html)、[asyncio 任务与协程官方文档](https://docs.python.org/zh-cn/3/library/asyncio-task.html)。
