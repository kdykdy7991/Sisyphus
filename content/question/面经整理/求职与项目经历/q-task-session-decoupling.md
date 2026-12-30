{"id":"q-task-session-decoupling","title":"为什么需要将任务与会话解耦？具体是如何设计的？","type":"question","category":"求职与项目经历","date":"2026-12-22","updatedAt":"2026-12-22T03:17:35.000Z","summary":"从上下文连续性与并发的矛盾、业务与会话生命周期不一致、业务接入与底层机制耦合说明解耦动机，并按 Task/Operation/Session 三层解释设计与当前实现。","tags":["求职与项目经历","Agent Harness","Task","Session","解耦"],"related":["record-company-b-1","record-company-a-1","q-agent-project-architecture","q-ctx-handoff","q-agent-harness-runtime-architecture","q-personal-agent-session-routing","archive-satellite-agent"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 B 一面参考回答 A03","factStatus":"分层设计、当前实现与后续规划均为用户本人项目事实","updatedAt":"2026-12-23T07:36:53.000Z"}

## 考察意图

考察候选人是否理解服务化 Agent 平台中任务与会话的职责边界：能否讲清不解耦时的并发与上下文问题，以及自己如何用分层设计解决业务生命周期、执行管理和会话上下文三者的关系。

## 参考回答

传统 Agent 通常以 Session 作为交互和执行的基本单位，这种设计在单任务场景下比较简单，但在通用 Agent Harness 平台中存在几个局限：

- **上下文连续性与并发执行的矛盾。** 将多个任务放在同一个 Session 中，容易导致执行阻塞和上下文相互干扰；为每次请求创建独立 Session，又会影响关联业务任务之间的上下文连续性和历史信息复用。
- **业务生命周期与会话生命周期不一致。** 一个业务任务可能包含多次交互、失败重试和会话切换，需要独立管理业务状态、执行进度和历史记录。
- **业务接入与底层运行机制耦合。** 业务系统主要关注任务提交、执行进度和最终结果，Session 的创建、复用、切换及上下文管理应该由平台统一负责。

基于这些考虑，我们将平台划分为三个层次：

- **Task：** 管理业务任务的生命周期，保持业务状态的连续性。
- **Operation：** 管理每次业务输入所产生的执行过程，作为独立的调度和执行管理单位。
- **Session：** 管理 Agent 的会话历史和执行上下文。

通过这种设计，业务侧可以围绕 Task 持续开展交互，平台负责 Operation 的异步调度和 Session 的上下文管理，实现同一任务内的有序执行、不同任务间的并行执行，以及跨 Session 的任务延续。

目前，每次业务请求创建一个 Operation，根据接口传入的 Task ID 建立业务归属关系，并创建独立的 Session 进行执行。

后续随着 Router 能力的完善，每次业务请求仍然创建独立的 Operation，但平台可以根据任务关联、已有上下文和执行状态，动态选择或创建合适的 Session，实现更加灵活的上下文复用和任务调度。

这种分层设计使业务任务、执行管理和会话管理能够独立演进，在保持业务接口稳定的同时，持续完善平台的并发调度、上下文管理和智能路由能力。
