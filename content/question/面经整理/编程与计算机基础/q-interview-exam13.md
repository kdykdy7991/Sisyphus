{"id":"q-interview-exam13","title":"如何判断有向图是否存在环？结合 Agent Workflow 说明拓扑排序、环检测与任务依赖的关系。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"用待满足的依赖数引出 Kahn 拓扑排序，准确区分环内任务和被环拖住的任务，并说明工作流排程边界。","tags":["算法","有向图","拓扑排序","Agent","Python"],"related":["q-interview-214"],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:11:26.462Z","source":"《13_字节跳动豆包》面经，原条目 exam13。","factStatus":"按给定任务及依赖边进行教学实现，合法图按原题输出 yes/no，不涉及个人项目。"}

## 题目信息

给定有向的 Agent 工作流，判断它**能不能成为有向无环图**。原问说「由一个 DAG 定义」，这里把它理解为输入声明了任务与依赖，是否有环还需要判断。约定边 `A → B` 表示 A 得先完成，B 才可以开始。无环输出 `"yes"`，有环输出 `"no"`。任务列表包含孤立任务。

## 参考回答

**我先找现在就能开工的任务。** 比如「检索」做完，「汇总」才能开始。那汇总一开始就在等一个任务，我把它的入度记成 1。所有入度为 0 的任务先排进队列。每拿走一个任务，就假装它做完了，给依赖它的任务各减掉一条等待。哪个任务减到 0，就可以进队列。

最后我数一下做掉了多少任务。如果全都能排出来，就没有环。如果队列都空了，还有任务一个也动不了，说明它们里面至少有一圈依赖在互相等。这就是 Kahn 拓扑排序。

```python
from collections import deque


def workflow_cycle_check(tasks, dependencies):
    graph = {task: [] for task in tasks}
    indegree = dict.fromkeys(graph, 0)

    for before, after in dependencies:
        if before not in graph or after not in graph:
            raise ValueError("unknown workflow task")
        graph[before].append(after)
        indegree[after] += 1

    ready = deque(task for task in graph if indegree[task] == 0)
    done = 0
    while ready:
        task = ready.popleft()
        done += 1
        for after in graph[task]:
            indegree[after] -= 1
            if indegree[after] == 0:
                ready.append(after)

    return "yes" if done == len(graph) else "no"
```

## 深入理解

### 队列空了，为什么就知道图里有环

如果还有任务没处理，队列又是空的，那剩下的每个任务都至少在等另一个没处理完的任务。我可以随便挑一个，顺着「它在等谁」一直往回找。任务数量有限，找下去迟早会遇见走过的同一个任务，那里就绕成了一圈。

![左边是两个起始任务汇合后继续执行，右边 A 和 B 互相等待，还拖住了排在下游的 C](/media/workflow-cycle-kahn-trace.svg)

> **一边能排完，一边卡在互相等待**。左侧的两个起始任务都完成后，汇总才能解锁。右侧的 A 和 B 在环里，C 只是被它们拖住。剩下的任务名单可以用于排查，不能直接当成环上的任务名单。
>
> 本题绘制。入度与拓扑排序的证明参考 [伊利诺伊大学 CS 374 讲义](https://courses.grainger.illinois.edu/cs374al1/fa2024/lec/notes/06-dfs.pdf#page=7)。

每个任务最多入队一次，每条依赖边最多减一次入度。时间 $O(V+E)$，存图、入度和队列一起用 $O(V+E)$ 空间。空图返回 `"yes"`，自依赖 `A → A` 返回 `"no"`。如果某条边重复出现，建图和减入度都按同样次数处理，结果仍然正确。

### 放到 Agent Workflow 里怎么用

我会在启动工作流之前先跑一遍这个检查。真正执行时，A **成功完成且产物可用**，才通知依赖它的 B 可以减一。两个任务同时就绪时可以考虑并行，不过能同时开工还要看它们是不是会写同一份数据，以及运行时的并发限制。拓扑排序只回答依赖先后，资源冲突要另外处理。

## 可能追问

- **如果要把具体的环打印出来呢？** 我会用三色 DFS。白色是还没见过，灰色是当前这条搜索路径上，黑色是这条支路已检查完。走到灰色节点时，从当前路径截出这一圈。走到黑色节点只是遇见已经查过的分支，比如沿两条路径都能到达同一个汇合任务。
- **工作流允许「评估失败就重试」怎么表示？** 可以把有上限的重试放在一个任务内部，外层依赖图仍保持无环。若允许任务显式回到上一步，就需要定义循环次数、退出条件和每轮状态的传递方式。
- **排序结果一定唯一吗？** 若当前有两个任务都不欠依赖，两者的先后可以互换。需要稳定顺序时再另外规定如何从就绪集合选任务。

## 关联阅读与来源

- [Agent 并行工具执行与任务依赖](#/doc/q-interview-214)。
- 用户提供的 `13_字节跳动豆包.md:260`，原条目 `exam13`。
- [LeetCode 207 · Course Schedule](https://leetcode.com/problems/course-schedule/) 是相同的有向依赖判环问题。
