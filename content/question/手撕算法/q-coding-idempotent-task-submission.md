{"id":"q-coding-idempotent-task-submission","title":"如何实现支持幂等性的任务提交接口？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用幂等键实现任务提交接口的幂等性（优先级 S）：同键同参数的重复请求返回首次结果，同键不同参数报冲突；用 asyncio.Lock 保护检查与写入，避免并发请求重复执行；状态表保存幂等键、参数指纹和结果，并给出并发冲突与分布式场景的处理思路。","tags":["手撕算法","AI 工程","幂等键","重复请求","并发控制"],"related":["q-backend-idempotency"],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 59 题","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（同键同请求返回已有结果、并发冲突和不同参数需明确处理）取自原题面；幂等键语义参考 Stripe 幂等请求文档。","updatedAt":"2026-12-29T03:25:08.000Z"}

## 题目信息

- **题目 ID**：`q-coding-idempotent-task-submission`
- **对应原题**：无，工程实现题
- **考点**：幂等键、重复请求
- **优先级**：S
- **练习要求**：同键同请求返回已有结果；并发冲突和不同参数需明确处理
- **相关资料**：[Stripe 幂等请求文档](https://docs.stripe.com/api/idempotent_requests)

### 题目描述

实现一个支持幂等性的任务提交接口 `submit(key, params, handler)`：

- **首次提交**：执行 `handler(params)`，记录幂等键和结果
- **同键同参数重复提交**：不重复执行，直接返回首次记录的结果
- **同键不同参数**：拒绝并报冲突错误（说明键被复用）
- **并发同键请求**：只执行一次，其余等待或返回已有结果

| 场景 | 期望行为 |
| --- | --- |
| 首次用键 `k1` 提交 `{a: 1}` | 执行 `handler`，返回结果 |
| 再次用 `k1` 提交 `{a: 1}` | 不执行，返回上次结果 |
| 用 `k1` 提交 `{a: 2}` | 报冲突错误 |
| 两个线程同时用 `k1` 提交 `{a: 1}` | `handler` 只被调用一次 |
| 首次执行抛异常 | 记录被清除，允许后续重试 |

## 题目分析

### 1. 幂等性解决什么问题

网络请求可能因为超时、连接断开而「结果未知」——客户端不知道服务端到底执行了没有，只能重发。如果接口不幂等，重发就可能造成重复扣款、重复下单、重复发消息。

**幂等键**（idempotency key）就是客户端为一次业务操作生成的唯一标识（通常用 UUID），重发时带着同一个键。服务端靠它判断「这次请求是不是已经处理过」。

### 2. 状态表记录「键 → 参数 + 结果」

服务端维护一张状态表：

| 幂等键 | 参数指纹 | 状态 | 结果 |
| --- | --- | --- | --- |
| `k1` | `hash({a:1})` | `done` | `{id: 42}` |

新请求到来时查表：

- **查不到** → 首次请求，登记键后执行；
- **查到且参数指纹一致、状态为 `done`** → 直接返回结果；
- **查到但参数指纹不同** → 键被复用，报冲突；
- **查到且状态为 `in_progress`** → 有并发请求正在执行，等它的结果。

### 3. 为什么要存参数指纹

只存幂等键不够。客户端可能因为 bug 把同一个键用在不同的请求上——比如第一次提交 `{a: 1}`，第二次提交 `{a: 2}`。如果只判断键存在就返回旧结果，第二次请求就静默失败了。

存一份参数的哈希值，键相同但指纹不同就明确报错，比悄悄返回旧数据安全得多。

### 4. 并发冲突：检查与写入必须原子

两个请求带着同一个键几乎同时到达：

```
线程 A：查表 → 没有 → 准备执行
线程 B：查表 → 没有 → 准备执行      ← 两个都以为自己是首次
线程 A：执行 handler
线程 B：执行 handler                ← 重复执行，幂等失效
```

「查表」和「登记」之间必须没有间隙。用 `asyncio.Lock` 把「查表 + 登记状态」包成原子操作，第二个请求就能看到 `in_progress` 状态。

![三张卡片展示幂等键的三种情况：首次提交时查表未命中、登记键并执行 handler；同键同参数重复提交时命中记录、直接返回结果不重复执行；同键不同参数时指纹不匹配、报冲突错误。底部说明检查与登记必须原子操作](/media/q-coding-idempotent-task-submission.svg)

图 1　幂等键的三条分支：未命中执行、命中返回、指纹不符报冲突。

## 参考回答

```python
import asyncio
import hashlib
import json


def fingerprint(params):
    """把参数规整成一个稳定的指纹：键排序后序列化再取哈希。"""
    raw = json.dumps(params, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode()).hexdigest()


class IdempotentSubmitter:
    """带幂等键的任务提交器：同键同参返回首次结果，参数不同报冲突。"""

    def __init__(self):
        self.records = {}          # 幂等键 -> {"fp": 参数指纹, "task": Task, "result": 结果}
        self.lock = asyncio.Lock()

    async def submit(self, key, params, handler):
        fp = fingerprint(params)

        async with self.lock:
            record = self.records.get(key)

            if record is None:
                # 首次提交：登记状态并启动任务（放在锁内，保证原子）
                task = asyncio.create_task(handler(params))
                self.records[key] = {"fp": fp, "task": task, "result": None}
                record = self.records[key]
            elif record["fp"] != fp:
                # 同键不同参数：键被复用，明确报冲突
                raise ValueError(f"幂等键 {key} 被用于不同参数")

            task = record["task"]

        # 锁外等待任务完成：锁只保护「查表 + 登记」，不阻塞其他键的请求
        try:
            result = await asyncio.shield(task)
        except Exception:
            # 执行失败：清除记录，允许后续用同一个键重试
            async with self.lock:
                if self.records.get(key) is record:
                    del self.records[key]
            raise

        async with self.lock:
            record["result"] = result
        return result
```

几个关键设计：

- **`sort_keys=True`**：让 `{"a":1,"b":2}` 和 `{"b":2,"a":1}` 得到相同指纹，避免因为参数顺序不同而误判。
- **`asyncio.create_task` 放在锁内**：登记状态和启动任务是一个原子动作，这样并发请求中只有一个能进入「首次提交」分支。
- **`await asyncio.shield(task)` 放在锁外**：如果持锁等待任务完成，一个慢请求会把所有其他键的请求都堵住。`shield` 还能防止当前请求被取消时连带取消掉共享的任务。
- **失败时删除记录**：任务失败说明业务没做成，留着记录会让后续重试拿到失败结果。删掉后可以用同一个键重新提交。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 计算指纹 | $O(m)$ | $m$ 是参数字节数，序列化加哈希各扫一遍 |
| 查表与登记 | $O(1)$ | 一次字典查找加一次写入 |
| 空间 | $O(n \cdot m)$ | $n$ 个幂等键，每条记录存一份指纹和结果 |

以上是接口本身的开销，不包含 `handler` 的执行时间。**内存会随幂等键数量增长**，生产环境必须给记录加过期时间（见追问 1）。

## 关键知识点与面试追问

### 1. 记录要存多久？

存太少，客户端的延迟重试会被当成新请求；存太多，内存或存储撑不住。常见做法是给记录设 TTL（如 24 小时），到期后清理。Stripe 的做法就是保留 24 小时——超过这个时间的重试会被当作新请求处理。TTL 应该大于客户端可能重试的最大时间窗口。

### 2. 单机锁换成多机怎么办？

`asyncio.Lock` 只在本进程内有效，多个实例之间会重复执行。分布式场景有三种做法：

- **Redis + Lua**：把「查键 → 写键 → 执行」的前两步用 Lua 脚本做成原子操作，靠 `SET NX` 抢占；
- **数据库唯一索引**：在幂等键上建唯一索引，插入冲突就说明重复，靠数据库事务保证原子性；
- **先落库再执行**：把「待执行」记录先写进数据库（状态 `pending`），再执行任务，靠事务保证只有一个实例能写入。

### 3. `in_progress` 状态卡住了怎么办？

如果进程在执行中途崩溃，记录会永远停在 `in_progress`，后续请求全被堵住。解决办法是给这个状态也设超时：超过阈值就认为原请求已失败，允许重新执行。或者改成先落库再执行，用数据库事务保证状态不会悬挂。

### 4. 为什么需要幂等键，不能靠业务字段去重？

业务字段（比如订单号）通常做不到全局唯一——用户可能真的下两次相同的订单。幂等键是「这次操作」的标识，由客户端生成，语义上更准确：同一个键代表「同一次意图」，不同键代表「不同的意图，即使参数一样」。

### 5. 幂等和重试是什么关系？

重试是「失败后自动再试」，幂等是「重复执行结果不变」。两者是配套的：正因为有幂等保证，前端和中间件才敢放心重试。相关做法见 [指数退避重试](#/doc/q-coding-exponential-backoff-retry) 和 [后端幂等性设计](#/doc/q-backend-idempotency)。

**参考资料**：[Stripe 幂等请求文档](https://docs.stripe.com/api/idempotent_requests)、[Python `asyncio` 同步原语官方文档](https://docs.python.org/zh-cn/3/library/asyncio-sync.html)。
