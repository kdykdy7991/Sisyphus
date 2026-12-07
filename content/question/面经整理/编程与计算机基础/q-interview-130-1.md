{"id":"q-interview-130-1","title":"Python 中如何创建、等待和取消协程任务？它和需要持久化的后台任务有什么区别？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"区分协程调度、非阻塞 I/O 与 CPU 并行。","tags":["并发","Python"],"related":["database-async-foundations"],"stage":"实现机制","status":"needs-research","parent":"q-interview-388","source":"本地原稿 Q144；K236","factStatus":"通用原理；项目实践为验证方案","updatedAt":"2026-12-03T08:32:55.000Z"}

## 题目信息

- 问题类型：实现机制
- 出现频次：1 份面经，1 处原问

## 考察意图

考查 Python 异步的调度和完成通知。

## 参考回答

对 I/O 密集任务，可把 awaitable 写成协程，用 asyncio.create_task 交给事件循环并发调度，再 await 任务结果。协程等待 I/O 时让出执行权，完成后 Future 或底层事件使任务重新可运行。要处理超时、取消和异常，避免创建后无人等待的任务。

## 深入理解

在协程里同步阻塞会堵住事件循环。CPU 密集任务通常要放到进程或适当执行器，async 本身不会让 CPU 计算并行。

## 项目实践

可用两个模拟 I/O 操作验证重叠等待，另注入超时确认子任务与资源正确收尾。

## 来源

- `10_网龙科技.md:106`，原条目 `130-1`。该出处的上级提问为 [你有接触一些web侧的开发吗？比如FastAPI?](#/doc/q-interview-130)。

  > Python里面实现一个异步任务要怎么做？
