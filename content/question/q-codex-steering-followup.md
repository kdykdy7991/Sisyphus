{"id":"q-codex-steering-followup","title":"Codex 的 Steering 和 Follow-up 是什么？底层是如何实现的？","type":"question","category":"Agent 工程","date":"2026-12-29","summary":"结合 Codex 的输入队列与抢占条件，区分本轮追加、排队到下一轮和终止当前轮，并讨论工具收尾与子 Agent 的取消范围。","tags":["Codex","Steering","Follow-up","Interrupt","软终止","多 Agent","人机交互"],"related":["codex-steering","q-agent-cooperative-cancellation","q-agent-loop-core-design","q-ai-coding-agent-reliability"],"stage":"实现机制","status":"verified","updatedAt":"2026-12-30T02:24:05.376Z","source":"用户提供的 Codex Steering 与中断生命周期问答稿（2026-12-29），已对照 OpenAI Codex 开源仓库 main 分支源码核对（链接见正文）。补充对照 0.180.0 的运行日志与本地回环实验。","factStatus":"关键机制已对照 openai/codex main 分支源码核实；具体实现随 Codex 版本、功能配置及工具执行能力变化。普通 Steering 会自动广播停止所有子 Agent 未获源码证实；外部副作用不自动回滚。"}

## 参考回答

Steering 和 Follow-up 都是 Agent 执行期间接收用户新指令的交互机制，区别在于**消息的处理时机**：

- **Steering**：在当前 Turn 内补充指令、纠正错误或调整执行方向。
- **Follow-up（Queue）**：将新指令排队，等待当前 Turn 完成后开启新的 Turn。

Codex 的 Steering 主要通过**内存消息队列、异步通知和主动抢占**三个机制实现：

1. **消息入队**：用户发送补充指令，Runtime 将消息写入内存队列。
2. **异步通知**：模型推理期间，Runtime 同时监听用户输入事件。新消息入队后，唤醒监听任务。
3. **主动抢占**：启用即时抢占时，监听器发出当前步骤的抢占信号，运行时根据流能力和结算状态决定能否提前结束生成。
4. **恢复执行**：Agent Loop 处理已有执行记录，取出待处理消息，更新上下文，重新发起模型请求，继续当前 Turn。

