{"id":"q-coding-async-timeout-cancellation","title":"如何实现异步任务超时与取消？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用 asyncio.wait_for 与 try/finally 实现异步任务超时与取消（优先级 S）：wait_for 到点自动 cancel 内部任务并抛 TimeoutError，被取消的协程在 CancelledError 抛出时执行 finally 清理资源，清理完成后 wait_for 才真正返回；关键是不能吞掉 CancelledError。","tags":["手撕算法","AI 工程","asyncio","Timeout","Cancellation"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 56 题","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（处理超时取消、资源清理、理解取消传播）取自原题面；实现依据为 asyncio 任务与超时官方文档。","updatedAt":"2026-12-29T03:25:08.000Z"}

## 题目信息

- **题目 ID**：`q-coding-async-timeout-cancellation`
- **对应原题**：无，工程实现题
- **考点**：Timeout、Cancellation
- **优先级**：S
- **练习要求**：处理超时取消、资源清理，理解取消传播
- **相关资料**：[asyncio 任务与超时官方文档](https://docs.python.org/zh-cn/3/library/asyncio-task.html#timeouts)

### 题目描述

实现一个带超时控制的异步任务执行器 `run_with_timeout`：

- 任务在 `timeout` 秒内完成，就返回它的结果
- 超时则取消该任务，并等它把资源清理完，再抛出超时异常
- 被取消的任务必须执行 `finally` 里的清理逻辑（关闭连接、释放锁等）

| 场景 | 期望行为 |
| --- | --- |
| 任务 0.1 秒返回，超时 1 秒 | 正常返回结果 |
| 任务 10 秒，超时 1 秒 | 抛 `TimeoutError`，任务被取消，清理逻辑执行过 |
| 任务本身抛异常 | 异常原样传出，不当作超时 |
| 超时后立即发起下一个任务 | 前一个任务的清理已完成，不占资源 |

## 题目分析

### 1. 超时的本质是「到点取消」

`asyncio` 没有「到点把协程从外部掐掉」的机制——协程只在 `await` 处交出控制权，外部无法在任意位置插入。超时能做到的是：**到点给任务发一个取消信号**，让任务在下一个 `await` 处抛出 `CancelledError`。

`asyncio.wait_for(coro, timeout)` 做的就是这件事：

1. 把协程包成 `Task` 并启动；
2. 到点还没完成就 `task.cancel()`；
3. **等这个任务真正结束**（包括跑完 `finally`），才把 `TimeoutError` 抛给调用方。

第 3 步常被忽略，但它保证了「超时返回时资源已经清理完」，调用方可以立刻发起下一个任务而不用担心前一个还在后台收尾。

### 2. 取消是协作式的，靠 try/finally 收尾

任务收到取消信号后，在下一个 `await` 点抛出 `CancelledError`。这个异常会沿着调用栈向上传播，途中的 `finally` 块照常执行——清理逻辑就写在这里。

```python
async def worker():
    conn = await open_conn()
    try:
        await long_running()      # 取消信号在这里生效
    finally:
        await conn.close()        # 取消时也会执行
```

### 3. 最容易犯的错：吞掉 CancelledError

`CancelledError` 继承自 `BaseException`（不是 `Exception`），正是为了防止被 `except Exception` 误捕。但显式捕获后**必须重新抛出**：

```python
except asyncio.CancelledError:
    cleanup()
    # 忘了 raise —— 调用方以为任务正常结束，取消语义被破坏
```

吞掉之后 `wait_for` 就等不到任务结束，超时控制失效。所以捕获后要么重新 `raise`，要么用 `task.uncancel()` 明确表示「我处理完了但仍要取消」。

![三张卡片展示 wait_for 的超时与取消过程：任务正常完成时直接返回结果；超时则发 cancel 信号，任务在 await 点抛出 CancelledError；finally 清理执行完，wait_for 才抛出 TimeoutError](/media/q-coding-async-timeout-cancellation.svg)

图 1　超时即取消：`wait_for` 等清理完成后再抛 `TimeoutError`。

### 4. 取消会向下传播

`wait_for` 取消的是它直接持有的那个任务；如果任务内部又 `gather` 了子任务，取消会继续往下传给子任务——这是 `asyncio` 的默认行为，也是「一个请求超时，它开的连接和子任务都收掉」的基础。

## 参考回答

```python
import asyncio


async def run_with_timeout(coro, timeout):
    """执行协程；超时则取消它并等清理完成，再抛出 TimeoutError。"""
    task = asyncio.create_task(coro)
    try:
        return await asyncio.wait_for(task, timeout)
    except asyncio.TimeoutError:
        # wait_for 已经取消任务并等它结束，这里只需把超时抛给调用方
        raise
    except BaseException:
        # 其他异常或外部取消：确保任务不会留在后台
        task.cancel()
        raise


async def worker(name):
    """示例任务：演示取消时 finally 仍会执行。"""
    print(f"{name} 开始")
    try:
        await asyncio.sleep(10)            # 模拟耗时操作
        return f"{name} 完成"
    finally:
        print(f"{name} 清理资源")           # 取消时也会执行
```

`run_with_timeout` 里 `except BaseException` 分支处理的是「调用方自己被取消」或「任务抛了别的异常」的情况：把任务取消掉再重新抛出，避免任务残留在后台。

`worker` 的 `finally` 是资源清理的落点。`await` 写在 `finally` 里是允许的，清理本身可以是异步操作（关闭连接、刷缓冲区）。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 调度开销 | $O(1)$ | 创建一个 `Task`、注册一个定时器、一次取消 |
| 空间 | $O(1)$ | 只保存 `task` 和定时器句柄 |

调度开销与任务内部做什么无关。**整体耗时**上界是 `timeout` 加上清理逻辑的耗时——如果 `finally` 里还有长耗时的 `await`，超时返回会被推迟。

## 关键知识点与面试追问

### 1. 为什么 `CancelledError` 继承 `BaseException` 而不是 `Exception`？

防止被 `except Exception` 误捕。取消是控制流信号而非业务错误，一旦被宽泛的 `except Exception` 吞掉，取消语义就失效了——`wait_for` 会一直等一个本该结束的任务。Python 3.8 起 `CancelledError` 从 `Exception` 移到了 `BaseException`。

### 2. `wait_for` 和 `asyncio.timeout` 有什么区别？

`asyncio.timeout(delay)`（3.11+）是上下文管理器，作用范围是一段代码而不只是单个协程，适合给「多个 await 组成的整体」加超时：

```python
async with asyncio.timeout(5):
    a = await step1()
    b = await step2(a)      # 两个步骤共用 5 秒预算
```

超时时它把 `TimeoutError` 抛在 `async with` 内部，`CancelledError` 会被转成 `TimeoutError` 传出。`wait_for` 更适合给单个协程加超时。

### 3. 清理逻辑里的 `await` 被再次取消怎么办？

`finally` 里如果 `await` 一个耗时操作，取消信号可能再次生效，导致清理被打断。两种做法：

- `asyncio.shield(coro)`：保护清理协程不被外层取消影响；
- `task.uncancel()`（3.11+）：明确抵消一次取消计数，让清理能跑完。

超时预算也要留出清理时间——只给 1 秒超时却指望清理跑完 2 秒是不现实的。

### 4. 超时后怎么知道任务到底做完了多少？

`wait_for` 抛 `TimeoutError` 时任务已经结束（被取消），它的结果被丢弃。如果需要保留部分结果，让任务自己维护一个进度对象，或用 `asyncio.wait` 拿到 `Task` 对象后自行判断：

```python
done, pending = await asyncio.wait({task}, timeout=5)
if pending:
    task.cancel()
    partial = task.get_name()      # 任务自己的状态自己去取
```

### 5. 取消和 `kill -9` 有什么本质区别？

取消是协作式的：只能让任务在下一个 `await` 点退出，如果任务里是一段纯 CPU 循环且没有 `await`，取消信号会一直排队等不到响应。`kill -9` 是强制终止进程，什么都来不及清理。所以长时间运行的同步计算要主动插入 `await asyncio.sleep(0)` 让出控制权。

**参考资料**：[asyncio 任务与超时官方文档](https://docs.python.org/zh-cn/3/library/asyncio-task.html#timeouts)、[asyncio 协程与任务（取消）官方文档](https://docs.python.org/zh-cn/3/library/asyncio-task.html#task-cancellation)。
