{"id":"q-business-event-vs-pi-message","title":"为什么业务事件的数据结构不直接沿用 Pi Message？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-23","updatedAt":"2026-12-23T08:39:42.000Z","summary":"平台同时维护 Pi SDK 内存中的 Session 原始消息与持久化到 PostgreSQL 的业务事件；两者内容重叠但结构独立设计，主要为了降低 SDK 耦合、支持细粒度执行追踪、统一平台事件体系。","tags":["Agent Harness","业务事件","Pi Message","SDK 解耦","执行追踪","事件模型"],"related":["q-history-recall-refold-handoff","q-refold-fingerprint-check","q-ctx-handoff","record-company-a-1"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答第 8 题（引申）","factStatus":"三个优点来自用户口述；具体表结构以 router_task_events 与数据库索引口径为准","parent":"q-history-recall-refold-handoff"}

## 参考回答

平台维护两套独立的数据结构：Session 原始消息由 Pi SDK 在内存中维护，即 `session.agent.state.messages`；业务事件由 Harness 持久化到 PostgreSQL 的 `router_task_events` 表，记录用户输入、模型回复、工具调用、工具结果以及平台级事件。

两者内容存在重叠，但数据结构并不完全一致。独立设计业务事件结构主要有三个优点：

- **降低 SDK 耦合。** 业务事件是平台自己的持久化模型，不直接绑定 Pi Message 的结构。SDK 的消息格式或版本变化时，不必同步改造已落库的历史数据，平台侧的查询、回读和审计逻辑也能保持稳定。
- **支持细粒度执行追踪。** 业务事件可以围绕 Operation ID 和 Sequence 记录每一次用户输入、模型回复、工具调用、工具结果以及平台级事件，便于按范围定位执行轨迹，支撑 HistoryRef 回读与问题排查。
- **统一平台事件体系。** 把模型交互、工具执行和平台级事件纳入同一套事件模型，跨 Operation 的历史继承与恢复可以由平台统一管理，不需要依赖某个 Session 的内存状态。

Operation 结束后，内存中的 Session 消息释放，数据库中的业务事件继续保留。这也使得跨 Operation 的历史恢复（Handoff）能够以业务事件为权威来源，而不必重新激活之前的 Session。