已完成的项可以留在历史里，未完成的调用可能被丢弃。具体过程见 [Codex Steering 机制深度解析](#/doc/codex-steering)。

![Steering 在当前 Turn 内入队，满足条件时抢占并恢复执行。Follow-up 排队到当前 Turn 结束后开启新 Turn](/media/q-codex-steering-followup.svg)

> **本轮追加与下一轮排队**。上半部分展示满足抢占条件时的路径。根据 [Codex 输入监听实现](https://github.com/openai/codex/blob/cc8ab2ea5654c15673ca3095fee461c88429a0c3/codex-rs/core/src/session/input_queue.rs#L464-L483) 绘制。

讨论中断和清理时，还要区分 **Interrupt（中断当前 Turn）**：Steering 可以抢占当前执行环节、更新上下文后继续当前 Turn；Interrupt 是终止当前 Turn、保留已有执行记录并等待后续任务。两者的资源清理范围不同，面试时不能混在一起讲。

## 常见追问

### 1. 消息队列是如何实现的？需要消息中间件吗？

不需要。Steering 属于 Runtime **进程内部的通信**，使用内存队列、互斥锁和异步通知机制即可实现。

Codex 使用 Rust Tokio 的 `watch` channel 实现异步通知。Python 中也可以使用 `asyncio.Queue`，同时实现消息暂存和异步唤醒。

### 2. 为什么有消息队列还需要异步通知？

因为 Agent Loop 可能正在等待模型响应，无法及时主动检查队列。

通过异步通知，可以在模型推理期间并发监听用户输入。新消息到达后唤醒监听任务，运行时可以在响应结束前检查抢占条件，无需轮询。

### 3. 既然能够立即通知，为什么还需要消息队列？

因为**消息的接收和消费存在时间差**。

收到新消息后，Runtime 还需要中断当前响应、处理执行记录、重新构建上下文。在此期间，用户可能继续发送多条消息。

消息队列负责完整保存这些消息，避免消息丢失或覆盖。

### 4. Steering 真的会中断正在进行的模型推理吗？

Codex 支持通过 `InstantInterrupt` 机制主动中断当前模型响应流。

0.180.0 的一次真实会话中，客户端收到 `response.interrupt.accepted` 和 `response.output_item.interrupted`。在支持这条路径的 WebSocket 连接上，客户端可以请求中断并等旧响应结算，再把新消息放入下一次请求。关闭即时抢占时，也可以先完成旧响应，再消费队列。

不过，**客户端中断响应流，并不代表服务端 GPU 一定立即停止推理**。

### 5. 如果正在执行工具，工具也会被中断吗？中断时工具调用如何收尾？

取决于工具的执行机制，但 Runtime 必须保证收尾后**工具调用与工具结果的对应关系完整**，不能给模型留下悬空的工具调用记录。

如果明确取消当前 Turn，Codex 在 `session/turn.rs` 中维护正在执行的工具和已完成的工具结果，并通过 `drain_in_flight()` 对尚未收尾的工具进行处理；在 `tools/parallel.rs` 中，工具调用被取消时会被标记为 `Aborted`、发送工具终止事件，并生成对应的终止结果。这里说的是已形成完整调用的取消路径。参数生成中就被丢弃的项没有对应的执行结果。

面试时可以按四类情况回答：

| 工具所处状态 | 处理方式 |
| --- | --- |
| 已完成 | 保留执行结果，记录进历史上下文 |
| 支持取消 | 传递取消信号，等待工具完成清理，记录终止结果 |
| 支持后台执行 | 提前结束等待，保留后台任务继续运行 |
| 已产生外部副作用 | 文件修改、数据库写入等**不会自动回滚** |

不同工具的具体取消行为需要分别确认。更多关于外部写入补偿与迟到结果隔离的细节，见[协作式取消](#/doc/q-agent-cooperative-cancellation)。

### 6. Steering 和取消任务（Interrupt）有什么区别？

两者的取消范围不同：

| 对比项 | Steering | Interrupt（取消当前 Turn） |
| --- | --- | --- |
| 作用范围 | 当前 Step / 当前执行环节 | 整个 Turn |
| 当前执行 | 可以抢占 | 请求终止 |
| 后续执行 | 更新上下文后继续当前 Turn | 结束当前 Turn，等待后续任务 |
| 任务生命周期 | 保持不变 | 当前 Turn 终止，但会话记录保留 |

注意，Interrupt 终止的是**当前这一轮 Turn**，并不等于销毁整个会话或回滚工作区；终止后仍保留执行记录，后续可以接着发起新任务。

### 7. 主动抢占有什么代价？

可能浪费已经产生的部分推理计算，并增加重新发起模型请求的开销。

这是**推理效率与实时交互体验之间的权衡**。

### 8. 多 Agent 场景下，如何通知子 Agent 停止？父 Agent 收到 Steering 会让所有子 Agent 停下吗？

Codex 有专门的 Agent 控制模块维护父子 Agent 关系，并通过 Runtime 控制接口管理子 Agent 生命周期。公开源码中暴露了三个控制接口：

| 接口 | 作用 |
| --- | --- |
| `interrupt_agent` | 中断子 Agent 当前 Turn，保留 Agent，后续可继续接收消息和任务 |
| `stop_agent` | 停止当前 Turn、释放并发执行名额；收到新消息后可以恢复（若已有排队消息可立即 reclaim 名额） |
| `close_agent` | 关闭目标 Agent 及其下属 Agent（含整个子树） |

从 `tools/handlers/multi_agents_spec.rs` 的工具描述还能确认一个工程细节：**已完成的 Agent 在 `close_agent` 之前仍保持 open 并占用并发名额**，所以不再需要的子 Agent 要及时关闭。

在委托执行模块 `codex_delegate.rs` 中，可以确认一条具体的取消传播链路：**监听取消信号，向子 Agent 发送 `Interrupt` 和 `Shutdown` 控制指令，再等待终止事件**。

面试回答口径：

> 多 Agent 场景下，需要维护父子 Agent 的关系和运行状态。父 Agent 通过 Runtime 的控制接口向指定子 Agent 发送停止指令，子 Agent 收到后触发自身的取消机制，完成工具清理和状态更新。如果需要关闭整个 Agent 树，则递归关闭下属 Agent，并等待相应的终止状态。

这里有一个关键边界：**父 Agent 收到 Steering 并不意味着所有子 Agent 都必须停止**。是否停止子 Agent，取决于任务调整范围和生命周期管理策略。目前没有足够的源码证据证明 Codex 的普通 Steering 会自动向所有子 Agent 广播取消信号。

### 9. 中断后，上下文和状态如何保留？能恢复到模型被中断时的内部推理状态吗？

中断时需要分别保留三类信息：

| 类型 | 保留内容 |
| --- | --- |
| 上下文 | 用户消息、已完成的模型响应、工具调用及结果（含被中断工具的终止结果） |
| 运行状态 | Turn 状态、中断原因、执行进度、资源状态 |
| 执行成果 | 已修改的文件、已生成的产物等工作区状态 |

以下是显式取消整个 Turn 时 `tasks/mod.rs` 的收尾流程。普通 Steering 可以在原 Turn 内继续，不需要发布 TurnAborted。

1. **保存尚未处理的特定 Agent 通信消息**，避免排队中的消息在中断时丢失。
2. **在配置允许时向历史上下文写入中断标记**，让后续模型知道上一轮是被打断的。
3. **将会话执行记录刷新到持久化存储**，进程退出后记录仍在。
4. **发布 `TurnAborted` 终止事件**，通知外部观察者和客户端当前 Turn 已中止。

后续用户继续执行任务时，Codex 基于已有的会话历史和工作区状态重新发起模型请求。需要注意：**恢复执行是基于历史上下文重新推理，无法保证恢复到模型被中断时的内部推理状态**（例如未写完的思考或当时的 KV Cache 状态）。

### 10. 软终止和硬终止如何实现？`handle.abort()` 能停掉外部进程吗？

我会采用**两阶段终止机制**：先做软终止，通过取消信号通知模型请求、工具执行器和相关子任务停止工作，并给予一定的宽限时间完成资源清理和状态保存；如果超过宽限时间仍未退出，就进入硬终止，强制结束对应的执行任务，防止异常任务长期占用资源；最后由 Runtime 统一完成状态更新、历史持久化和资源清理。

Codex 在 `tasks/mod.rs` 中正是这样做的，核心代码如下（省略了无关部分）：

```rust
task.cancellation_token.cancel();
let joined = match tokio::time::timeout(
    grace, &mut handle
).await {
    Ok(joined) => joined,
    Err(_) => {
        handle.abort();
        handle.await
    }
};
```

逻辑分两步：先通过 `CancellationToken` 发起取消，并用 `tokio::time::timeout` 在 `grace` 宽限期内等待任务句柄自行结束；超时进入 `Err` 分支后，调用 `handle.abort()` 强制终止 Tokio 异步任务，再 `await` 句柄完成回收。

但**强制终止本地异步任务不等于杀死所有外部进程**：已经派生出去的外部子进程和远程 MCP 请求，仍然需要各自的取消与清理机制。

![软终止与硬终止两阶段流程，以及 interrupt_agent、stop_agent、close_agent 三种子 Agent 控制接口](/media/q-codex-steering-followup-teardown.svg)

> **中断收尾与子 Agent 控制**。上半部分为两阶段终止，下半部分为独立的子 Agent 控制接口。根据 [Codex 任务管理源码](https://github.com/openai/codex/blob/main/codex-rs/core/src/tasks/mod.rs)绘制。

## 核心记忆与源码核实

**Steering 主线记忆：消息队列负责保存消息，异步通知负责及时响应，取消信号负责抢占执行，Agent Loop 负责更新上下文并恢复执行。**

**中断收尾记忆：工具结果配对完整，取消先软后硬，历史与成果保留，子 Agent 按范围分级控制；副作用不自动回滚，本地 abort 不等于外部进程退出。**

源码核实情况（对照 `openai/codex` 仓库 main 分支核对）：

| 技术机制 | 核实结果 |
| --- | --- |
| 模型响应主动抢占 | 已确认（还取决于流能力及结算时机） |
| 工具取消及终止结果记录（`Aborted`、`drain_in_flight()`） | 已确认 |
| 子 Agent 独立停止接口（`interrupt_agent` / `stop_agent` / `close_agent`） | 已确认 |
| 递归关闭子 Agent 树（`close_agent` 关闭未关闭的后代） | 已确认 |
| Steering 自动停止所有子 Agent | **未确认**，不应默认会发生 |
| 中断标记及历史持久化、`TurnAborted` 事件 | 已确认 |
| 软终止超时后强制终止（`grace` 超时 → `handle.abort()`） | 已确认 |
| 外部工具副作用自动回滚 | **不应假设支持** |

主要源码位置（GitHub 上的 `openai/codex` 仓库）：

- [session/turn.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/session/turn.rs)：Turn 执行与 `drain_in_flight()` 在途工具收尾。
- [tools/parallel.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/parallel.rs)：并行工具取消时标记 `Aborted` 并生成终止结果。
- [tasks/mod.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/tasks/mod.rs)：中断收尾（中断标记、持久化、`TurnAborted`）与 `grace` 超时硬终止。
- [codex_delegate.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/codex_delegate.rs)：向子 Agent 传播 `Interrupt` 与 `Shutdown` 并等待终止事件。
- [tools/handlers/multi_agents_spec.rs](https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/handlers/multi_agents_spec.rs)：`interrupt_agent`、`stop_agent`、`close_agent` 的工具定义与语义描述。
