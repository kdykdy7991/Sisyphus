{"id":"q-react-agent-core-flow","title":"ReAct Agent 的核心执行流程是什么？Thought、Action、Observation 分别做什么？","type":"question","category":"Agent 工程","date":"2026-12-24","summary":"讲解 ReAct 的 Thought / Action / Observation 闭环、模型与 Harness 的职责分工及终止条件，并以设备离线故障诊断为例说明动态决策过程。","tags":["ReAct","Thought","Action","Observation","Agent Loop","Harness"],"related":["q-react-vs-plan-and-execute","q-react-loop-execution","q-harness-understanding","q-agent-system-core-modules","q-agent-loop-stop","q-agent-tool-calling-optimization","q-tool-result-offloading-truncation"],"stage":"实现机制","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿的归纳框架，不是本人面试记录；故障诊断示例为面经中的教学举例，不对应具体项目或真实故障数据。","updatedAt":"2026-12-24T08:10:14.000Z"}

## 考察意图

这是一道 ReAct 基础机制题。面试官想确认候选人能否讲清「推理—行动—观察」的闭环：三个环节各自产出什么、工具由谁执行、观察结果如何回到上下文、循环在什么条件下结束，并进一步说明模型与 Harness 的职责边界。这类问题通常也是执行模式选型的前置铺垫，见 [ReAct 和 Plan-and-Execute 你选哪个？为什么？](#/doc/q-react-vs-plan-and-execute)。

## 参考回答

ReAct（Reasoning and Acting）是一种将推理与行动相结合的 Agent 执行范式，其核心是通过环境反馈不断调整后续决策。

主要包含三个环节：

- **Thought（推理）**：模型根据任务目标、当前上下文和已有信息，判断下一步应该做什么。
- **Action（行动）**：模型通过 Function Calling 选择工具并生成调用参数，由 Harness 执行。
- **Observation（观察）**：Harness 将工具执行结果作为 Tool Message 加入上下文，供模型进行下一轮推理。

整个过程不断循环，直到模型认为已经获得足够的信息并生成最终回答，或者达到 Harness 设置的终止条件。

![ReAct Agent 的核心执行流程：Thought / Action / Observation 循环、模型与 Harness 分工及故障诊断示例](/media/q-react-agent-core-flow.svg)

例如，在故障诊断场景中：

| 环节 | 示例 |
| --- | --- |
| Thought | 设备离线，需要检查网络状态 |
| Action | 调用网络状态查询工具 |
| Observation | 网络连通性正常 |
| Thought | 继续排查设备供电状态 |
| Action | 调用供电状态查询工具 |
| Observation | UPS 输出电压为 0V |
| Final Answer | 给出故障判断和处置建议 |

在整个执行过程中，模型负责推理和行动决策，Harness 负责工具执行、上下文维护、异常处理和循环控制。

ReAct 的核心价值在于动态决策能力，Agent 可以根据每一步获取的新信息调整调查方向，无须提前确定完整的执行路径。

## 深入理解

### 三环节的产出与上下文落点

| 环节 | 决策/执行主体 | 作用 | 在上下文中的落点 |
| --- | --- | --- | --- |
| Thought | 模型 | 基于目标、上下文与已有证据决定下一步 | assistant 消息中的推理内容（现代框架可不显式输出） |
| Action | 模型生成，Harness 执行 | 通过 Function Calling 选定工具并生成结构化参数 | assistant 消息中的 tool_calls |
| Observation | Harness 产出，回灌给模型 | 将工具结果或结构化错误作为反馈 | role=tool 的 Tool Message，按调用 ID 回填 |

这里的「Thought / Action / Observation」是 ReAct 论文中的抽象角色，不等于必须输出三段固定文本标签。Function Calling 是模型表达行动的结构化协议，Agent Loop 是把这一循环落实为运行时代码的机制，三者处于不同抽象层次，不能画等号；消息构造、调用 ID 与执行伪代码见 [一次 ReAct 任务在 Agent Runtime 中究竟如何执行？](#/doc/q-react-loop-execution)。

### 循环由程序驱动，而非模型一次跑完

模型每次请求只负责根据当前上下文产生一次响应：要么生成最终文本，要么返回工具调用。Harness 负责解析完整参数、校验权限与预算、执行工具、把结果按对应调用 ID 加入上下文，再决定是否发起下一次模型请求。因此循环控制、异常处理和状态维护都在程序侧，模型本身并不运行这个 Loop，职责边界详见 [你怎么理解 Harness？](#/doc/q-harness-understanding) 与 [一个完整的 Agent 系统通常包含哪些核心模块？相比传统应用多了什么？](#/doc/q-agent-system-core-modules)。

### 终止条件要区分「信息足够」与「被动停下」

`Final Answer` 对应模型判断证据已足够；但生产系统还需要 Harness 侧的硬约束：最大步数、时间与成本预算、取消信号、异常次数等。达到这些限制时循环同样会结束，但得到的是部分结果或失败状态，不能当作任务成功，详见 [Agent 连续调用同一工具时，如何区分正常迭代与无进展循环，并安全终止？](#/doc/q-agent-loop-stop)。

### 动态决策的价值与代价

诊断示例里，第一轮的「网络连通性正常」直接排除了网络方向，使第二轮转向供电排查——这正是反馈驱动相对固定流程的优势：后续步骤不必在动手前全部列清。代价是执行轨迹变长、上下文随每轮工具结果累积，长任务中需要配合工具结果裁剪与卸载、调用失败定位等机制，见 [工具返回数据量过大的处理？](#/doc/q-tool-result-offloading-truncation) 与 [在 Agent 项目中，你对模型的工具调用做过哪些优化？如何定位工具调用失败的原因？](#/doc/q-agent-tool-calling-optimization)。

## 证据边界

以上为他人面经问答的归纳框架，不是本人面试记录。原回答中的设备离线、网络状态查询、UPS 输出电压 0V 等属于面经中的教学示例，不对应具体项目或真实故障数据，也未给出该示例的量化效果。回答本人项目时应依据自己实际使用的框架、工具协议与终止策略说明；更细的运行时实现口径见 [一次 ReAct 任务在 Agent Runtime 中究竟如何执行？](#/doc/q-react-loop-execution)。
