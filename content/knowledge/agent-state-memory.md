{"id":"agent-state-memory","title":"Agent 会话状态与记忆：窗口、检查点和回读","type":"knowledge","category":"Prompt 与上下文工程","date":"2026-12-02","summary":"从会话恢复、上下文预算和长期记忆治理拆分三类存储。","tags":["Memory","检查点","上下文压缩"],"related":["context","ctx-memory","ctx-compaction","agent-runtime-loop","q-interview-134","q-agent-multi-turn-state-management","q-agent-sliding-window-summary-compaction"],"updatedAt":"2026-12-11T09:42:58.100Z"}

> **整理目标**：把前辈提供的三道 Agent
> 记忆相关面试题整理成可口述、可展开、能回答实现细节的面试材料。\
> **题目来源**：前辈提供的 2026 年 10 月字节面试材料及其追问。\
> **参考主线**：《Agentic Design Patterns》第 8 章 Memory
> Management，以及材料中涉及的 OpenClaw、LangChain、LangGraph、DSH
> 案例。\
> **阅读顺序**：先掌握三道题之间的关系，再分别学习口述答案和深入追问。

------------------------------------------------------------------------

## 0. 三道题之间是什么关系

这三道题不是三个互不相关的知识点，而是从三个层次考察 Agent 的记忆系统：

| 面试题 | 主要考察 | 需要回答的问题 |
| --- | --- | --- |
| 题一：Agent 记忆的常见类型与作用 | 概念与分类 | Agent 需要记住什么？不同记忆分别解决什么问题？ |
| 题二：多轮对话状态管理的关键因素 | 运行时状态管理 | 当前会话要保存什么、如何更新、如何恢复？ |
| 题三：滑动窗口与摘要压缩如何实现 | 上下文管理机制 | 上下文装不下时，如何压缩历史又不影响任务连续性？ |

先记住一个重要区分：

-   **短期 / 长期记忆**：按记忆的生命周期和使用范围划分。
-   **语义 / 情景 / 程序记忆**：按长期记忆保存的内容类型划分。
-   **会话历史 / 会话状态 / 长期记忆**：按运行时的数据职责划分。
-   **滑动窗口 / 摘要压缩**：管理当前上下文内容的具体机制。

这些分类的维度不同，不能把它们混成一组平级概念。

### 一张图理解整体关系

![Agent 记忆与上下文管理总览](/media/agent-memory/01_agent_memory_architecture.svg)

图中区分了三个不同职责：

- **Checkpointer / Session 持久化**：保存当前 Thread 的事件历史和运行时状态，服务于会话连续性与恢复。
- **Store / 长期记忆**：保存需要跨会话复用的信息，按需检索后再注入当前上下文。
- **Compaction / 上下文压缩**：只管理模型本轮可见的上下文内容；摘要与近期原文共同组成新的上下文，原始轨迹仍应保留在外部。

## 记忆体系：按使用范围和保存内容拆开设计

当前线程要保存消息、工具结果、已确认约束和执行进度，用来接续当前任务。跨会话长期记忆则保存未来仍能复用的内容。按内容可分为语义记忆（经确认的事实和偏好）、情景记忆（发生过的任务和结果）、程序记忆（可复用的方法和规则）。例如告警研判时，已核实的设备特征是语义记忆，某次调查的过程是情景记忆，故障排查步骤可以沉淀为程序记忆。

