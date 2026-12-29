{"id":"q-coding-dag-task-scheduler","title":"如何实现基于 DAG 的任务调度器？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用 Kahn 拓扑排序实现 DAG 任务调度器（优先级 S）：统计每个任务的入度（未完成的前置数），入度为 0 的任务就绪并发执行，完成后把后继入度减 1，归零即入下一批；调度结束后仍有任务入度不为 0 就说明依赖成环。依赖失败传播靠标记 failed 集合，下游任务直接跳过。","tags":["手撕算法","AI 工程","拓扑排序","依赖调度","DAG","并发控制"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 58 题","factStatus":"工程实现题，无对应的 LeetCode 原题（思想与 LeetCode 210 课程表 II 同源）。练习要求（检测环、调度就绪节点、支持并发及依赖失败传播）取自原题面；实现依据为 graphlib 官方文档。","updatedAt":"2026-12-29T03:25:08.000Z"}

## 题目信息

- **题目 ID**：`q-coding-dag-task-scheduler`
- **对应原题**：无，工程实现题（思想与 LeetCode 210「课程表 II」同源）
- **考点**：拓扑排序、依赖调度
- **优先级**：S
- **练习要求**：检测环，调度就绪节点；支持并发及依赖失败传播
- **相关资料**：[graphlib 官方文档](https://docs.python.org/zh-cn/3/library/graphlib.html)

### 题目描述

实现一个基于 DAG（有向无环图）的任务调度器：

- 输入一批任务和它们的依赖关系（每个任务需要哪些任务先完成）
- 依赖全部完成的任务可以执行，**互不依赖的任务要并发执行**
- 依赖成环时能检测出来并报错
- 某个任务失败后，依赖它的下游任务不再执行

| 场景 | 期望行为 |
| --- | --- |
| A → B → C（串行链） | 严格按 A、B、C 顺序执行 |
| A → B、A → C（分叉） | A 完成后 B 和 C 并发执行 |
| A → B、A → C、B → D、C → D（菱形） | 分四批：A / B、C / D |
| A → B、B → A（环） | 报错，指出成环的任务 |
| A 失败，B 依赖 A | B 不执行，标记为失败 |

## 题目分析

### 1. 把依赖关系看成入度

每个任务有一个**入度**（in-degree）：它还缺多少个前置任务没完成。入度为 0 就意味着「可以跑了」。

- 任务 A 没有依赖 → 入度 0 → 第一批就绪；
- 任务 B 依赖 A → 入度 1 → A 完成后入度减到 0 → 第二批就绪；
- 任务 D 依赖 B 和 C → 入度 2 → B、C 都完成才减到 0 → 第三批就绪。

这就是 **Kahn 拓扑排序**：反复「取出就绪任务 → 执行 → 更新后继入度」，直到没有任务可取。

### 2. 环检测是自然结果

如果依赖成环（A → B → A），环上的任务谁都没法先完成——A 等 B，B 等 A，两个的入度都到不了 0。调度循环会因为「没有就绪任务」而提前结束。

所以判断方法很简单：**调度结束后如果还有任务的入度不为 0，这部分就是成环的任务**。不需要额外的 DFS 判环。

### 3. 并发靠「同批 gather」

同一批就绪的任务互不依赖，可以放心并发。用 `asyncio.create_task` 全部启动，再 `gather` 等这一批跑完，然后统一更新入度、收集下一批。

![一个菱形依赖图：A 无依赖，B 和 C 都依赖 A，D 依赖 B 和 C；右侧三批调度结果依次为第 1 批 A、第 2 批 B 与 C 并发、第 3 批 D；底部说明环检测与失败传播的做法](/media/q-coding-dag-task-scheduler.svg)

图 1　菱形依赖图的分批调度：入度归零即进入下一批。

### 4. 依赖失败传播

某个任务失败后，依赖它的下游任务**不应该**再执行——数据已经不对了，跑下去只会产生错误结果。

做法是维护一个 `failed` 集合。每轮开始时先检查：就绪任务里如果有任何上游失败，直接把它也标进 `failed`、不执行，只把它对后继的入度更新传下去（这样下游也会被连带标记）。

## 参考回答

```python
import asyncio


class DAGScheduler:
    """基于 Kahn 拓扑排序的 DAG 调度器：入度为 0 的任务并发执行。"""

    def __init__(self, tasks, deps):
        self.tasks = tasks            # {任务名: 协程函数}
        self.deps = deps              # {任务名: [前置任务名]}

    def _graph(self):
        """由依赖关系推出入度表和后继表。"""
        indegree = {name: 0 for name in self.tasks}
        children = {name: [] for name in self.tasks}
        for name, pres in self.deps.items():
            for p in pres:
                if p not in self.tasks:
                    raise ValueError(f"未知的前置任务：{p}")
                children[p].append(name)
                indegree[name] += 1
        return indegree, children

    def _has_failed_parent(self, name, failed):
        """判断任务是否有失败的上游。"""
        return any(p in failed for p in self.deps.get(name, []))

    async def run(self):
        indegree, children = self._graph()
        ready = [name for name, d in indegree.items() if d == 0]
        results, failed = {}, set()

        while ready:
            # 依赖失败传播：上游失败的任务不再执行，直接标记为失败
            runnable = []
            for name in ready:
                if self._has_failed_parent(name, failed):
                    failed.add(name)
                else:
                    runnable.append(name)

            # 同一批就绪任务并发执行
            batch = {name: asyncio.create_task(self.tasks[name]()) for name in runnable}
            await asyncio.gather(*batch.values(), return_exceptions=True)

            for name, task in batch.items():
                if task.exception() is None:
                    results[name] = task.result()
                else:
                    failed.add(name)

            # 更新后继入度，收集下一批就绪任务
            next_ready = []
            for name in ready:
                for child in children[name]:
                    indegree[child] -= 1
                    if indegree[child] == 0:
                        next_ready.append(child)
            ready = next_ready

        # 入度仍不为 0 的任务无法调度，说明依赖成环
        blocked = [name for name, d in indegree.items() if d > 0]
        if blocked:
            raise ValueError(f"依赖成环，无法调度：{blocked}")

        return results, failed
```

`_graph` 一次遍历就同时建好入度表和后继表，`children` 用来在任务完成后快速找到「谁在等我」。

`run` 的循环体固定四步：挑出可执行任务 → 并发执行这一批 → 收集结果与失败标记 → 更新入度并收集下一批。注意入度更新遍历的是 `ready`（含被跳过的任务），因为它们对后继的依赖依然算「已了结」。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 建图 | $O(V + E)$ | $V$ 个任务、$E$ 条依赖边各遍历一次 |
| 调度 | $O(V + E)$ | 每个任务入度归零一次，每条边触发一次入度减 1 |
| 失败传播检查 | $O(V + E)$ | 每个任务检查一次它的上游，总量等于边数 |
| 空间 | $O(V + E)$ | 入度表、后继表、结果表 |

以上是调度本身的开销，不包含任务自身的执行时间。**整体耗时**取决于关键路径长度（最长的依赖链）和每批的并发度。

## 关键知识点与面试追问

### 1. Kahn 算法和 DFS 拓扑排序怎么选？

- **Kahn**：靠入度驱动，天然产出「哪些任务现在能跑」，适合调度场景。判环也简单——剩余入度不为 0 的就是环。
- **DFS**：靠递归访问和后序反转得到拓扑序，代码更短但不能直接给出「就绪集合」，做调度还得再转一道。

调度器用 Kahn。DFS 适合只需要「一个合法顺序」的场景。

### 2. 能不能不按批、谁先完成谁就触发下游？

能。把「批次」换成「完成事件」：每个任务完成后立刻检查它的后继是否入度归零，归零就立刻 `create_task` 启动。这样不用等整批跑完，吞吐更高。代价是要处理并发修改入度表（加锁或只用单线程事件循环），以及失败传播的时机更复杂。

### 3. 关键路径（最长依赖链）怎么求？

在拓扑排序过程中顺便递推：`finish[v] = max(finish[u] for u in 前置) + cost[v]`。跑完一遍拓扑序就得到每个任务的最早完成时间，最大值就是关键路径长度。它决定了调度的理论最短耗时——加机器也压不下去。

### 4. 任务失败后，除了跳过下游还能怎么办？

- **重试**：先按退避策略重试几次，全部失败再跳过下游，见 [指数退避重试](#/doc/q-coding-exponential-backoff-retry)。
- **降级**：给下游传一个默认值或空结果，让它继续跑（适合下游能容忍缺失数据的场景）。
- **整体中止**：任一任务失败就取消所有在跑的任务，适合强一致要求的工作流。

选哪个取决于业务对「部分结果」的容忍度。

### 5. 标准库有现成的吗？

`graphlib.TopologicalSorter`（3.9+）实现了 Kahn 算法，提供 `prepare()`、`get_ready()`、`done()` 三个方法，可以流式地一轮轮取就绪任务。它不负责执行和并发，需要自己配合 `asyncio`——面试时手写一遍更体现基本功。

**参考资料**：[graphlib 官方文档](https://docs.python.org/zh-cn/3/library/graphlib.html)、[asyncio 任务与协程官方文档](https://docs.python.org/zh-cn/3/library/asyncio-task.html)。
