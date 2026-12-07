{"id":"paper-agent-ticketing","title":"工单系统为什么适合 Agent？——Harrison Chase 文章解析","type":"knowledge","category":"Agent 工程","date":"2026-12-07","updatedAt":"2026-12-07T02:58:40.554Z","summary":"解读 Harrison Chase 的四种工单协作模式，并说明任务状态、执行记录、异步审批与最终验收如何分工。","tags":["文章解读","工单系统","Agent 协作","异步审批","任务状态"],"related":["agent-runtime-loop","agent-state-memory","agent-protocol-interoperability","spec-driven-agent-work","agent-eval-lifecycle","tool-retry-safety","archive-satellite-agent","q-agent-task-recovery","q-tool-write-timeout","q-multi-agent-architecture-patterns"],"source":"Harrison Chase《The unreasonable effectiveness of ticketing systems for agents》，2026-12-05；英文正文与原图来自完整原文版学习资料。","factStatus":"英文引文、附录原文和四张原图来自所附材料，GTM 任务面板来自原文的图片链接。译文、参考架构、三张自绘图及项目映射为整理者提供。"}

## 导读

> **原文**：[The unreasonable effectiveness of ticketing systems for agents](https://x.com/hwchase17/status/2129260263098679585) · Harrison Chase（LangChain 联合创始人）· 2026 年 12 月 5 日 · 工程观点文章，非学术论文。
>
> **阅读方式**：正文采用英文原文段落、对应中文翻译、独立工程分析的结构。英文与原图来自用户提供的文章材料，粗体由整理者添加；附录 A 保留完整英文正文及原图位置。原作者的案例与本文的工程推导分别标注。

## 1. 核心观点：Agent 工程首先是协作问题

**英文原文**

> Ticketing systems may sound boring and legacy - but they are actually a fantastic way for human-to-agent and agent-to-agent communication. They solve some of the hardest [agent engineering](https://blog.langchain.com/agent-engineering-a-new-discipline/) problems today - **evals/specs, long-horizon state, async human-in-the-loop.**
>
> **Communication is the hardest part of both human companies and working with agents.** Ticketing systems were derived to assist with human communication inside of companies, so it stands to reason that they are a good source of inspiration for agent communication.

**中文翻译**

> 工单系统听起来或许乏味、过时，但实际上，它是人与 Agent、Agent 与 Agent 之间进行沟通的一种极佳方式。它能够解决当今 Agent 工程中最棘手的一些问题：**评估与任务规格、长程任务状态管理，以及异步人工介入。**
>
> **无论是由人组成的企业，还是与 Agent 协作，沟通都是最困难的环节。** 工单系统最初就是为了帮助企业内部人员沟通而产生的，因此，从中寻找 Agent 沟通机制的设计灵感是很自然的。

**工程分析：** 这篇文章真正有价值的地方，是把注意力从模型的单次推理转向整个任务的生命周期。模型可以给出很好的分析，却未必能够回答系统层面的三个问题：谁应该处理下一步工作？当前有哪些事项仍然未完成？应该根据什么判断任务已经交付？

在聊天界面中，这些信息常常隐含在消息历史里。短任务可以依赖这种方式：用户描述需求，Agent 调用工具，最后给出结果。但是，当执行跨越数小时、多个会话、多个执行者，或者必须等待人工处理时，仅依赖聊天记录会出现明显局限。

例如，Agent 已经定位了一项故障，却需要人确认是否重启设备。聊天中写着等待确认，并不意味着调度器知道任务已阻塞，也不意味着另一个值班员可以领取这项审批，更不能保证几小时后收到的批准仍然针对同一个操作。

工单提供了一种外部化、可寻址的协作对象：目标、状态、责任人、依赖、验收条件与证据可以围绕同一个 ID 管理。Agent 仍负责理解、推理和执行，但不必同时承担全部任务管理职责。

这里的 Ticket 指广义的工作项（Work Item），不局限于客服或 IT 运维故障工单，也不要求采用 Jira、Linear 等特定产品。**将任务状态从会话中抽离出来、由外部系统管理，是本文进一步提出的工程解释；不是原作者给出的固定架构规范。**

## 2. 四种协作模式：谁创建工单，谁完成工单？

原作者以创建者和执行者两个维度组织文章。这一分类比单纯讨论是否使用 Multi-Agent 更有解释力：真正重要的是工作如何被分配、交付与接收。

![原文四象限：人与 Agent 的工单协作](/media/agent-ticketing/original-matrix.webp)

*图 1：Harrison Chase 原文四象限图（用户提供）。纵轴为工单创建者，横轴为执行者。 [原图](https://x.com/hwchase17/article/2129260263098679585/media/2129259700030205952)。*

### 2.1 Human → Human：传统工单系统是参照物

**英文原文**

> Standard ticketing systems today - think [Linear](https://linear.app/), [Jira](https://www.atlassian.com/software/jira), IT help desks, customer support.
>
> These emerged in popularity because they are a great way to organize, communicate, and track work. **They provide a clear sense of what needs to be done, and what as been done:**

**中文翻译**

> 今天常见的传统工单系统，例如 Linear、Jira、IT 服务台和客户支持系统，都属于这一类。
>
> 这些系统之所以广泛流行，是因为它们能够有效地组织工作、传达任务并追踪进度。**它们让人们清楚知道哪些工作需要完成，哪些工作已经完成。**

![Linear 工单列表](/media/agent-ticketing/original-linear.webp)

*图 2：原文中的 Linear 界面截图（用户提供）。[原图](https://pbs.twimg.com/media/HYyjUHTaAAAcOjw.jpg)。*

**工程分析**

工程上的启示是：不要因为执行者变成了 LLM，就重新发明已有的任务管理能力。任务编号、负责人、状态机、权限、评论、依赖关系、审计记录等机制仍然适用。

但 Agent 与人有一个重要区别：人能够通过组织常识理解许多隐含要求，而 Agent 往往需要更明确的任务契约、可读取证据和机器可执行的验收条件。复用传统系统，不等于原样复制人的工作流程。

### 2.2 Human → Agent：把工作描述成可验收的任务

**英文原文**

> The key lies in creating a ticketing system. “If you want to automate something, create a ticket for it, and then close it when its done”.
>
> What type of agents does this work best for? This system of human creating tickets, agents doing tickets works best when you have **many similar, independent tasks that are easy for humans to enumerate and verify.**

**中文翻译**

> 关键在于建立工单系统：“如果想将某项工作自动化，就为它创建一张工单，并在工作完成后关闭它。”
>
> 这种方式最适合什么样的 Agent？当存在**大量相似、彼此独立，而且便于人类列举和验证的任务**时，由人创建工单、由 Agent 完成工单的模式最为合适。

![Decagon Watchtower 产品截图](/media/agent-ticketing/original-decagon.webp)

*图 3：原文以 Decagon 作为 Agent 客服的案例。截图中的监测数据属于产品界面展示，不是本文验证的 Agent 性能指标。[原图](https://pbs.twimg.com/media/HYyjsUkakAAsqvw.jpg)。*

**英文原文**

> This works for some of the same reason human ticketing systems work - it makes it easy to determine what work has been done. **This makes it easy to measure outcomes and relate it ROI.** It also provides a metric to hill climb your agent against.
>
> This helps enterprises solve one of the hardest agent engineering problems - [evals](https://blog.langchain.com/how-we-build-evals-for-deep-agents/)/specs.

**中文翻译**

> 这种方式之所以有效，部分原因与传统工单系统相同：它让人们更容易判断哪些工作已经完成。**这样就更容易衡量业务结果，并将其与投资回报率（ROI）联系起来。** 同时，它还为 Agent 的持续迭代优化提供了衡量指标。
>
> 这有助于企业解决 Agent 工程中最困难的问题之一：评估与任务规格。

**工程分析：** 对 Agent 而言，最难的往往不是完成某个工具调用，而是知道整个业务任务何时才算结束。可以将工单定义为一个可验收的任务契约，例如客服退款调查：

| 字段 | 示例（本文构造） |
|---|---|
| Goal | 判断重复扣款投诉是否成立，并给出处理建议 |
| Inputs | 订单 ID、交易流水、退款政策版本 |
| Constraints | 只允许查询；实际退款需人工授权 |
| Acceptance | 引用对应交易记录；说明是否重复扣款；输出符合政策的建议 |
| Deliverable | 结构化调查报告及证据引用 |

这使得评测可以与真实工作绑定，而不只是评价回答是否听起来合理。对于能够规则验证的结果，系统可以执行确定性校验；对于复杂判断，可以通过领域专家 Rubric 或人工复核。只有验收通过才能计入真正的业务完成。

例如，Agent 输出一份格式正确的报告，不能证明它查询了正确订单；建议退款也不能证明退款已经完成。因此应区分报告生成、证据完整、业务动作成功和最终验收，不宜直接把工单关闭率当作正确率。

这一模式与 SDD 的共同点是先定义目标和完成条件，再实施；不同的是，工单可以是持续到来的业务工作，而不仅仅是软件研发规格。规格可以独立保存在文档中，工单通过版本引用使用它，不必复制整份文档。

### 2.3 Agent → Human：将人工介入变成异步任务

**英文原文**

> We have a [GTM agent](https://blog.langchain.com/how-we-built-langchains-gtm-agent/) internally. It helps sellers do outbound, respond to inbound, stay on top of accounts, and more.
>
> It is a proactive, persistent agents - but not truly autonomous. **We still want a human in the loop component for sensitive or important actions like sending emails or sending LinkedIn messages.**
>
> Since the agent is always on, running in the background - it needs a way to communicate the help or approvals it needs from humans. We use a ticketing system for this! Each rep has a dashboard where they can see all the tasks the agent is blocked on them for.

**中文翻译**

> 我们内部有一个 GTM（市场拓展）Agent。它帮助销售人员主动拓展客户、响应主动联系的潜在客户、持续跟进客户账户，以及处理其他工作。
>
> 这是一个主动、持续运行的 Agent，但并非真正完全自主。**对于发送邮件、发送 LinkedIn 消息等敏感或重要操作，我们仍希望保留人工介入环节。**
>
> 由于 Agent 始终在后台运行，它需要一种方式来告诉人类自己需要哪些帮助或批准。为此，我们使用了工单系统！每名销售代表都有一个任务面板，可以查看所有因为等待自己处理而阻塞的 Agent 任务。

![LangChain GTM Agent 任务面板，列出待审批和待回复的邮件](/media/agent-ticketing/original-gtm-task-board.png)

*LangChain GTM Agent 的邮件待办列表。销售人员可检查并发送待审批邮件，或到 Gmail 回复。 [原图](https://pbs.twimg.com/media/HYyjNjGbwAAynew.png)*

**工程分析：** 这个案例揭示了同步交互的局限：如果用户不在线，Agent 不应该一直占据一个正在运行的 Worker，等待对话窗口里的回复。它应当可以暂停受影响的执行，将待人工处理的事项持久化，释放执行资源，并在收到有效决策后恢复。

假设 Agent 正在准备一封对外邮件。合理的流程是：

1. Agent 生成草稿、目标收件人及发送原因，提交审批请求。
2. Runtime 保存继续执行所需的状态，并将任务标记为等待人工；审批工单包含明确操作、草稿版本和影响范围。
3. 人在稍后的时间查看审批事项，选择批准、修改、拒绝或要求重新调查。
4. 服务端核验审批者权限、任务状态和操作版本，再触发恢复。
5. 执行器发送已获批准的版本，记录外部系统返回的回执；完成业务验收后更新状态。

![异步人工审批与恢复](/media/agent-ticketing/async-approval.svg)

*图 4：本文设计示例。批准、恢复和真实发送是不同事件，图中以成功路径为主，拒绝或失效时不执行发送。*

关键点是审批应该绑定明确的 Action，而不是一句模糊的同意。可以记录 `action_id`、`payload_hash`、`policy_version`、审批人、过期时间等信息。草稿或收件人变化后，旧批准不应自动适用于新操作。

在实现层面，LangGraph 的中断与持久化机制提供了一个可参考的执行原语：工作流在需要外部输入的位置挂起，保存状态，之后通过相同执行标识恢复。[4] 工单系统管理的是业务上的待处理事项，Checkpointer 管理的是运行时恢复信息，两者可以互补而不是互相替代。

### 2.4 Agent → Agent：将长程目标拆成独立可追踪的工作

**英文原文**

> Factory recently launched a new feature - [workstreams](https://docs.factory.com/workstreams/overview). In workstreams, agents drive long running, autonomous goals, often by spawning [subagents](https://blog.langchain.com/running-subagents-in-the-background/). **They need a way to organize and keep track of all the work they and their subagents are doing - just doing it in context would not work well.**

**中文翻译**

> Factory 最近推出了一项新功能 Workstreams。在 Workstreams 中，Agent 自主推进需要长时间执行的目标，往往还会启动子 Agent。**它们需要一种机制来组织和追踪自己及子 Agent 正在进行的所有工作；如果仅依赖上下文来管理这些工作，效果并不会理想。**

![Factory Workstreams 界面](/media/agent-ticketing/original-factory.webp)

*图 5：原文中的 Factory Workstreams 截图（用户提供）。[原图](https://pbs.twimg.com/media/HYyjHB-bMAAT2oP.jpg)。*

**英文原文**

> To solve this, Factory gave the agents their own ticketing system. As agents progress, **they create tickets for themselves - or for their subagents.** These are mainly just for the agentic system (not for humans) - to track different pieces of work, to break things down.
>
> What type of agents does this work best for? This system of agents creating tickets, agents doing tickets works best when you have an autonomous, long-horizon agent (that often can spawn its own subagents).

**中文翻译**

> 为了解决这个问题，Factory 为 Agent 提供了自己的工单系统。随着任务推进，**Agent 会为自己或自己的子 Agent 创建工单。** 这些工单主要服务于 Agent 系统本身，而不是人类，用于追踪不同工作项并拆解复杂工作。
>
> 这种方式最适合什么样的 Agent？当你拥有一个能够自主推进长程任务的 Agent（通常也能启动自己的子 Agent）时，由 Agent 创建和完成工单的方式最为合适。

**工程分析：** 这一模式特别值得用于大型编码、技术调查和自动化测试。假设一个主 Agent 接到修复 API 超时的目标，它可以创建日志调查、复现、修复、回归验证等独立任务。不同执行者按依赖条件领取任务，产出写回外部存储，主 Agent 根据真实进度汇聚结果，而不是仅依赖各个子 Agent 的口头汇报。

![长程目标的任务依赖与验收](/media/agent-ticketing/task-dependencies.svg)

*图 6：本文构造的代码修复工作流。任务可并行，但修复必须等待证据就绪；验收失败可以返回修复，不意味着所有工作流都是静态 DAG。*

与简单的 SubAgent 调用相比，持久化工单适合执行跨度长、执行者可能变化、需要跨进程恢复的工作。不过，如果任务只是临时查询资料，父 Agent 同步调用子 Agent 并接收结果就足够，未必需要完整工单和调度系统。

真正需要额外控制的是动态创建任务的权限与成本。父任务应规定子任务预算、最大深度、并发数和停止条件；新任务需要带去重键及明确输出。否则，Agent 可能为解决一个问题不断生成新工单，导致任务树膨胀却没有可交付成果。

### 2.5 四类模式不是固定的自动化等级

**英文原文**

> Ticketing systems are unreasonably effective as form of communication for agents, and can be used in several different ways. These ways are also not set in stone - they are fluid. For example, our GTM agent teams wants to move towards a world where **after the human does the first few tasks for the agent, the agent learns from there and can start completing it’s own tickets, moving it into the agent-to-agent world.**

**中文翻译**

> 工单系统作为 Agent 的沟通方式，出乎意料地有效，而且可以采用多种协作模式。这些模式并非一成不变，而是可以相互演进。例如，我们的 GTM Agent 团队希望逐步实现这样的目标：**在人类先替 Agent 完成最初几项任务之后，Agent 能够从中学习，并开始自行完成工单，从而逐渐过渡到 Agent 与 Agent 协作的模式。**

这个方向值得借鉴，但不要把它误读为 Agent 会自动更新自身模型。工程上可以记录人工修改内容、决策原因、通过或拒绝的操作、最终业务结果，再由团队分析高频纠正模式，更新规则、Skills、任务模板或评测集。只有确实需要改变模型能力时才评估微调。对于高风险操作，即使 Agent 在离线评测中表现良好，也不意味着应该取消人工审批。

## 3. 工单、会话和运行时状态应当分层

这是从原文延伸出来最重要的架构设计之一：不要让一个 Session 同时承担任务事实源、模型上下文、工具记录和执行恢复的职责。

![任务事实、执行记录与会话上下文分层](/media/agent-ticketing/state-layers.svg)

*图 7：本文参考架构，不是 Harrison Chase 或 Factory 的内部实现图。*

| 层次 | 典型数据 | 主要用途 |
|---|---|---|
| 业务任务层 | Ticket ID、目标、依赖、负责人、验收、状态 | 管理交付责任与工作进度 |
| 执行层 | Run ID、attempt、checkpoint、工具调用与副作用记录 | 执行控制、失败恢复、可观测性 |
| 上下文层 | 当前消息、相关规则、选定证据、摘要 | 本次 LLM 推理需要的信息 |
| 产物层 | 报告、日志、代码 diff、测试结果 | 交付和独立复核 |

四层可以保存在同一个数据库或不同存储中，关键不在物理拆分，而在职责和权威来源的区分。

**Ticket 不是 Session。** 一个任务可能因超时、切换模型或人工暂停而产生多个 Run，也可能经多个会话继续推进。Session 可以作为任务执行载体，却不应成为业务进度的唯一来源。反过来，一个会话也可能产生多个独立工单。

**Ticket 不是 Checkpoint。** 工单告诉系统任务应完成什么、当前是否阻塞；Checkpoint 告诉 Runtime 从哪里继续。只有状态为 In Progress 的记录，不足以推断之前执行过哪些外部操作。

**Ticket 也不是完整的 Memory 系统。** 它保存任务级的事实与协作状态，而长期用户偏好、领域知识、历史经验和可检索证据仍可能由其他记忆和知识系统管理。不要把所有工具输出和聊天全文写进工单。工单存摘要、引用和必要结构化事实，原始产物单独保存，需要时回读。

上下文构造器可以根据 `ticket_id` 加载任务规格、依赖产物、最新验收意见，再结合当前执行状态生成模型输入。这样，历史消息压缩或新会话初始化不必丢失任务目标。它也减少了模型重新从长对话中推测进度的需求，但并不意味着 Token 消耗一定下降：检索与额外协作记录本身也有成本。

## 4. 从文章思想到可落地的最小架构

以下是本文提出的参考方案，目的是解释工单如何成为 Agent 的工程基础设施，而非复刻任何原文产品。

### 4.1 最小数据模型

```text
Ticket
  id, goal, spec_ref, acceptance, constraints
  status, assignee, parent_id, dependency_ids
  priority, revision, artifact_refs, outcome

Run
  id, ticket_id, attempt, worker_id
  status, checkpoint_ref, lease_until, fencing_token
  trace_ref, error, started_at, finished_at

Approval
  id, ticket_id, action_id, payload_hash, policy_version
  requested_by, authorized_reviewer, decision
  expires_at, decided_at
```

`Ticket` 记录工作是否交付；`Run` 记录某一次执行是否正常结束；`Approval` 记录特定操作是否被授权。实际系统应另有事件日志、访问控制及产物存储。字段只为说明机制，不是推荐所有项目照搬的数据库 Schema。

这里有一个重要设计：**Run 成功不等于 Ticket 完成。** Run 可能只是生成中间报告或触发审批，也可能已经完成执行但尚未通过验收。业务状态要由明确的转换规则决定。

### 4.2 任务状态机与调度

可采用如下参考状态：

```text
Pending → Ready → Running → Verifying → Done
                    │            │
                    │            └─ 验收失败 → Ready / Failed
                    ├─ 等待人工 → WaitingHuman → Ready / Cancelled
                    ├─ 依赖未就绪 → Blocked → Ready
                    └─ 执行失败 → Ready（可重试）/ Failed
```

可撤销任务还需要显式取消路径。终态更新、取消与迟到的执行结果之间要有竞争保护。

调度器只领取依赖满足、权限和资源均允许的 Ready 任务。多个 Worker 可能同时看到同一项任务，不能靠 Agent 自觉避免重复执行。可以通过数据库事务与行锁、条件更新或具备租约语义的队列实现原子领取。租约过期后允许重新调度；对于晚到的旧 Worker 回写，应检查执行代次或 fencing token，拒绝过期结果。

对需要等待人工的任务，持久化执行位置和等待事项后即可释放 Worker。审批服务写入决策，通过可靠事件触发重新调度；重复事件要去重。若使用数据库状态与消息队列组合，可采用 transactional outbox 等模式减少状态已经改变却未发出事件的风险。

### 4.3 恢复与副作用：最容易被忽略的边界

例如 Agent 调用外部邮件服务，服务已经发送成功，但网络超时使 Runtime 没有收到响应。直接重试可能发出第二封邮件。工单仍然显示 Running 并不能解决这种不确定性。

可行做法是为一次业务动作分配稳定的幂等键，在执行日志记录请求与返回结果；如果外部系统支持幂等键，就在重试中复用；如果不支持，则尽量查询真实状态、对账或进入人工处理。对于不可确认、不可逆的动作，不应盲目重放。

持久化工作流也不必然从某条语言级指令继续：一些框架会从节点或任务边界重放部分逻辑。因此，恢复点的选择、外部副作用的隔离和幂等设计是必须单独考虑的机制。[4]

### 4.4 权限与独立验收

工单是协作数据，不是天然可信的命令。来自用户、其他 Agent 或外部系统的内容可能包含越权指令。Agent 创建工单不等于有权批准自身操作，也不等于能向执行者授予更高权限。

工程上应将任务描述与工具权限分离：任务创建、派工、审批、执行和验收分别检查身份与角色；工具调用经 Harness 的授权层；敏感产物通过受控引用读取。对于高风险任务，验收者不应仅接受执行 Agent 自己给出的完成结论。

建议在业务评估时同时关注首次验收通过率、重开率、人工介入率、完成时长、每个有效交付的成本，并将不同任务难度分层统计。关闭数量可以衡量工作量，却不能直接代表价值或正确性。验收分母、人工处理边界、重复任务口径也应先定义。

## 5. 与已有 Agent 工程知识的关系

工单的价值在于为各类机制提供统一的协作对象，而不是替代这些机制。

| 相关专题 | 与工单系统的关系 | 不应混淆 |
|---|---|---|
| [规范驱动开发（SDD）](#/doc/spec-driven-agent-work) | 工单引用需求、设计、任务规范和验收条件 | 工单不必包含完整规格文档 |
| [执行框架与运行时（Harness / Runtime）](#/doc/agent-runtime-loop) | 领取任务、加载上下文、执行、鉴权、回写状态 | 工单系统不直接提供模型执行环境 |
| [上下文与记忆（Context / Memory）](#/doc/agent-state-memory) | 读取目标、当前进度和证据引用 | 不等于完整聊天历史或长期语义记忆 |
| [多 Agent 与跨 Agent 协议（A2A）](#/doc/agent-protocol-interoperability) | 按任务进行委派、交接、结果汇聚 | 工单不是 Agent 通信协议；A2A 也不等于工单系统 |
| [执行循环与图编排（Loop / Graph）](#/doc/agent-architecture-selection) | 单工单可通过 Loop 实现；任务依赖可组织成 Graph | 工单是工作对象，Graph 是控制与依赖关系 |
| [评测（Evaluation）](#/doc/agent-eval-lifecycle)与人工介入（HITL，Human-in-the-Loop） | 验收与人工阻塞可以围绕任务 ID 追踪 | 人工批准不一定等于最终交付通过 |

从工程分层看，确定性的调度、状态更新和权限校验应该由程序承担；需要理解自然语言、制定行动策略、分析复杂证据的部分才交给模型。对同一个任务，既可以用一个 Agent 循环完成，也可以由多个 Agent 协同执行。

## 6. 适用条件与技术权衡

文章是观点与案例总结，没有提供对照实验或统一的工单架构性能数据。因此不能从文章直接推断工单一定降低 Token、延迟或人员成本。

| 适合采用 | 不一定值得采用 |
|---|---|
| 大量可枚举、可验证的企业任务 | 一次性简短问答 |
| 需要等待人工审批的主动式 Agent | 同一轮内就能解决的澄清 |
| 跨会话、跨 Worker 的长期执行 | 临时无状态工具调用 |
| 需要审计、责任追踪、失败重试的高价值任务 | 不涉及持续状态的探索性对话 |

工单也会产生协调成本。任务拆得过细，每次派工、加载上下文、写回和验收都要付出额外开销；拆得过粗，又不利于恢复、并行与验收。可优先选择能够独立交付、影响边界清楚、具有明确完成条件的工作粒度。

另一个问题是开放式任务的验收。例如研究新技术的价值，往往不能预先定义唯一正确答案。这类任务仍然可以记录目标和证据要求，但不能为了自动关闭工单而把评估简化成几个机械字段。需要人的判断时，就保留人类验收。

## 7. 对现有 Agent 项目的启发

这一节结合已有项目描述讨论设计方向，不代表已重新检查源代码，也不将参考架构写成项目现有能力。

### 7.1 Agent Harness 平台：任务与执行的区分

[项目档案](#/doc/archive-satellite-agent)中使用 Task 与 Operation 表达持久任务和一次输入执行，并涉及 Worker 派工、执行状态与上下文管理。其思路和文章存在相通之处：业务对象不应完全等同于某一次模型请求或某一轮对话。

但 Task、Operation 与本文示例 Ticket、Run 不是必然一一对应。前者是现有业务 API 和运行时的语义；后者用于说明协作和恢复职责。进一步设计时，应先核查现有任务是否已有明确验收条件、独立的执行记录、阻塞原因与恢复入口，再决定是否新增对象，而不是直接引入一套重复系统。

可以考虑的改进方向：将人工待办、验收产物和依赖关系作为可持久化的引用，建立任务与实际工具执行证据之间的关联；通过已有 Handoff 和历史回读机制提供上下文，再由运行时按现行授权规则执行。是否需要独立 Approval 表、依赖调度器或新的 Graph Runtime，应根据真实需求和代码能力判断。

### 7.2 卫星物联网告警研判 / 工单 Agent：用业务工单组织交付

现有工单研判项目涉及真实工单的影子评测、专家复核与辅助初判。相比对模型回答做泛化打分，这种场景天然适合围绕单条业务工单建立调查目标、证据、报告和验收记录。

例如，可以让 Agent 自主收集告警、运行日志和相关知识，形成附证据的研判报告；由人确认高风险处置或工单派发。这是既有辅助研判与人工负责边界下的一种设计映射，不表示已实现文章中的异步审批队列或自主创建子工单机制。

如果进一步扩展为长期主动运维 Agent，应先分析哪些任务能安全自动执行、哪些需要人类批准、失败后如何对账与恢复。先做好一个工单类型的闭环，再考虑拆分多个专业 Agent。不要为了符合文章的四象限而增加没有收益的多 Agent 编排。

### 7.3 可以直接借鉴的实施顺序

先选一个现有高频、可验收的任务，明确任务规格与证据；利用现有数据库与执行器记录任务和 Run；再增加必要的人工阻塞与恢复机制；最后根据独立任务数量和执行复杂度引入委派、依赖调度和跨会话恢复。每一步都以现有问题是否得到解决来判断，而不是以新增组件数量判断架构是否先进。

## 8. 面试启发与结论

这篇文章适合关联以下问题（作为复习入口，不重复创建正式题库）：

- [如何设计支持跨会话恢复、人工介入和长期执行的 Agent 系统？](#/doc/q-agent-task-recovery)
- [为什么业务任务状态不应完全保存在模型上下文中？Ticket、Session、Run 与 Checkpoint 有什么区别？](#/doc/q-agent-multi-turn-state-management)
- 如何实现异步 Human-in-the-Loop，并处理审批失效、重复回调及外部副作用？可参考[工具调用超时后的安全重试](#/doc/q-tool-write-timeout)。
- [多 Agent 如何进行任务委派、依赖调度与独立验收？什么时候单 Agent 更合适？](#/doc/q-multi-agent-architecture-patterns)

我认为本文最值得保留的思想是：**不要把 Agent 工程问题全部当成模型问题。** 传统软件工程已经有成熟的状态管理、调度、任务分配与审计手段。用这些确定性机制约束非确定性的 Agent 执行，往往比单纯增加 Prompt、上下文长度或 Agent 数量更容易建立可靠的协作系统。

---

## 附录 A｜完整英文原文

以下为用户提供的英文正文，保留原文措辞和段落顺序（包括原文拼写），仅规范 Markdown 排版、恢复对照表和图片引用。随包提供的四张原图和从原始链接补入的任务面板在站内展示。封面与对照图保留原始链接。正文选段中的加粗为整理者添加；本附录不额外加粗。

- 作者：Harrison Chase（@hwchase17）
- [X 原帖](https://x.com/hwchase17/status/2129260263098679585)
- [文章封面原图](https://pbs.twimg.com/media/HYymWrCbYAA5hBt?format=jpg&name=medium)

### The unreasonable effectiveness of ticketing systems for agents

Ticketing systems may sound boring and legacy - but they are actually a fantastic way for human-to-agent and agent-to-agent communication. They solve some of the hardest [agent engineering](https://blog.langchain.com/agent-engineering-a-new-discipline/) problems today - evals/specs, long-horizon state, async human-in-the-loop.

Communication is the hardest part of both human companies and working with agents. Ticketing systems were derived to assist with human communication inside of companies, so it stands to reason that they are a good source of inspiration for agent communication.

When thinking of using a ticketing system, you can break it down into who is creating the tickets and who is doing the tickets.

![Original collaboration matrix](/media/agent-ticketing/original-matrix.webp)

#### Humans create tickets, humans do tickets

Standard ticketing systems today - think [Linear](https://linear.app/), [Jira](https://www.atlassian.com/software/jira), IT help desks, customer support.

![Linear](/media/agent-ticketing/original-linear.webp)

Screenshot of Linear, a popular human ticketing system

These emerged in popularity because they are a great way to organize, communicate, and track work. They provide a clear sense of what needs to be done, and what as been done:

- You can use this to organize long-running projects.
- You can use this to communicate to other what exact pieces of work need to be done.
- You can look at the results of done tickets to determine what work has been (and by whom).

#### Humans create tickets, agents do tickets

A lot my thoughts in this section are informed from a conversation with [Ali Ghodsi](https://x.com/alighodsi) from [Databricks](https://www.databricks.com/) about how to get enterprises to adopt AI.

Enterprises are powered by many internal process. These processes are often bespoke to that enterprise, and also ripe for agentic disruption. Still, it not obvious how to best drive impact with agents there.

The key lies in creating a ticketing system. “If you want to automate something, create a ticket for it, and then close it when its done”.

*What type of agents does this work best for? This system of human creating tickets, agents doing tickets works best when you have many similar, independent tasks that are easy for humans to enumerate and verify.*

Customer support is the obvious example of where this working well right now. That is in part because these ticketing systems already existing for customer support, so its easy to just plug agents in there. But you don’t need to have had an existing ticketing system to make this work for agents - you can just create one!

![Decagon](/media/agent-ticketing/original-decagon.webp)

Decagon is one of the leading agentic customer support companies

This works for some of the same reason human ticketing systems work - it makes it easy to determine what work has been done. This makes it easy to measure outcomes and relate it ROI. It also provides a metric to hill climb your agent against.

This helps enterprises solve one of the hardest agent engineering problems - [evals](https://blog.langchain.com/how-we-build-evals-for-deep-agents/)/specs.

#### Agents create tickets, humans do tickets

A lot of my thoughts in this section are informed by talking to our internal GTM engineering team.

We have a [GTM agent](https://blog.langchain.com/how-we-built-langchains-gtm-agent/) internally. It helps sellers do outbound, respond to inbound, stay on top of accounts, and more.

It is a proactive, persistent agents - but not truly autonomous. We still want a human in the loop component for sensitive or important actions like sending emails or sending LinkedIn messages.

Since the agent is always on, running in the background - it needs a way to communicate the help or approvals it needs from humans. We use a ticketing system for this! Each rep has a dashboard where they can see all the tasks the agent is blocked on them for.

![Original image: LangChain GTM Agent task board](/media/agent-ticketing/original-gtm-task-board.png)

[Original image](https://pbs.twimg.com/media/HYyjNjGbwAAynew.png)

Screenshot of our GTM Agent task board

*What type of agents does this work best for? This system of agents creating tickets, humans doing tickets works best when you have a proactive, always-on agent that is doing a bunch of work but needs human help or approval for certain actions.*

This works for some of the same reason human ticketing systems work - they help communicate the exact pieces of work that need to be done.

This solves one of the hardest agent engineering problems - [async human-in-the-loop](https://blog.langchain.com/introducing-ambient-agents/).

#### Agents create tickets, agents do tickets

A lot of my thoughts in this section are inspired by a fireside chat I did with [Eno Reyes](https://x.com/EnoReyes) of [Factory](https://factory.ai/).

Factory recently launched a new feature - [workstreams](https://docs.factory.com/workstreams/overview). In workstreams, agents drive long running, autonomous goals, often by spawning [subagents](https://blog.langchain.com/running-subagents-in-the-background/). They need a way to organize and keep track of all the work they and their subagents are doing - just doing it in context would not work well.

![Factory Workstreams](/media/agent-ticketing/original-factory.webp)

Screenshot of Factory's workstream feature

To solve this, Factory gave the agents their own ticketing system. As agents progress, they create tickets for themselves - or for their subagents. These are mainly just for the agentic system (not for humans) - to track different pieces of work, to break things down.

*What type of agents does this work best for? This system of agents creating tickets, agents doing tickets works best when you have an autonomous, long-horizon agent (that often can spawn its own subagents).*

This works for some of the same reason human ticketing systems work - they help the agent and its subagents remain focused and organized on large bodies of work.

This solves two of the hardest agent engineering problems - long-horizon state and agent-to-agent communication.

#### Comparison

| | **Human → Agent** | **Agent → Human** | **Agent → Agent** |
|---|---|---|---|
| Communicates | Task scope and "done" | Blockers and approvals | Work breakdown |
| Best for | Similar, verifiable tasks | Proactive agents needing approval | Long-horizon, autonomous goals |
| Solves | Evals/specs | Async HITL | Long-horizon state |
| Example | Customer Support | LangChain GTM Agent | Factory Workstreams |

[Original comparison image](https://pbs.twimg.com/media/HYymdrqaoAAEwR-.jpg)

#### Conclusion

Ticketing systems are unreasonably effective as form of communication for agents, and can be used in several different ways. These ways are also not set in stone - they are fluid. For example, our GTM agent teams wants to move towards a world where after the human does the first few tasks for the agent, the agent learns from there and can start completing it’s own tickets, moving it into the agent-to-agent world.

The hardest part of agent engineering is just communication, and ticketing systems are a great way to solve it!

---

## 附录 B｜来源与延伸阅读

[1] [Harrison Chase 原文](https://x.com/hwchase17/status/2129260263098679585)：正文依据所附英文文章及原图，任务面板来自文章的原始图片链接。

[2] [LangChain：How We Built LangChain’s GTM Agent](https://blog.langchain.com/how-we-built-langchains-gtm-agent/)：原文链接，GTM 案例延伸阅读。

[3] [Factory Workstreams](https://docs.factory.com/workstreams/overview)：原文链接，长程 Agent 工作的延伸阅读。

[4] [LangGraph 官方文档：Thinking in LangGraph](https://docs.langchain.com/oss/javascript/langgraph/thinking-in-langgraph)：中断、持久化、恢复及副作用相关的扩展阅读，不是原作者内部实现的证明。

[5] [LangChain：Introducing Ambient Agents](https://blog.langchain.com/introducing-ambient-agents/)：原文链接，异步人工介入的延伸阅读。

第 1–2 节英文引文及对应译文来自 [1]，工程分析、数据模型、状态机、图 4、图 6 和图 7 均为整理者的延伸设计。第 7 节基于既有项目描述作关联分析，不是新增功能的验收记录。原文配图均保留出处，用于个人学习归档，若向外公开发布，应另行确认原文和图片的使用权限。
