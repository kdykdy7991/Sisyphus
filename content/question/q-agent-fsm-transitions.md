{"id":"q-agent-fsm-transitions","title":"实现一个简单的 FST（有限状态机）来管理 Agent 的状态，状态包括 INIT、PLANNING、EXECUTING、CHECKING、COMPLETED、FAILED，状态转换的触发条件是什么？","type":"question","category":"Agent 工程","date":"2026-12-25","summary":"用 Python 枚举和迁移表实现六状态 Agent，区分重试、继续与重新规划，并用守卫条件约束执行预算和终态。","tags":["FSM","有限状态机","Agent Runtime","Python","手撕代码"],"related":["q-agent-loop-stop","q-tool-failure-policy","q-agent-harness-runtime-architecture","q-agent-cooperative-cancellation"],"stage":"实现机制","source":"用户提供的题目与示例代码。Operation 状态对照 skdy-agent-acceptance a7b88cd 的 Pi Server orchestration/router-api-documentation.ts。","factStatus":"六状态 FSM 为面试教学示例，预算为示例值，项目 Operation 生命周期另行说明。"}

## 参考回答

题目里的有限状态机通常缩写为 **FSM**。我会用一张表定义当前状态收到什么事件后能去哪，再用守卫条件检查这次迁移是否还有预算。

Agent 从 INIT 开始，输入和配置校验通过后进入 PLANNING，计划生成后进入 EXECUTING。**一次执行结束，只能说明拿到了结果**，所以接下来要进入 CHECKING。确认任务目标达成，才能转到 COMPLETED。

如果目标还没达成，要看原因。比如查设备日志时网络超时，这次查询可以安全重试，就留在 EXECUTING 再试一次。日志拿到了，计划里还要查监控，就从 CHECKING 回到 EXECUTING 执行下一步。如果日志表明原先怀疑的设备根本没参与这次通信，就回到 PLANNING 换调查路径。

我会同时限制单步重试次数和整项任务的执行次数。遇到不可恢复的错误，或者还需要执行但预算已经用完，就进入 FAILED。两个终态都拒绝后续事件。

## Agent 的状态如何定义？

| 状态 | 进入该阶段后，运行时做什么 |
| --- | --- |
| `INIT` | 加载配置、初始化上下文、校验输入 |
| `PLANNING` | 根据目标和已有证据制定或调整计划 |
| `EXECUTING` | 执行当前步骤，调用工具并收集观察结果 |
| `CHECKING` | 对照验收条件判断目标是否达成、原计划是否仍有效 |
| `COMPLETED` | 保存最终结果并释放资源 |
| `FAILED` | 记录失败原因、保留现场并释放资源 |

## 状态转换的触发条件是什么？

**状态（State）**表示当前阶段，**事件（Event）**描述发生了什么，**转换（Transition）**规定允许走哪条边，**守卫条件（Guard）**决定这条边现在能不能走。例如收到 `retry` 时，只有当前步骤允许安全重复、重试次数和总执行次数都有余量，才能再次执行。

| 当前状态 | 事件与触发条件 | 下一状态 |
| --- | --- | --- |
| INIT | `ready`，初始化成功 | PLANNING |
| INIT | `fail`，输入校验或初始化失败 | FAILED |
| PLANNING | `plan_done`，计划可执行且还有预算 | EXECUTING |
| PLANNING | `fail`，规划失败，或准备执行时预算不足 | FAILED |
| EXECUTING | `execute_done`，当前步骤执行完毕 | CHECKING |
| EXECUTING | `retry`，临时异常且允许安全重试，两个预算均有余量 | EXECUTING |
| EXECUTING | `fail`，不可恢复，或重试时任一预算不足 | FAILED |
| CHECKING | `success`，验收通过 | COMPLETED |
| CHECKING | `continue`，计划有效，还有下一步和执行预算 | EXECUTING |
| CHECKING | `replan`，原计划失效，还有预算执行新计划 | PLANNING |
| CHECKING | `fail`，无法继续，或需要继续、重规划但执行预算已耗尽 | FAILED |

![六状态转换图。执行可以重试，检查后可继续、重规划或成功结束，四个非终态都可失败退出](/media/q-agent-fsm-transitions.svg)

*图 1　Agent 有限状态机的正常执行、重试、重新规划及异常终止路径。*

**Retry 重做当前步，Continue 执行下一步，Replan 改变计划。** 例如创建工单超时，远端可能已经写入。运行时应先核对结果或确认幂等保障，再决定能否发出 `retry`。

