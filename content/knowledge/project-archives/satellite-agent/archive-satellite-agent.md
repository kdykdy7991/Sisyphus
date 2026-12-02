{"id":"archive-satellite-agent","title":"卫星物联网告警研判 Agent：从任务接入到证据报告","type":"knowledge","category":"项目档案","archiveProject":"satellite-agent","date":"2026-12-02","summary":"沿真实告警贯通 Router 事务、租约与令牌、Pi 执行循环、MCP 取证、Bash 隔离与验收口径。","tags":["Router","PostgreSQL","MCP","沙箱","告警研判","幂等"],"related":["archive-satellite-context","archive-local-vllm","archive-rag-system","agent-service-operations","tool-retry-safety"],"source":"skdy-agent-acceptance @ 9ad39c8；隔离与联调证据见正文","factStatus":"实现与验收边界见正文"}

## 先说清楚这个系统替谁做了什么

告警和工单能描述症状，不能直接说明影响范围和根因。一条“PAM 外部监控不可达”的告警，可能对应宿主进程退出、依赖组件故障、网络分区，也可能只是采集侧的问题。值班人员平时要在监控、链路、主机、UPS、CMDB 和历史工单之间来回切换，才能判断“现在该看什么、还缺什么证据”。

系统接收业务方交来的告警或工单描述，借助运维 MCP 查询遥测、工单、依赖和处置记录，生成一份带出处的研判报告。它交付的是**可复核的判断**，不是处置动作：既不自动重启，也不代替值班人员下派工单。用户确认全面负责该项目；工单里记载的现场处置归原记录所有，不能算成模型结论。