长期记忆写入时记录来源、适用范围、版本或有效期。读取时先按用户、租户、项目等作用域过滤，再把少量与任务有关的条目加入当前上下文。LangGraph 的 Checkpointer 保存线程状态，Store 用于跨线程保存和检索信息。完整案例和冲突处理见[记忆类型问答](#/doc/q-interview-134)。

## 状态管理：事件、状态与检查点

Events 记录发生了什么，State 汇总当前仍然有效的目标、约束、进度和证据引用。用户修改需求时，先追加纠正事件，再更新受影响的状态字段。恢复时加载最近可用的检查点，再依据已提交事件补齐状态。遇到执行结果未知的写操作，先向业务系统核对结果，再决定是否重试。Session、Task 与 Operation 的粒度不同，可以分别承载会话、持久任务和一次执行。退场时按保留期限清理或归档，仅把稳定、可追溯的内容沉淀为长期记忆。具体字段与恢复流程见[多轮状态管理问答](#/doc/q-agent-multi-turn-state-management)。

## 上下文压缩：保留近期原文并压缩较早历史

先从模型窗口扣除系统指令、工具定义、当前输入、输出预留与安全余量，再计算近期原文窗口可用的 Token。接近预设水位时，在完整消息或已配对的工具调用与结果处切分，将较早历史压成包含目标、约束、关键决策、进度和证据引用的摘要。下一轮由结构化 State、历史摘要与近期原文重组上下文。原始轨迹继续保留，遇到精确证据需求可按引用回读。

![教学动图：上下文接近水位时在工具调用前切分，调用和结果成对保留。下一轮使用 State、历史摘要和近期原文，需要精确时间时按摘要引用回读日志。](/media/agent-memory/context-compaction-replay.gif)

> **上下文压缩与按需回读**。排查连接超时的教学示例。压缩时在工具调用前切分，把调用和结果一起留在近期窗口。较早历史压成摘要，原始轨迹仍持久化。用户追问超时的精确时间时，按摘要中的「日志 #12」回读所需片段。
>
> 原创动图，压缩与回读机制参照 [LangChain 官方文章的 Summarization 一节](https://www.langchain.com/blog/context-engineering-deep-agents-remember)。

评估时同时比较 Token 开销、关键约束遗漏、工具调用正确性和跨压缩轮次任务完成率。压缩触发、安全切分、失败恢复及 ReFold 与 Handoff 的项目实践见[滑动窗口与摘要压缩问答](#/doc/q-agent-sliding-window-summary-compaction)。

## 三类数据有不同生命周期

当轮上下文要能支持下一步推理，包括目标、约束、近期消息和必要工具结果。任务检查点保存阶段、已执行步骤与证据引用，用于掉线接续。长期记忆保存跨会话可复用偏好或经确认的业务事实，必须能溯源、更新和删除。聊天历史可以是可回放账本，却不应默认全部进每轮上下文或升级成长期事实。

| 策略 | 适用场景 | 要付出的代价 |
| --- | --- | --- |
| 保留最近窗口 | 短任务或近期强相关的对话 | 可能丢失早期限制 |
| 生成结构摘要 | 长程任务，需保留目标、阶段和结论 | 摘要可能改错数值或丢掉否定条件 |
| 按需回读原文 | 表格、日志或要求准确引用 | 增加检索步骤，要有稳定引用 |
| 持久化检查点 | 中断、人工审批、跨进程继续 | 需要版本与并发控制，不能把检查点当业务提交证明 |

## 压缩和记忆写入怎么验收

压缩前把不可丢字段列成清单，把证据引用与摘要分开保留。对比有压缩和无压缩的任务通过率、约束遗漏与 Token 开销；测试恢复后的首个动作是否满足原计划。长期记忆写入考虑证据置信度、租户范围、过期和删除，防止一个会话里的猜测影响后续。新增或改写记忆应可追踪。

实际框架可以分别用会话检查点和跨会话存储表示，例如原稿中 LangGraph 的两类存储思路；选型时应核对所用版本的恢复语义。参见[三层记忆与证据回读](#/doc/ctx-memory)。

想先理解模型输入约束和采样，可以读[输出可靠性](#/doc/prompt-sampling-reliability)。

## 会话树和模型回放路径

教学例：初始会话是 A、B、C、D。回到 B 后追加 E、F，存储保留两条分支。当前位置是 F 时，取 A、B、E、F；切回 D 则取 A、B、C、D。完整树用于追溯，可见上下文取当前路径后还会加系统指令、工具和摘要。

![会话在 B 分支，原有 C、D 保留。当前位置是 F 时，模型回放路径为 A、B、E、F](/media/agent-session-branches.svg)

例如采用只追加的事件账本，新事件 E 记录父节点 B，F 记录父节点 E。组装时从当前位置沿父节点回溯并反转顺序。压缩时选一个不会拆散工具调用与结果的合法边界，把早期目标、约束、状态和证据引用写成摘要，保留近期原文。摘要要注明所属路径；切换分支后沿用另一条分支的摘要，可能把不存在于当前历史中的结论带进来。

## 不同的回退改变不同的状态

会话导航改变模型输入，工作区恢复由版本控制或独立快照完成，外部系统已发生的写操作必须先对账，再由业务规则决定补偿。若 C 已创建工单，切到 E 后模型看不到 C，但工单仍存在。验收要检查分支是否串线、压缩后旧约束能否回读、调用是否正确配对，以及外部写入是否被错误重放。来源为 K257–K259、K273–K278 与 Q186–Q191；图和节点名称为教学例，具体存储格式按部署版本核对。

## 来源与边界

整理自本地技术知识库 K034–K042、K190–K192、K255、K257–K259、K267–K268、K273–K278；原问答 Q021–Q023、Q120、Q223。框架行为以项目锁定版本核对，本文描述概念和验证方法。

## 4. 三道题的综合模拟追问

下面这些问题用于检验是否真正理解了三道题之间的关系，而不是只会背答案。

#### 追问一：短期记忆、Session State 和上下文窗口是一回事吗？

**回答：**

不是。

上下文窗口是模型单次推理能够读取的 Token 空间；短期记忆是 Agent
当前会话所需的信息；Session State 是其中结构化的动态状态载体。

短期记忆可能包含当前上下文中的消息，也可能包含持久化在 Checkpointer 或
SessionService
中、需要时再加载的状态。上下文窗口只是模型读取这些信息的载体之一。

#### 追问二：历史摘要和长期记忆有什么区别？

**回答：**

历史摘要主要服务于当前任务的连续执行，概括较早的会话内容；长期记忆则服务于跨会话的信息复用，通常需要经过筛选、持久化和检索。

例如，当前任务的历史摘要可以记录"已经排查到数据库连接超时"；长期记忆则可能保存"某类设备在特定条件下容易出现连接超时"的稳定经验。

#### 追问三：既然有结构化 State，为什么还需要摘要？

**回答：**

State
适合保存明确的字段和值，例如任务状态、当前预算、执行进度；摘要适合保存结构化字段难以完整表达的历史背景、决策原因、上下文关系和阶段性结论。

两者互补，不能相互完全替代。

#### 追问四：既然有完整历史，为什么还需要 Handoff？

**回答：**

完整历史负责可追溯，Handoff 负责高效交接。

跨 Operation 时，如果把所有历史都重新加载，可能引入大量无关内容和 Token
成本。Handoff
只传递下一次执行必须知道的目标、约束、进度和待办事项；需要细节时再恢复原始记录。

#### 追问五：Agent 能不能自己决定哪些记忆写入长期存储？

**回答：**

可以由模型参与提取候选信息，但不应该让模型不受约束地直接写入权威记忆。

需要根据记忆类型、来源可信度、稳定性、时效性和业务权限进行筛选。对于重要的用户偏好或业务事实，可以要求确认；对于程序规则，还需要经过验证再更新。

------------------------------------------------------------------------

## 5. 面试前速记

### 5.1 三道题各自记住一句话

| 题目 | 一句话 |
| --- | --- |
| Agent 记忆类型 | 短期记忆保当前任务，长期记忆跨任务复用；长期记忆又分语义、情景和程序记忆 |
| 多轮状态管理 | 保存什么、如何更新、如何压缩、如何隔离恢复、何时清理 |
| 滑动窗口与摘要压缩 | 近期保留原文，早期压缩成摘要，关键状态独立保存，原始证据按需恢复 |

### 5.2 最容易混淆的概念

| 容易混淆 | 正确区分 |
| --- | --- |
| 会话历史 vs State | 历史记录过程，State 表示当前状态 |
| 短期记忆 vs 上下文窗口 | 短期记忆是信息职责，上下文窗口是模型输入容量 |
| Checkpointer vs Store | Checkpointer 保存线程状态，Store 管理跨线程长期信息 |
| 摘要 vs 长期记忆 | 摘要服务当前任务连续性，长期记忆服务跨会话复用 |
| 滑动窗口 vs 摘要压缩 | 窗口控制原文范围，摘要压缩表示较早历史 |
| Handoff vs 完整历史 | Handoff 负责交接，完整历史负责追溯和恢复 |
| Skill vs 程序记忆 | 程序记忆是内容类型，Skill 是一种实现载体 |

### 5.3 推荐的答题顺序

面试官问 Agent 记忆时：

1.  先讲短期和长期；
2.  再讲语义、情景和程序；
3.  给出一个具体 Agent 例子；
4.  最后补充存储、检索和更新机制。

面试官问多轮状态管理时：

1.  先说五个关键因素；
2.  展开 Events 与 State；
3.  解释状态更新和恢复；
4.  联系 Checkpointer / Store；
5.  用自己的 Task / Operation / Handoff 设计举例。

面试官问滑动窗口与摘要压缩时：

1.  先解释为什么需要压缩；
2.  讲近期原文窗口和历史摘要；
3.  讲 Token 预算与触发时机；
4.  讲安全切分、摘要内容和原始证据恢复；
5.  联系自己的 ReFold + Handoff 项目；
6.  用实验指标说明效果。

------------------------------------------------------------------------

## 6. 参考资料与内容边界

### 6.1 前辈提供的面试材料

-   7.4.1：请介绍一下 Agent 记忆的常见类型与作用。
-   7.4.2：多轮对话状态管理要考虑哪些关键因素。
-   7.4.3：企业 AI
    助手项目中，基于滑动窗口和摘要压缩的会话记忆是怎么实现的？
-   7.5：滑动窗口与摘要压缩，以及六个工程追问。

### 6.2 主要参考资料

1.  [Agentic Design Patterns --- Chapter 8: Memory
    Management](https://github.com/xindoo/agentic-design-patterns/blob/main/chapters/Chapter%208_%20Memory%20Management.md)
    -   短期记忆和长期记忆；
    -   Google ADK 的 Session、State、Memory；
    -   LangChain 的对话历史与记忆示例；
    -   LangGraph 的 Checkpointer、Store 和长期记忆类型；
    -   语义记忆、情景记忆和程序记忆。
2.  [LangGraph
    Memory](https://langchain-ai.github.io/langgraph/concepts/memory/)
    -   短期与长期记忆的概念和实现。
3.  [Claude Code --- How Claude Code
    works](https://code.claude.com/docs/en/how-claude-code-works)
    -   自动压缩和上下文管理。
4.  [Claude Code ---
    Troubleshooting](https://code.claude.com/docs/en/troubleshooting)
    -   自动压缩失败和恢复。
5.  [LangGraph 官方文档：Memory](https://docs.langchain.com/oss/python/langgraph/add-memory)
    -   当前 Thread 的短期记忆，以及跨 Session 的长期记忆。
6.  [Google ADK 官方文档：Sessions and Memory](https://google.github.io/adk-docs/sessions/memory/)
    -   Session、State 与 MemoryService 的官方概念和 API。
7.  [Anthropic 官方文章：Using Claude Code: session management and 1M context](https://claude.com/resources/articles/using-claude-code-session-management-and-1m-context)
    -   Context window、Compaction、Rewind、Subagents 的使用边界。

### 6.3 配图来源与阅读说明

本专题采用“官方图示优先、自绘 SVG 补充”的方式。四张官方配图保留文章出处和原图地址，网站通过本地资源加载。两张自绘 SVG 随原资料包提供。

| 配图 | 来源 | 用途与边界 |
|---|---|---|
| LangGraph 短期 / 长期记忆图 | [LangChain 官方博客](https://www.langchain.com/blog/launching-long-term-memory-support-in-langgraph) | 说明 Checkpointer 与 Store 的职责区别 |
| Google ADK Session Anatomy | [Google Cloud 官方博客](https://cloud.google.com/blog/topics/developers-practitioners/remember-this-agent-state-and-memory-with-adk) | 说明 Session、身份标识、Event History、State 的关系 |
| Google ADK Memory Bank | [Google Cloud 官方博客](https://cloud.google.com/blog/topics/developers-practitioners/remember-this-agent-state-and-memory-with-adk) | 说明一种长期记忆生成与检索实现，不等同于所有 ADK 部署方式 |
| Claude Code Context Compaction | [Anthropic 官方文章](https://claude.com/resources/articles/using-claude-code-session-management-and-1m-context) | 说明上下文窗口接近上限时的压缩思路；文章中的 1M 是其产品情境，不是通用参数 |
| Agent 记忆与上下文管理总览 | 本文自绘 `images/01_agent_memory_architecture.svg` | 汇总 Session、State、长期记忆和 Compaction 的关系 |
| 滑动窗口与摘要压缩流程 | 本文自绘 `images/02_sliding_window_compaction.svg` | 展示从压缩触发到新上下文重建的步骤 |
| 上下文压缩与按需回读（GIF） | 本文原创教学示例，机制参照 [LangChain 官方文章](https://www.langchain.com/blog/context-engineering-deep-agents-remember) | 展示调用与结果如何成对保留，以及如何按摘要引用回读原始证据 |

**离线阅读说明：** 配图均随网站提供。点击「打开原图」或来源文章链接会访问原站。

### 6.4 内容边界

-   前辈材料中的 DSH、OpenClaw、LangChain 和 LangGraph
    案例，作为具体实现参考，不代表所有 Agent 框架都采用相同架构。
-   DSH 的 16% 窗口比例是材料中的示例值，不是通用标准。
-   你的 ReFold、Handoff、Prefix Cache
    和项目指标属于项目实践，不应与前辈提供的 DSH 实现混为一谈。
-   面试时优先解释机制和设计权衡，框架 API 名称只作为辅助例子。

------------------------------------------------------------------------

**最终记忆：Agent
记忆不是把聊天记录无限保存，而是把当前状态、历史经历、稳定事实和执行方法分开管理；上下文管理则负责把当前真正需要的信息，以合适的成本送进模型。**



## 对应面试问答

- [请介绍一下 Agent 记忆的常见类型与作用](#/doc/q-interview-134)
- [多轮对话状态管理要考虑哪些关键因素？](#/doc/q-agent-multi-turn-state-management)
- [企业 AI 助手项目中，基于滑动窗口和摘要压缩的会话记忆是怎么实现的？](#/doc/q-agent-sliding-window-summary-compaction)