## Python 手撕实现

状态机只处理事件和计数。调用方负责执行工具、判断重试是否安全、验证结果，以及进入终态后的持久化和清理。任何非终态都能收到 `fail`，因此单独处理这条公共路径。

```python
from enum import Enum, auto


class State(Enum):
    INIT = auto()
    PLANNING = auto()
    EXECUTING = auto()
    CHECKING = auto()
    COMPLETED = auto()
    FAILED = auto()


class AgentFSM:
    TRANSITIONS = {
        State.INIT: {"ready": State.PLANNING},
        State.PLANNING: {"plan_done": State.EXECUTING},
        State.EXECUTING: {
            "execute_done": State.CHECKING,
            "retry": State.EXECUTING,
        },
        State.CHECKING: {
            "success": State.COMPLETED,
            "continue": State.EXECUTING,
            "replan": State.PLANNING,
        },
    }

    def __init__(self, max_steps=30, max_retries=3):
        if any(type(n) is not int or n < 0 for n in (max_steps, max_retries)):
            raise ValueError("预算必须是非负整数")
        self.state = State.INIT
        self.steps = self.retries = 0
        self.max_steps = max_steps
        self.max_retries = max_retries

    def transition(self, event):
        if self.state in (State.COMPLETED, State.FAILED):
            raise ValueError("终止状态不允许继续转换")

        if event == "fail":
            self.state = State.FAILED
            return self.state

        target = self.TRANSITIONS[self.state].get(event)
        if target is None:
            raise ValueError(f"非法状态转换: {self.state.name} + {event}")

        needs_step = target == State.EXECUTING or event == "replan"
        if needs_step and self.steps >= self.max_steps:
            target = State.FAILED
        elif event == "retry" and self.retries >= self.max_retries:
            target = State.FAILED

        if target == State.EXECUTING:
            self.steps += 1
            if event == "retry":
                self.retries += 1
        elif event == "execute_done":
            self.retries = 0

        self.state = target
        return self.state
```

这里的 30 和 3 都是示例值。每次进入 EXECUTING 计一次尝试，包括首次执行、继续和重试。允许重试 3 次，意味着同一步最多尝试 4 次，前提是总预算足够。当前步完成后清零重试计数，重新规划不重置总预算。

### 模拟一次重新规划

```python
agent = AgentFSM()
events = [
    "ready", "plan_done", "execute_done", "replan",
    "plan_done", "execute_done", "success",
]
for event in events:
    print(agent.transition(event).name)

assert agent.state == State.COMPLETED and agent.steps == 2
```

输出如下。

```text
PLANNING
EXECUTING
CHECKING
PLANNING
EXECUTING
CHECKING
COMPLETED
```

### 最后一次执行恰好成功，会不会被预算误杀？

不会。预算限制的是下一次执行。最后一次尝试仍可进入 CHECKING 并提交成功结果。如果还要继续或重新规划，就直接失败，避免做一次没有预算执行的规划。

```python
for event, expected in [
    ("success", State.COMPLETED),
    ("continue", State.FAILED),
    ("replan", State.FAILED),
]:
    agent = AgentFSM(max_steps=1)
    for step in ("ready", "plan_done", "execute_done"):
        agent.transition(step)
    assert agent.transition(event) == expected
    assert agent.steps == 1
```

## 为什么要使用状态机管理 Agent？

模型可以建议继续、改计划或结束，运行时负责判断迁移是否合法。比如模型在执行阶段直接报告成功，状态机会拒绝 `EXECUTING + success`，防止绕过检查。非法事件抛错并保留现场，业务执行失败则通过 `fail` 进入失败终态。

把迁移规则集中起来，工具实现变化时就不用到处修改判断逻辑。记录每次迁移的前后状态、事件和预算，可以定位任务卡在哪一步。要支持恢复，还要把状态、计数器、计划进度和已执行操作的标识写入检查点，恢复时先核对外部副作用。次数上限能约束图里的循环，单次工具调用一直不返回仍需要超时和取消机制。

### 和项目中的 Operation 状态机有什么区别？

这里的六个状态描述一次 Agent 执行内部如何推进。项目对外用 `queued`、`running`、`completed`、`failed`、`canceled` 管理一轮 Operation 的生命周期。内部多次规划、执行和检查时，外部可以一直显示 `running`。这段示例没有实现平台的排队、取消和终态提交逻辑，详见[Harness 核心运行机制](#/doc/q-agent-harness-runtime-architecture)。