这里要和[接收机决策模型](#/doc/archive-receiver-decision)区分开。接收机项目把动作限定在输入给定的候选集合里，做的是“选哪一个”的判别；本项目是开放式工具调用，模型自己决定查什么、查几次，直到能写出报告。前者的可控性强、可离线批量评测；后者的覆盖面广，但轨迹不可预先枚举，质量要靠逐条复核。

## 全景：一次告警经过哪些组件

![调用方提交任务后，Router 在 PostgreSQL 中受理并冻结快照，Dispatcher 领取 Operation，Worker 运行 Pi 并通过 MCP 或本地 Bash 取证](/media/archive-satellite-architecture.svg)

| 组件 | 职责 | 明确不负责 |
| --- | --- | --- |
| 调用方 | 提交告警/工单描述，轮询 Task 与事件，必要时追加输入 | 不保持长连接等待模型结果 |
| Router HTTP | 六条路由的鉴权、幂等、契约校验 | 不在请求线程里执行模型 |
| 受理事务 | 冻结能力快照、密封凭据、追加输入事件、登记幂等 | 不解析业务语义 |
| Dispatcher | 按 Task 领取 Operation，写租约、截止时间与令牌 | 不重试业务工具 |
| Worker（Pi 循环） | 组织上下文、发起模型调用、执行工具、产出终稿 | 不直接写业务表 |
| MCP Server | 遥测、工单、CMDB、知识库等只读查询 | 不代表业务方处置 |
| Bash 沙箱 | 在只读运行根与 Task 工作区里跑脚本 | 不提供网络与宿主文件 |
| PostgreSQL | Task、Operation、事件、凭据、调用审计 | 不是消息队列，不做跨库事务 |

一次请求的完整时序：

1. 调用方 `POST /api/aaas/v1/tasks`，带 `Authorization`、`Idempotency-Key` 和正文。
2. 受理事务校验 Key 与能力范围，计算请求摘要，查幂等记录；命中且正文一致就返回旧 ID。
3. 解析当前 Key 的有效能力，生成不可变快照（模型、工具 Schema、Skill、上下文协议版本），写入 hash。
4. 追加 `task.created`、`user.message` 事件，写 `router_operations` 的 `queued` 行，密封凭据。
5. 事务提交后立即返回 201，带 `task_id`、`operation_id`、序号和 `duplicate` 标记。
6. Dispatcher 每 250 ms 轮询一次（Debussy `router-runtime.ts`），在一个事务里选中 Task、取队头 Operation、写占用与租约。
7. Worker 读取已提交历史与冻结配置，打开 Pi 会话，会话 ID 就是 `operation_id`。
8. 模型发起工具调用，MCP 客户端注入该 Server 的凭据，结果经过大小与敏感值检查后回填。
9. 每轮进度、工具调用、工具结果、用量写回数据库；写入前都要重新校验令牌。
10. 终态写入结果或错误码，释放占用，删除该 Operation 的凭据。
11. 若协议启用 Handoff，同一事务里再写一份交接事件，供下一轮投影。
12. 调用方用下表的查询入口取结果，公开事件可用 `?after=游标` 续读。

| 操作 | Router 公共路由 |
| --- | --- |
| 创建 | `POST /api/aaas/v1/tasks` |
| 追加 | `POST /api/aaas/v1/tasks/{task_id}/inputs` |
| 查 Task | `GET /api/aaas/v1/tasks/{task_id}` |
| 查 Operation | `GET /api/aaas/v1/operations/{operation_id}` |
| 查事件 | `GET /api/aaas/v1/tasks/{task_id}/events` |
| 取消 | `POST /api/aaas/v1/tasks/{task_id}/cancel` |

另有列表、详情两条 MCP 发现入口 `GET /api/aaas/v1/mcp-servers` 和 `GET /api/aaas/v1/mcp-servers/{server_id}`。

为什么要把一次调用拆成两层？因为模型跑一轮可能要几十秒到两分钟，中间有多次模型调用和几十次工具调用。同步 HTTP 一旦断连，调用方拿不到结果，服务端也不知道该不该继续；重试又会重复执行工具。拆成 Task 与 Operation 之后，受理是一次短事务，执行是异步的，查询靠稳定递增的事件游标。

## Task 与 Operation：把业务生命周期从模型调用里拿出来

历史记录先后用过 Integration、AaaS Run 和 Router 三代接口。前两代把“一次请求”当作执行单位，追问只能靠新请求重新带上下文。Router 收敛成两个概念：Task 是持续任务，拥有全部输入、事件与上下文检查点；Operation 是其中一次输入及其执行。

这个收敛不是命名偏好，而是把三个容易混淆的东西分开：

- **业务身份**：Task 由调用方持有，可以连续追问；一次性的任务跑完首个 Operation 就进入 `idle`，不需要单独的任务类型。
- **执行身份**：Operation 承载一次冻结配置、一次状态机、一次用量；运行时里的 `sessionId` 只是它的别名，不构成第二套 ID。
- **历史身份**：事件按 Task 单调递增编号，是唯一事实来源；模型看到的上下文是从历史生成的投影，不是一份不断覆盖的消息数组。

### 受理阶段到底冻结了什么

快照包含模型与参数、参与本次执行的 MCP Server 及其 Revision、每个工具的 `inputSchema` 与 hash、Skill 的源码 hash、上下文协议版本，以及凭据要求。冻结的意义有三层：

1. **可解释**：事后能回答“当时模型有哪些工具”，而不是拿今天的配置解释历史 Operation。
2. **可校验**：领取时用 `verifyRouterCapabilitySnapshot` 重算 hash，并核对 Key 归属；冻结的 Revision 被删除或认证方式变了，直接判 `INVALID_CAPABILITY_SNAPSHOT`。
3. **可限制**：凭据要求随快照一起冻结；请求里多传一个未授权 Server 的凭据会被拒绝，不会“顺手”生效。

管理侧改配置只影响后续受理。已受理的 Operation 保留原快照与原 hash，这一点在上下文协议从 V1 迁到 V2 时同样成立，详见[上下文专篇](#/doc/archive-satellite-context)。

### Pi 怎样从首包走到终稿

B 机 `Debussy @ 0ba4d5c` 的 Pi Agent 循环先转换上下文及模型消息，再把系统提示、消息和工具定义送给 Provider。工具定义包含名称、描述及参数 Schema，MCP 工具注册来自本次授权快照。一个助手消息可以发出多个工具调用。若配置串行或其中有工具要求串行，批次按序执行，否则进入并行分支。完成后逐个用原 `toolCallId` 回填 `toolResult`，常规工具执行错误以 `isError` 回喂。若模型因输出达长度上限被截断，相关工具调用只回填错误，不执行不完整参数。

```text
为本次 Operation 装载冻结配置与可用工具
流式请求模型，接收一条 assistant 消息
    模型报错或中止 → 结束并记录错误
    有可执行工具调用 → 验参、授权、执行、按调用 ID 回填，再进入下一轮
    无后续工具或排队引导／追加消息 → 结束 Pi 循环，由 Router 确认终态
```

限额由不同层负责：模型输出限额控制生成，Router 在首包按工作上下文预算检查，另有 Operation 截止时间与中止信号。B 机 Router 构建 RuntimeSpec 时填入 `maxTurns=100`，但已核查的 Pi 循环没有直接用该字段累计调用，不能宣称线上硬限制为 100 次模型调用。Router 代码中的 30 秒租约与 120 秒执行预算是源码常量，实际截止时间还与凭据窗口取较早者。

### 幂等键为什么要和正文绑定

幂等记录的作用域分两种：创建任务用 `(key_id, task.create)`，追加输入用 `(key_id, operation.input, task_id)`。受理时对归一化后的正文做摘要，同一作用域下同键同摘要返回原 `task_id` 与 `operation_id`，`duplicate: true`；同键不同摘要返回 409 `IDEMPOTENCY_CONFLICT`。

只存键不存摘要是不够的：调用方复用了键却改了告警内容，服务端若直接返回旧 ID，调用方会以为新内容已被受理。另一处容易忽略的细节是，受理前会用本次请求带来的凭据值扫描正文和幂等键，命中就拒绝——防止密钥被写进可检索的历史里。

### 凭据的三层边界

凭据按 Operation 密封、按维度取用、按到期删除。B 机已提交源码的 `WorkCredentialBox` 使用 32 字节主密钥、随机 12 字节 nonce 和 AES-256-GCM，作用域作为附加认证数据，主密钥不进 RuntimeSpec 或模型历史。Router 业务 API Key 更换与密文主密钥轮换是不同机制，现有证据未证实主密钥在线轮换或旧密文自动重封。

- 密文的作用域是 `tenant:operation:dimension`，维度要么是某个 Server 的连接凭据，要么是某个工具的参数凭据。另一个 Operation 即使拿到密文行也打不开。
- 取用时先查 `expires_at`，缺省视为已过期（fail-closed）；过期直接 `CREDENTIAL_EXPIRED`，不做“先跑完再说”。
- 释放占用时删除该 Operation 的凭据；排队项被取消时也一并清理。

业务参数凭据由平台按绑定规则注入，模型只看到工具契约。这也是为什么“模型能调工具”和“模型知道密钥”必须分开：前者是能力，后者是泄露面。

在 B 机已提交的 MCP 客户端中，冻结 Server Revision 与认证要求决定实际工具连接。SDK 使用 Streamable HTTP，连接凭据在传输层以该 Server 适用的认证头注入，工具参数凭据由运行时按冻结绑定补入。授权或凭据在调用边界复检。连接、握手、认证和结果拦截故障走运行时边界，MCP 成功响应里的 `isError` 则表示工具自身失败，可在检查后回喂，不能用 HTTP 状态替代业务成功判断。

## 调度与并发：谁有权开始，谁有权结束

![Operation 从排队到运行要写租约和单调令牌，每条回写先锁 Task 行再校验令牌与 Worker 身份](/media/archive-router-lifecycle.svg)

Dispatcher 的领取逻辑是一个事务，核心是四道条件：

```sql
-- 选 Task：未取消、没有占用者、确有排队项
select t.* from router_tasks t
where t.tenant_id = $1 and t.canceled_at is null
  and not exists (select 1 from router_operations o
                  where o.task_id = t.id and o.holds_task_occupancy)
  and exists (select 1 from router_operations o
              where o.task_id = t.id and o.state = 'queued')
order by t.created_at, t.id
limit 1 for update skip locked;
```

选中 Task 后再取 `operation_sequence` 最小的排队项，核对排队截止、凭据截止、快照 hash 与 Key 归属，然后：

- 给 Operation 打上 `holds_task_occupancy = true`、`worker_instance_id`、`lease_token`、`lease_expires_at = now + 30s`、`execution_deadline = min(now + 120s, 凭据到期)`。
- 给 Task 的 `fence_token` 加一，并把同一个值写进 Operation 的 `lease_token`。

`fence_token` 是单调递增的。它不阻止旧 Worker 继续算，但让旧 Worker 的写入失效：每条回写都先 `select ... from router_tasks ... for update`，然后同时校验 `task.fence_token == op.fenceToken`、`holds_task_occupancy`、`worker_instance_id`、`lease_token`。任一不符就静默返回——旧回调不该把整个任务打成失败，它只是过期了。

这里有一个容易讲错的点：**行锁保证的是“同一 Task 串行写入”，不是“同一 Task 串行执行”**。模型和工具 I/O 都不在领取事务里，所以不同 Task 可以真并行；同一 Task 靠占用标记保证同时只有一个 Operation 在跑，后续输入排队。租约的作用是让崩溃的 Worker 最终被接管，它不能替代外部工具的幂等契约——一个已经发出的重启请求，不会因为令牌变了就回滚。

### 取消、失败与失联是三条不同的路径

- **取消**：`POST /api/aaas/v1/tasks/{task_id}/cancel` 先锁 Task，写 `canceled_at`，把排队项批量置为 `canceled`，再向运行中的控制器发 Abort。返回 `cleanup_pending` 表示还有占用没释放。已取消的任务禁止再追加输入（409 `TASK_CANCELED`），重复取消保留原时间。
- **失败**：Operation 失败会连带取消该 Task 的排队项，避免后续输入在错误前提上继续跑；这是产品选择，不是数据库约束。
- **失联**：租约到期后，清理路径要求“进程确实已退出”的证据才释放占用，否则返回 `INSUFFICIENT_EXIT_EVIDENCE`。宁可让任务停在那里等人工，也不让两个 Worker 同时认为自己拥有它。

诊断事件的写入用独立 savepoint，并设 750 ms 语句超时。诊断失败只记一条内部错误，不改变业务终态——观测数据不该反过来决定任务成败。

## 工具取证：把“查到”与“证明”分开

取证通常分五步：定位对象、绑定指标、核验事件窗口、检查影响及关联、查找相似案例。不同步骤用的工具不同，返回的证据强度也不同。

| 步骤 | 典型工具 | 能支持什么结论 | 常见缺口 |
| --- | --- | --- | --- |
| 定位对象 | 工单、工单分析上下文、关联告警 | 事件时间、涉及对象、已记录处置 | 工单描述本身可能不准 |
| 绑定指标 | 数据源元数据、指标详情 | 内部网元编码与指标含义 | 外部对象与内部编码对不上 |
| 核验窗口 | 告警趋势、指标历史、告警列表 | 事件窗内的采样与恢复时间 | 采样点数量不等于持续时间 |
| 影响与关联 | CMDB 影响、同期告警、卫星/地球站档案 | 依赖关系、同源告警 | 缺登记时无法断言影响 |
| 相似案例 | 已解决工单、处置知识 | 可核实的假设 | 历史处置成功不能反推本次原因 |

以 Consul 健康告警为例：`m*_consul_up` 从 1 降到 0 又回到 1，事件窗口内观测到 11 个样本。告警持续约 11 分钟，工单后续自动关闭。样本数与持续时间分别来自历史记录。系统查了趋势、CMDB 依赖和关联工单，能确认“监控状态确实变化过、工单被关闭”，但缺少进程日志，无法区分进程退出、资源不足或网络问题。CMDB 关系可提供影响核对线索，无法单凭依赖关系断定下游已中断。报告于是把三件事分开写：观察到什么、可能是什么、还缺什么证据。

### 工具成功不等于有证据

MCP 返回 200 只说明服务端处理了请求。返回体可能是空列表，也可能有记录但字段缺失。真实样本里出现过几种典型情况：

- 查询历史工单返回 8 条（3 条 OPEN、5 条 CLOSED），同一卫星上的部件告警提供了排查线索，事件间的关联仍需额外证据。
- 指标查询成功，但平台没有返回参数单位与有效区间，`TM***** ≈ 1.915` 无法直接判读。
- 工单描述的是事件期回传成功率 1.86%，查询时 `backwardRate` 已是 1.0；两个时点的状态必须分开陈述。

所以报告的证据单元至少要有：对象、时间窗、指标/字段、返回值、来源工具。缺一项就只能写成“待核对”。

### 一次被拦截的查询

有一条 Router 任务查询 `critical` 告警、单页 50 条，结果检查返回 `MCP_RESULT_BLOCKED`，随后的模型调用被中止。归档以 Task → Operation → LLM Call 与 MCP 审计定位断点。拦截发生在结果进入上下文之前，属于“不可检查或超限就不交付”的失败关闭策略，也会扫描本次 Operation 的已知敏感值。历史案例中的 256 KiB 不作为当前源码默认上限。B 机提交中 Router 的工具结果策略为 64 KiB，原案例的实际生效配置待回源。这样做的代价是任务失败，收益是不会把超长或含密的结果送进模型与历史。

同一条链路上还能看到另一种边界：某次 S** 追问显式传了 `mcp_servers: []`，于是模型没有查历史工单的能力，只能基于已有信息作答；另一条启用 MCP 的任务则查到了记录。**能力是每次受理时冻结的，追问不自动继承上一轮的工具。**

## 本地 Bash：一个独立的能力面

Router 除了远端 MCP，还有受限的本地执行路径。它不是在宿主上 `child_process.exec`，而是每次调用启动一个 Bubblewrap：

| 隔离项 | 做法 | 目的 |
| --- | --- | --- |
| 命名空间 | `--unshare-all`、`--unshare-user`、`--disable-userns` | 独立 PID、网络、挂载视图 |
| 生命周期 | `--die-with-parent`、`--as-pid-1` | 父进程退出即回收 |
| 权限 | `--cap-drop ALL` | 去掉 capabilities |
| 文件系统 | 只读挂载运行根到 `/`，绑定 Task 工作区到 `/workspace` | 不暴露宿主服务目录 |
| 环境 | `--clearenv` 后只设 PATH/HOME/TMPDIR/LANG/PYTHONPATH | 不继承宿主变量 |
| 输出 | 32 KiB 或 1,000 行截断 | 防止结果撑爆上下文与数据库 |
| 收尾 | SIGKILL 后 3 秒确认退出，否则上报未确认 | 不假装清理成功 |

运行根由部署方用固定版本清单准备：Python 由系统包提供，Node 复制指定二进制，六个核心依赖用 `==` 固定版本装进共享目录，Pillow 保持 dpkg 版本。模型看到的工具描述里写明“运行时只读、不要 pip/npm 安装、无网络”，缺库就改用标准库或说明无法完成。

2026-11-19 的隔离验收用了真实 Router、PostgreSQL、Pi 和 Bubblewrap：两个 Bash 执行重叠 164 ms，一个被取消、一个成功；两套 bwrap 的 PID 与网络命名空间 inode 不同，互相看不到对方文件，写入共享运行根失败。另有两次本机 Qwen 自主选择 Bash，分别运行 Python 解析并求和与 Node 算式，输出数值 `77`、`87`，并写入各自的工作区文件；这两个数只用于检验脚本结果。这组证据支持“指定环境内的隔离执行与结果记录”，不支持“每个业务 Key 都授权 Bash”，也不代表远端 MCP 受本地文件沙箱约束。

## 验收记录分别支持哪些结论

| 记录 | 结果 | 范围 |
| --- | --- | --- |
| 11-24 局域网交接 | 创建 201、追加 202；模型两轮完成；事件游标续读，非法游标 400；重复取消保留原时间，取消后追加 409；缺认证 401；幂等重放保留 ID；成功轮次可查 Usage | 部署主机经 LAN 代理，监控平台真实调用节点尚无同链路验收 |
| Worker 退出隔离脚手架 | 正常退出、强退、失联、连接级故障与身份观测均有记录 | 空隔离库，不涉及在途 Operation 收尾 |
| 截至 11-26 的开发库筛选 | 旧 Integration 3 条业务告警有报告；旧 AaaS 11 条带工单 Run 中 9 条有报告且 MCP 成功；Router 16 个 Task、19 个 Operation，18 完成、1 失败；14 个调用 MCP，88 次调用中 87 成功 | 排除聊天、测试、调试、评测、重放及部分关联缺失的旧批次 |
| 11-19 隔离沙箱与本地真模型验收 | 两次 Bash 执行重叠 164 ms，取消与成功均有记录，PID/网络命名空间不同。模型自行选择 Bash 的两次请求有可核对输出 | 指定 Router、PostgreSQL、Pi 与 Bubblewrap 环境，证明授权与隔离边界 |

四组证据分别覆盖接入契约、退出清理、开发库历史样本和隔离工具执行。开发库筛选既非随机生产抽样，也不能作为研判准确率。要把“减少了多少人工处理时间”写成结论，还需要业务方的调用记录、人工复核结果和有口径的长期评估。

## 资料定位

- B 机 `Debussy @ 0ba4d5c`，含 `490de32` 和 `19895d5`，不含 A 机 `9ad39c8`。上文新增机制以已提交源码为准。工作区未提交的 Provider、能力及协议改动不作为部署证据。
- `skdy-agent-acceptance`：`9ad39c8`、`490de32`、`ae8f6b6`、`19895d5`；`docs/project/operations-diagnostics.md`。
- Router：`runtimes/pi/packages/server/src/orchestration/router-runtime.ts`（受理、领取、令牌、取消、清理），`router-operation-execution.ts`（一次执行归属），`router-operation-credentials.ts`（凭据与 MCP 边界），`router-task-context.ts`（跨轮投影）。公开契约在 `specs/002-router-v1/`，六个主路由及发现入口见 `runtimes/pi/docs/router-api-integration-guide.md`。Pi 事件循环见 `runtimes/pi/packages/agent/src/agent-loop.ts`，MCP 注入与密封见 `publishing/mcp/{secure-client,runtime-tools}.ts` 和 `orchestration/credentials.ts`。
- 沙箱：`runtime/sandbox.ts`、`docs/deployment/router-sandbox.md`、迁移 0037 与 `sandbox.execution` 统计。
- 验收：`specs/002-router-v1/evidence/router-api-handoff-verification.md`、`evidence/worker-exit/README.md`。
- 正文中的指标名、遥测点号与案例编号已脱敏（示例形式：`m*_consul_up`、`TM*****`、`S**`）。同星告警已泛化部件类型。原始标识及部件描述保留在源记录中。
- 若要确认生产上线范围、终态正确率或人工处理节省，仍需业务方调用记录和有口径的长期评估。通用异步服务化原理见[异步任务服务化](#/doc/agent-service-operations)。
