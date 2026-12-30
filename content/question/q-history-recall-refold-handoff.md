{"id":"q-history-recall-refold-handoff","title":"数据全部存下来，要用时怎么召回？数据越多不会越慢吗？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-23","updatedAt":"2026-12-23T08:39:42.000Z","summary":"历史恢复分 Operation 内（ReFold）与跨 Operation（Handoff）两种场景，统一通过 restore_history 实现：两套独立存储、Step 与 Fold Card 折叠、Full/Index/Original 分层加载与 HistoryRef 回读，均用位置索引控制恢复复杂度与容量。","tags":["Agent Harness","上下文管理","ReFold","Handoff","restore_history","位置索引","历史恢复"],"related":["record-company-a-1","q-context-memory-layering","q-context","q-refold-vs-handoff","q-ctx-handoff","q-pi-session-tree-recovery-compaction","q-refold-fingerprint-check","q-business-event-vs-pi-message","q-summary-recall-risk"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答第 6 题","factStatus":"两套存储、Step/Fold Card、Full/Index/Original 分层与复杂度口径来自用户口述；指纹校验细节见引申题 q-refold-fingerprint-check","updatedAt":"2026-12-23T09:01:19.000Z","followups":["q-refold-fingerprint-check","q-business-event-vs-pi-message"]}

## 考察意图

这是一道历史恢复与性能设计题。面试官想确认：全量保存历史后如何按需召回，以及数据规模增长时恢复是否会变慢。回答应围绕「两套存储 → Operation 内 ReFold → 跨 Operation Handoff → 位置索引与容量限制」展开，重点说明定位方式不随历史总量线性遍历。

## 参考回答

我们将历史恢复分为两种场景：Operation 内的历史恢复和跨 Operation 的历史恢复，分别由 ReFold 和 Handoff 负责，统一通过 `restore_history` 工具实现。

### 一、两套历史数据的存储方式

平台维护两套独立的数据结构：

- **Session 原始消息：** 由 Pi SDK 在内存中维护，即 `session.agent.state.messages`，保存当前 Session 的原始消息对象。
- **业务事件：** 由 Harness 持久化到 PostgreSQL 的 `router_task_events` 表，记录用户输入、模型回复、工具调用、工具结果以及平台级事件。

两者内容存在重叠，但数据结构并不完全一致。Operation 结束后，内存中的 Session 消息释放，数据库中的业务事件继续保留。

### 二、ReFold 如何恢复当前 Session 的历史

ReFold 以工具调用为单位构建 Step。一条包含 `toolCall` 的 Assistant 消息及其对应的一个或多个 ToolResult 共同构成一个 Step；普通用户消息和纯文本回复不会单独构成 Step。

Harness 通过 `FoldingState` 维护 Step 索引，例如：

```js
{ number: 0, start: 1, end: 3 }
```

其中 `number` 是 Step ID，`start` 和 `end` 是原始消息数组的起止下标，左闭右开。

![ReFold 的 Step 构建、Fold Card 折叠与按 Step ID 原文恢复](/media/q-history-recall-refold-folding.svg)

折叠过程示意：正常情况下，原始消息数组保持不变，Harness 动态构建发送给模型的上下文视图。当满足折叠条件时，Harness 使用 Fold Card 替换上下文中对应的历史内容，同时保留摘要和 Step ID。

模型需要查看原文时，可以调用：

```json
{ "items": [{ "step": 0 }] }
```

Harness 根据 Step ID 定位原始消息区间，提取对应的历史内容作为新的 ToolResult 返回给模型，无需进行语义检索，也无需重新执行历史工具。Operation 结束后，Session 和 `FoldingState` 随之释放，ReFold 的恢复能力也随之失效。

### 三、Handoff 如何恢复跨 Operation 的历史

Operation 结束后，业务执行历史和 Handoff 总结持久化到 PostgreSQL。新 Operation 启动时，Harness 根据历史顺序和上下文预算，主动采用三种历史加载方式：

| 模式 | 注入内容 |
| --- | --- |
| Full | 近期最多 3 个 Operation 的完整 Handoff 总结 |
| Index | 较早 Operation 的简短摘要及历史恢复引用，最多 32 个 |
| Original | 缺少有效 Handoff 时，回退到原始业务历史 |

其中 Full 指完整的压缩总结，Index 是对总结的进一步精简。

![Handoff 的 Full、Index、Original 分层加载与 HistoryRef 回读](/media/q-history-recall-handoff-layers.svg)

模型需要进一步查看历史信息时，可以通过 HistoryRef 调用恢复工具：

```json
{ "items": [{ "ref": "h_xxxxx" }] }
```

Harness 将引用解析为 Operation ID 和 Sequence 区间，通过数据库索引查询对应的业务事件。根据引用类型，可以恢复完整的 Handoff 总结、指定范围的业务历史或具体的历史证据。因此，Handoff 实现的是跨 Operation 的历史信息继承和按需回读，不需要重新激活之前的 Session。

### 四、数据越来越多，恢复会不会越来越慢

两种恢复机制都采用位置索引，避免遍历全部历史内容：

| 恢复机制 | 定位方式 | 定位复杂度 |
| --- | --- | --- |
| ReFold | Step ID → Step 数组下标 | O(1) |
| Handoff | Operation ID + Sequence → B-tree 索引 | 典型 O(log N + K) |

其中 $N$ 为数据库索引规模，$K$ 为命中的记录数量。同时，恢复工具限制单次最多恢复 10 个条目，返回内容不超过 64 KiB，并受工具结果大小配置约束，避免恢复大量历史导致上下文再次膨胀。

不过，当前 ReFold 还存在一项额外开销：消息指纹校验。它是为防止 SDK 紧急 Compaction 改写消息数组、导致旧 Step 下标失效而做的完整性校验，会使完整恢复过程额外付出与已观察消息规模相关的校验成本，具体机制与性能开销见引申问题（[q-refold-fingerprint-check](#/doc/q-refold-fingerprint-check)）。

### 核心机制对比

| 对比维度 | ReFold | Handoff |
| --- | --- | --- |
| 管理范围 | Operation 内 | 跨 Operation |
| 压缩载体 | Fold Card | Handoff |
| 原文来源 | Pi Message 数组 | PostgreSQL 业务事件 |
| 定位方式 | Step ID → start/end | HistoryRef → Operation ID + Sequence |
| 上下文管理 | Harness 动态折叠 | Harness 分层注入 |
| 恢复触发 | 模型主动调用 | 模型主动调用 |
| 恢复工具 | `restore_history` | `restore_history` |
| 生命周期 | 当前 Operation | 支持跨 Operation |
| 主要性能开销 | 指纹校验、内容提取 | 数据库查询、内容提取 |

整体设计的核心是将历史存储、上下文管理和历史恢复解耦，通过分层加载控制上下文规模，通过位置索引实现历史证据的按需回读。
