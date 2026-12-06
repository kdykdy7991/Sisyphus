{"id":"spec-kit-engineering-practice","title":"Spec Kit 核心机制、个人实践与工作流裁剪","type":"knowledge","category":"Agent 工程","date":"2026-12-05","summary":"理解 Spec Kit 工件、官方流程、AaaS V1 项目实践、按风险裁剪及团队交接。","tags":["SDD","Spec Kit","AI Coding","Agent 工程"],"related":["spec-driven-agent-work","q-agent-sdd-deliverable","q-interview-077","q-interview-078","q-interview-079","q-sdd-speckit-artifacts","q-sdd-workflow-tailoring","q-sdd-spec-drift"],"source":"SDD规范驱动开发专题_最终整合包.zip · 02_Spec_Kit核心机制与工程实践.md"}

> **专题定位**：从 GitHub Spec Kit 的官方工作流出发，理解规范工件、阶段命令和质量门禁，再结合 Agent 平台 AaaS V1 的实际经历，分析如何在保留需求、设计、任务和进度管理价值的同时，避免把完整流程和测试要求无差别施加到每一个开发任务。
>
> **阅读重点**：Spec Kit 是什么、工件如何衔接、命令各自负责什么、官方质量门禁与代码测试有什么区别、项目实践如何裁剪、Spec Kit / OpenSpec / Superpowers 的边界。

## 一、Spec Kit 的定位：把 SDD 组织成可执行的 Agent 工作流

### 1.1 Spec Kit 是什么

GitHub Spec Kit 是一个面向 Coding Agent 的规范驱动开发工具包。它把 SDD 的关键活动组织成一套可调用的 Agent 工作流程，并通过 Markdown 等持久化工件，把需求、技术方案、任务拆解和实现结果连接起来。

它不只是几份文档模板，也不只是几个 Prompt。它通常包含：

- 项目级原则（Constitution）；
- Feature 级需求、计划和任务工件；
- 面向不同 Coding Agent 的命令或 Skill 集成；
- 用于生成、检查和推进工件的模板及脚本；
- 对需求质量、跨工件一致性和实现完整性的辅助检查。

需要区分两种运行位置：

1.  **CLI 阶段**：安装 Spec Kit、初始化项目、选择 Agent 集成、生成项目结构等。
2.  **Agent 对话阶段**：调用 Specify、Plan、Tasks、Implement 等工作流 Skill，由 Coding Agent 读取上下文并创建或更新规范工件。

官方 [Quickstart](https://github.github.com/spec-kit/quickstart.html) 明确指出，具体工作流步骤是在 Agent 的聊天界面中逐个调用并审阅结果；安装和项目初始化才在终端完成。命令显示形式会因宿主集成而变化：官方参考使用 `/speckit.*`，Copilot 默认可使用 `/speckit-*`，Codex 等集成可使用 `$speckit-*`。这些是 Agent 对话中的 Skill 调用，不是终端 CLI 命令。

因此，Spec Kit 的作用是把 SDD 的方法组织成可重复使用的开发过程，而不是替代 Coding Agent 本身，也不是一个独立运行、能够自动监管所有代码变更的运行时系统。

### 1.2 Spec Kit 与普通 Prompt 的区别

普通 Prompt 通常只描述当前一轮希望模型完成什么；Spec Kit 则把项目级原则和 Feature 级工件持久化下来，让多个阶段和多个会话可以基于同一组依据继续工作。

| 对比维度   | 普通 Prompt                  | Spec Kit 工作流                               |
|------------|------------------------------|-----------------------------------------------|
| 约束保存   | 主要依赖当前上下文或人工复制 | Constitution、Agent 入口和 Feature 工件持久化 |
| 需求表达   | 常在对话中描述               | 形成独立的 `spec.md`                          |
| 技术方案   | 容易与需求混在一起           | 通过 `plan.md` 独立表达                       |
| 任务推进   | 依赖模型临时拆解             | 生成有依赖关系的 `tasks.md`                   |
| 一致性检查 | 需要人工临时提醒             | 提供 Analyze 等专门步骤                       |
| 完成检查   | 容易只看 Agent 自述          | 可通过 Converge 对照工件检查遗漏              |
| 跨会话恢复 | 需要回看聊天或重新解释       | 可从项目入口、当前 Feature 和任务状态恢复     |

它的核心增量不是“模型因此更聪明”，而是把工作上下文从临时对话转成可持续读取的项目资料，并把开发过程拆成可审查的阶段。

### 1.3 Spec Kit 不能保证什么

使用 Spec Kit 不等于规范与代码天然一致，也不等于项目已经自动获得完整测试和发布保障。

- Agent 可能生成不完整或错误的 Spec、Plan、Tasks。
- Analyze 只能分析被提供的工件，不能证明代码运行正确。
- Converge 是对照规范和实现检查遗漏，不等于完整的端到端测试。
- 规范更新后，如果实现、接口契约或任务记录没有同步，仍会产生 Spec Drift。
- Agent 集成是否自动加载某个文件，取决于对应工具的加载约定和项目配置，不能仅凭文件名推断。

Spec Kit 提供过程与工件；需求判断、架构决策、风险接受和最终验收仍然需要明确责任人。

------------------------------------------------------------------------

## 二、核心工件：Constitution、Spec、Plan、Tasks 如何协作

### 2.1 Constitution：跨 Feature 的长期原则

Constitution 用来定义整个项目长期适用的工程原则。它不是某个 Feature 的需求说明，也不应该变成所有开发任务的超长操作手册。

适合写入 Constitution 的内容包括：

- 项目必须遵守的架构原则；
- 长期有效的代码组织与依赖约束；
- 安全、权限、数据处理等基础原则；
- 跨功能统一的接口或兼容性要求；
- 项目明确要求长期执行的质量标准。

它解决的是“无论当前开发哪个 Feature，都不能违反哪些基本约定”。

Constitution 通常在项目初始化时建立；当项目原则发生变化时再更新。Spec Kit [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)说明，更新 Constitution 时也会同步相关模板，使后续生成的工件遵循新原则。

**不适合写进 Constitution 的内容：**

- 某个 Feature 的临时需求；
- 一次性实现步骤；
- 只适用于单个模块的局部设计；
- 尚未确认的讨论和备选方案；
- 不影响项目长期质量的局部编码偏好。

原则写得过多、过细，会让每次任务都背负不必要的约束。Constitution 应当稳定、短而有约束力。

### 2.2 Spec：定义本次 Feature 的 What 与 Why

`spec.md` 关注用户要得到什么行为，以及为什么需要它。

通常包含：

- 背景与目标；
- 用户故事或核心使用场景；
- 功能行为；
- 输入、输出和边界条件；
- 异常与失败场景；
- 成功标准和验收要求；
- 明确不属于本次范围的内容。

Spec 阶段不应过早把技术栈和实现结构写进去。官方工作流将“做什么、为什么做”放在 Specify 阶段，把技术选型、架构和实现约束放到 Plan 阶段（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

例如，需求可以描述“任务取消后，迟到的执行结果不能覆盖已确认的取消状态”，但具体采用数据库条件更新、版本号还是事务锁，应在技术设计中确定。

### 2.3 Plan：定义 How

`plan.md` 把需求转成技术方案，回答系统准备如何实现。

常见内容包括：

- 技术栈与依赖；
- 模块边界和职责；
- 数据模型与状态变化；
- 接口设计；
- 关键执行流程；
- 错误处理和安全边界；
- 迁移、兼容性与部署影响；
- 关键方案的选择理由。

Plan 应当建立在已确认的 Spec 上。若技术方案需要改变用户可见行为或功能范围，应回到 Spec 确认，而不是直接在 Plan 中悄悄改变需求。

### 2.4 Tasks：将 Plan 转成有依赖关系的执行项

`tasks.md` 将方案拆成可执行任务，通常包含：

- 任务编号；
- 任务描述；
- 关联模块或文件；
- 前置依赖；
- 交付产物；
- 验收或验证要求；
- 可并行执行的标记；
- 完成状态。

当前官方参考中，任务可按 Setup、Foundational、User Story 和 Polish 等阶段组织；测试任务可根据需要纳入相应 User Story 阶段，而不是必须单独形成一套与业务任务无关的测试流水线（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

任务清单是执行计划，不是完成证明。勾选某项任务，不能代替真实代码检查、测试输出或人工验收。

### 2.5 其他工件按需产生

Spec Kit 工作流还可能生成以下辅助工件：

| 工件            | 解决的问题                       | 是否每个 Feature 都需要 |
|-----------------|----------------------------------|-------------------------|
| `research.md`   | 记录技术调研、候选方案和证据     | 按需                    |
| `data-model.md` | 展开复杂数据模型                 | 按需                    |
| `contracts/`    | 沉淀需要多模块共同遵守的接口契约 | 按需                    |
| `checklists/`   | 检查需求质量或特定约束           | 按需                    |
| 其他设计文档    | 描述较复杂的流程、状态或迁移     | 按需                    |

不要为了目录看起来完整而机械生成所有文件。只有当内容复杂到值得独立维护，或被多个模块反复引用时，才拆分成独立工件。

![Spec Kit 核心工件关系](/media/sdd-study/02_artifact_graph.svg)

图中最重要的关系是：Constitution 提供跨 Feature 的原则；Spec 定义本次目标；Plan 负责技术方案；Tasks 将方案拆成执行项；代码和验证证据再反馈到任务完成状态与规范维护中。

------------------------------------------------------------------------

## 三、工作流：每个阶段到底做什么

### 3.1 官方工作流不是只有一条固定长度的流水线

截至 2026-12-05，GitHub Spec Kit 官方 Quickstart 将常见路径区分为短流程和完整流程：

**小型功能的短流程：**

``` text
Specify → Plan → Tasks → Implement → Converge
```

**复杂或生产级功能的完整流程：**

``` text
Constitution
    ↓
Specify
    ↓
Clarify（可选质量门禁）
    ↓
Plan
    ↓
Checklist（可选质量门禁）
    ↓
Tasks
    ↓
Analyze（可选质量门禁）
    ↓
Implement
    ↓
Converge
```

Constitution 通常按项目建立，不需要每个 Feature 都重新制定。Clarify、Checklist、Analyze 是可按歧义程度和风险引入的质量门禁。官方参考还说明，在进入 Plan 之前，Specify 是必须的前置步骤；其他质量门禁可以按需选择（见 [Quickstart](https://github.github.com/spec-kit/quickstart.html) 和 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

![Spec Kit 工作流与可选质量门禁](/media/sdd-study/01_speckit_workflow.svg)

### 3.2 各阶段的职责与边界

| 阶段         | 主要作用                                | 产出 / 影响              | 不代表什么               |
|--------------|-----------------------------------------|--------------------------|--------------------------|
| Constitution | 建立或更新项目原则                      | 项目级原则与相关模板     | 不等于单次 Feature 需求  |
| Specify      | 明确用户需求、行为和目标                | `spec.md`                | 不负责确定技术栈         |
| Clarify      | 针对不明确的需求提问并写回 Spec         | 更完整的 `spec.md`       | 不替代人确认业务事实     |
| Plan         | 根据 Spec 形成技术方案                  | `plan.md` 及相关设计工件 | 不应擅自扩大需求         |
| Checklist    | 检查需求是否完整、清晰、无歧义          | 需求质量清单             | 不是代码测试报告         |
| Tasks        | 将设计拆成依赖有序的任务                | `tasks.md`               | 不代表任务已实现         |
| Analyze      | 检查 Spec、Plan、Tasks 之间的冲突和遗漏 | 只读分析报告             | 不代表代码已运行通过     |
| Implement    | 按任务顺序实施                          | 代码、测试和任务状态变化 | 不等于独立验收           |
| Converge     | 对照 Spec、Plan、Tasks 检查实现遗漏     | 通过结果或追加的剩余任务 | 不替代实际测试和发布验收 |

### 3.3 Clarify：在设计之前消除关键歧义

Clarify 面向 Spec 中尚未明确的部分。当前官方参考说明，它会围绕未充分描述的区域提出最多五个有针对性的问题，并把确认结果写回 `spec.md`；可以多次运行，每次聚焦不同方面（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

它的价值在于避免技术方案建立在错误假设上。

例如，任务取消的语义至少可能存在几种理解：

- 只停止后续调度；
- 尝试中断当前工具执行；
- 立即把任务标记为取消；
- 当前执行无法中断时，拒绝迟到结果覆盖取消状态。

这些选择会直接影响状态机、数据库更新和工具执行边界。此类歧义值得在设计前确认。

反过来，如果一个局部修改的行为、边界和验收已经明确，就没有必要为了完成流程而反复提出低价值问题。

### 3.4 Checklist：检查需求质量，不是检查代码

这是一个容易混淆的地方。

Spec Kit 的 Checklist 是“需求的单元测试”：它检查需求本身是否完整、清楚、一致，而不是检查程序是否通过单元测试。

例如：

- 是否定义了每种状态下的用户行为？
- 是否说明了权限不足时的结果？
- 是否覆盖了无数据、超时和并发冲突？
- 是否存在一个任务没有对应需求的情况？

当前官方文档还区分了内置 `checklists/requirements.md` 与自定义 Checklist：前者可由 Specify 和 Clarify 维护；自定义清单属于评审者负责的需求质量审查工件，Agent 不能默默把它们自我批准。清单中的 `[x]` 表示需求质量标准已被审查满足，不表示代码实现已完成（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

因此，Checklist 和代码测试必须分开理解。

### 3.5 Analyze：检查工件之间是否一致

Analyze 对 `spec.md`、`plan.md` 和 `tasks.md` 做跨文档的一致性检查，寻找：

- 有需求却没有对应任务；
- Plan 与 Spec 的行为或范围冲突；
- Tasks 漏掉设计要求；
- 任务依赖不完整；
- 文档之间出现歧义或相互矛盾。

官方将 Analyze 定义为只读分析：它输出问题和建议，不直接替你修改规范。发现问题后，应回到拥有该问题的源工件修正，再重新分析（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

### 3.6 Implement：执行任务，而不是重新设计整个项目

Implement 根据 `tasks.md` 中的依赖顺序执行任务。当前官方参考说明，它会按阶段执行并尊重可并行标记；对于大型 Feature，可以限制一次只实施某个阶段或某个 User Story，完成后验证再继续，以避免上下文过载（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

当前官方实现还会在开始实施前读取 Checklist 的勾选状态；如果存在未勾选项，会先询问是否继续，但不会替评审者修改清单状态。对项目负责人来说，重要的是控制执行范围：

- 本次执行哪些任务；
- 哪些任务依赖已经满足；
- 哪些文件允许修改；
- 哪些行为不能改变；
- 哪些验证必须在本阶段完成；
- 遇到什么情况必须停止并报告。

不要把 Implement 理解成“把所有任务一次性全部做完”。分阶段执行往往更容易检查中间结果和控制返工。

### 3.7 Converge：检查实现是否遗漏了规范要求

Converge 在实施之后，将当前代码与 Spec、Plan、Tasks 对照，寻找尚未满足的要求。官方要求它只在当前 `tasks.md` 已经执行过 Implement 后运行。

当前官方参考将其描述为追加式检查：它不会修改或删除代码，发现缺口时会把新的剩余工作追加到 `tasks.md`；没有发现缺口时返回 Converged。发现缺口后再执行 Implement，随后重新 Converge（见 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

需要明确三个边界：

1.  Converge 检查的是工件与实现之间的完整性，不等于完整的端到端测试。
2.  Converge 发现问题后追加任务，不代表这些任务已经完成。
3.  Converge 通过也不能代替部署检查、生产环境验证和最终责任人验收。

------------------------------------------------------------------------

## 四、实际项目实践：AaaS V1 如何使用 Spec Kit

以下内容依据已提供的项目事实整理。项目实践与官方工具能力分开叙述，不将未使用或未验证的能力写成已落地成果。

### 4.1 引入动机：同步进度、明确需求和方向

在 Agent 平台项目中引入 Spec Kit，核心目的不是追求完整的 SDD 仪式，而是解决长期开发过程中的几个实际问题：

- 需求和技术决策不能只存在聊天记录中；
- 多个 Feature 需要有独立的规范入口；
- 任务要有明确的拆分、依赖和进度；
- 切换会话后需要知道当前做到哪里；
- Coding Agent 应依据已经确认的需求和方案实现，而不是每次重新猜测项目方向。

因此，项目采用 Constitution 管理长期原则，再以 Feature 级 `spec.md`、`plan.md`、`tasks.md` 组织具体研发。

### 4.2 项目级规范加载

已确认的实践包括：

- AaaS V1 阶段建立 Constitution 1.0.0，并将 Spec / Plan / Tasks 用于研发；
- 后续 Constitution 更新至 1.1.0；
- 根目录 `AGENTS.md`、Pi 指令和现行规格入口用于项目约束加载；
- Codex 和 DeepSeek Harness 已有自动加载验证记录；
- 默认采用单 Agent，按风险决定是否增加额外审查；
- 未修改 Spec Kit 内置模板和工作流。

这里需要区分“文件存在”和“工具确实读取”。项目对 Codex、DeepSeek Harness 的加载行为有验证记录，但不能推断所有 Agent 都会自动读取相同文件，也不能认为同名文件在所有宿主中具有相同优先级。

### 4.3 三个真实 Feature 实例

#### 实例一：Router V1

Router V1 的规范从业务系统对外 API 出发，明确了：

- Task 是持久任务；
- Operation 是一次输入执行；
- API Key 管理模型、工具和执行策略；
- Operation 执行时使用冻结配置；
- MCP 动态注册不属于 V1 范围。

实现验收还关注了工具可见 Schema 与执行白名单是否对齐。这类接口语义和权限边界适合在 Spec、Plan 和相关契约中明确，而不是交给 Agent 自行决定。

#### 实例二：Sandbox Runtime

`specs/004-sandbox-runtime` 约束了离线环境、授权 bash、固定运行环境和受限文件访问。

项目通过真实 Router → Pi → 受限 bash 链路，验证了 Python / Node 执行和文件产出。这说明验收不是只看 Agent 生成的代码或单元测试报告，而是检查关键执行链路。

但这项验证不能扩大解释成生产上线，也不能据此声称所有沙箱安全性都已经验证。

#### 实例三：Context Management

`specs/005-context-management/` 采用独立的 `spec.md`、`plan.md` 和 `tasks.md`，按八个节点推进：

1.  先核查现有源码和真实执行入口；
2.  确认设计方案与既有 Pi / Router 运行机制一致；
3.  再按任务节点实施和验收。

实际评审曾发现 STALE 适用范围与 Handoff 历史引用范围之间的协调问题，以及 Operation 内压缩与跨 Operation 上下文增长之间的一致性问题。

截至 2026-11-20 的记录，已完成前四个节点：源码核查、设计修订、Operation 内 Folding、`restore_history`。其中后两项通过真实 Router 链路和 Tool Calling 验证。该时间点尚未部署，也不能声称八个节点全部完成。

### 4.4 实践中的问题：规范不会自动保持一致

实际开发中曾出现实现已经修改，但现行规范没有及时同步的情况。之后对 AaaS 的 `spec.md` 与 `contracts.md` 做了增量修订。

这说明：

- Spec Kit 能帮助建立规范和执行过程；
- 但它不能保证每次代码修改都自动更新所有受影响文档；
- 规范维护仍需要明确责任人和检查节点；
- 发现 Spec Drift 后，应定位受影响的源规范和下游契约，做增量修订，而不是重写整个项目文档。

**真正的工程经验不是“用了 Spec Kit 就不会偏离规范”，而是“把规范作为持续维护的项目事实，并在发现偏差时有明确的修正路径”。**

------------------------------------------------------------------------

## 五、工作流裁剪：为什么不应该每个任务都走完整流程

### 5.1 实际遇到的效率问题

在实际使用中，用户观察到：引入 Spec Kit 后，同样的开发工作会消耗成倍的 Token 和时间。

与 Agent 一起检查后，发现当时的默认测试和流程要求偏多，尤其是把测试相关要求扩展到每个任务时，产生了额外开销。

后续调整的重点是弱化：

- 无差别自动生成测试；
- 对所有任务强制执行测试；
- 每个任务都要求完整验证。

保留的核心是 Spec / Plan / Tasks：明确需求和方向、保存技术方案、同步任务与进度。

需要强调：这不是修改 Spec Kit 内置模板或工作流，而是项目层面的执行要求和风险策略调整。

### 5.2 先区分三种不同的“测试与检查”

| 类型              | 主要目标                         | 不应混淆为                           |
|-------------------|----------------------------------|--------------------------------------|
| 需求质量检查      | 判断 Spec 是否清晰、完整、无歧义 | 代码测试                             |
| 实现测试          | 检查代码行为是否符合预期         | 文档一致性检查                       |
| 集成 / 端到端验证 | 检查多个模块和真实执行链路       | 每个局部任务都必须重复执行的固定仪式 |

这也是为什么不能把 Checklist、Analyze、单元测试和端到端验证统称为“测试步骤”。

### 5.3 按风险决定流程强度

更合理的方式是根据变更影响、失败代价和验证成本选择流程，而不是所有任务一律完整执行。

| 任务类型                                   | 规范要求                         | 验证策略                                 |
|--------------------------------------------|----------------------------------|------------------------------------------|
| 需求、模块边界或接口语义变化               | 完整确认 Spec / Plan / 契约      | 相关单元、集成和调用方验证               |
| 权限、安全、并发、持久化和核心执行链路变化 | 明确边界、异常语义和任务依赖     | 必须验证关键真实链路，并根据影响扩大回归 |
| 普通局部实现，不改变外部行为               | 复用现有规范，不重复编写大量设计 | 相关检查和必要的局部回归                 |
| 文档、注释或不影响行为的整理               | 只更新受影响的文档               | 检查链接、格式和引用关系                 |
| Bug 修复                                   | 明确预期行为和复现条件           | 优先增加复现测试，再执行受影响的回归     |

![按风险裁剪 Spec Kit 执行强度](/media/sdd-study/03_risk_based_tailoring.svg)

这张图表达的是一个重要判断：**风险决定验证强度，而不是任务编号决定验证强度。**

### 5.4 裁剪不等于取消质量保障

弱化无差别的测试要求，不代表放弃测试，更不代表高风险变更可以不验证。

应保留的底线包括：

- 需求、接口、权限和核心状态语义必须明确；
- 关键链路的变更必须有真实验证；
- Bug 修复应尽可能有可复现的验证；
- 未执行的检查不能标记为通过；
- 验证失败、环境不可用或需求冲突时，应明确报告；
- 最终完成状态必须与实际证据一致。

Spec Kit 当前官方文档也区分短流程和完整流程，并将 Clarify、Checklist、Analyze 作为可按需要引入的质量门禁。官方 Tasks 阶段描述测试任务可以按需要纳入相应 User Story，而不是默认每个任务都要建立独立测试阶段（见 [Quickstart](https://github.github.com/spec-kit/quickstart.html) 和 [Agentic SDD 参考](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)）。

因此，你的实践不是放弃 SDD，而是把“所有任务都承担同样流程成本”改成“关键约束统一，验证强度按风险分级”。

### 5.5 需要避免的两个极端

**极端一：流程越完整越专业。**

如果一个局部改动不影响外部行为，却每次都重新生成完整 Spec、Plan、Checklist、Tasks，再执行全量测试和独立评审，流程本身可能比开发工作还重。

**极端二：为了效率把所有验证都删掉。**

如果改动涉及状态机、接口契约、权限、并发或核心执行链路，只做代码阅读或让 Agent 自述完成，就无法证明系统行为正确。

合理做法是保留高价值的规范与验收机制，减少重复且低风险的流程成本。

### 5.6 一个可复用的任务决策流程

``` text
收到开发任务
    ↓
是否改变需求、接口、权限或核心状态？
    ├─ 是 → 更新相关 Spec / Plan / Contract
    │        ↓
    │      拆解任务与依赖
    │        ↓
    │      执行关键链路验证及相关回归
    │
    └─ 否 → 是否改变外部行为？
             ├─ 是 → 定向实现 + 相关测试
             └─ 否 → 局部修改 + 基础检查
    ↓
记录实际结果、未执行项和剩余风险
    ↓
同步受影响的规范与任务状态
```

这不是新增一套必须执行的流程，而是把你已经采用的风险分级思路表达为可复用的判断规则。

------------------------------------------------------------------------

## 六、Spec Kit、OpenSpec 与 Superpowers：三者解决的问题不同

### 6.1 先看定位，而不是只比较命令数量

| 工具            | 核心定位                    | 主要组织对象                     | 主要价值                                 |
|-----------------|-----------------------------|----------------------------------|------------------------------------------|
| GitHub Spec Kit | 规范驱动开发工具包          | 项目原则 + Feature 规格与任务    | 从需求到实现形成可追踪流程               |
| OpenSpec        | 变更与规范管理工作流        | Change、Delta Spec、主规格       | 适合已有系统持续迭代，管理变更及规格同步 |
| Superpowers     | Agent Skills 与软件开发方法 | 设计、计划、执行、测试和评审步骤 | 约束 Agent 的开发纪律和执行方式          |

三者不是严格处于同一层面的竞品。Spec Kit 和 OpenSpec 更强调持久化规范工件；Superpowers 更强调 Agent 如何开展设计、任务执行、测试、调试和代码评审。

![三类工具的关注重点对比](/media/sdd-study/04_tool_comparison.svg)

### 6.2 GitHub Spec Kit：Feature 级规范驱动

Spec Kit 的主线是：

``` text
Constitution → Specify → Plan → Tasks → Implement → Converge
```

需要时加入 Clarify、Checklist、Analyze 等质量门禁。

它适合希望把需求、设计、任务和实现结果串起来的项目。它的重点是让 Agent 按持久化规范工作，并提供一致性和完整性检查。

### 6.3 OpenSpec：围绕 Change 管理增量变更

原始材料 2.5.5 中的 OpenSpec 主要描述为：

``` text
Explore（可选）→ Propose → Apply → Archive
```

截至 2026-12-05，OpenSpec 官方文档已经采用 OPSX 命令体系，并区分默认 `core` 快速路径和可扩展工作流。

当前 `core` 路径包括：

``` text
Explore（可选）
    ↓
Propose
    ↓
Apply
    ↓
Update（需要调整计划时）
    ↓
Sync（可选）
    ↓
Archive
```

其中：

- `propose` 创建 Change 并生成实现前的规划工件；
- `apply` 按 Change 中的任务实施；
- `update` 在实现过程中调整规划工件；
- `sync` 将增量规格合并到主规格；
- `archive` 归档完成的 Change。

扩展工作流还提供 `new`、`continue`、`ff`、`verify` 等命令，需要选择相应 profile 后使用。[3][4]

**它的主要特点是围绕变更组织资料。** 对已有系统而言，一次功能变更可以先保留独立的 Delta Spec，完成后再同步到主规格，并将变更归档。

### 6.4 Superpowers：约束 Agent 的开发执行纪律

Superpowers 是 Agent Skills 框架与软件开发方法集合。它的核心关注点不是长期 Feature 规格如何存放，而是 Agent 在开发过程中应当遵循哪些工作步骤。

当前官方 README 的基本流程包括：

1.  Brainstorming：先澄清目标和设计；
2.  Git Worktrees：在隔离工作区中执行；
3.  Writing Plans：拆分细粒度任务；
4.  Subagent-Driven Development 或 Executing Plans：选择子 Agent 执行或当前会话内执行；
5.  Test-Driven Development：按 RED-GREEN-REFACTOR 开展测试驱动开发；
6.  Code Review：在任务间进行评审；
7.  Finishing a Development Branch：完成后处理分支和合并事项。[5]

Superpowers 的优势是强调开发纪律、任务粒度、隔离执行和评审。但如果将每个步骤都无差别地用于所有小任务，也会增加上下文切换和执行成本。它更适合需要严格执行过程的场景，不等于每个项目都必须全量采用。

### 6.5 三者如何选择与组合

| 场景                                                 | 更值得优先考虑                                 |
|------------------------------------------------------|------------------------------------------------|
| 新功能需要从需求、设计到实现建立完整规格             | Spec Kit                                       |
| 已有系统以增量 Change 为单位持续演进，需要同步主规格 | OpenSpec                                       |
| 希望强化 Agent 的设计、TDD、调试、代码评审纪律       | Superpowers                                    |
| 既需要持久规格，也需要严格执行和评审                 | 可以组合，但应明确每套机制的职责，避免重复门禁 |

不必为了“能力覆盖完整”而把三个框架全部装进项目。应先明确项目真正缺少的是规范管理、变更管理，还是 Agent 执行纪律，再引入对应机制。

------------------------------------------------------------------------

## 七、跨会话恢复与团队共享开发记忆

### 7.1 共享的是已确认的项目事实，不是完整聊天记录

聊天记录适合探索、讨论和临时推演，但长期共享时，应把已经确认的内容整理为可追溯的项目工件。

| 信息                            | 推荐保存位置                                  |
|---------------------------------|-----------------------------------------------|
| 跨 Feature 工程原则、Agent 入口 | `constitution.md`、`AGENTS.md` 或宿主规则文件 |
| 当前功能需求和边界              | 对应 Feature 的 `spec.md`                     |
| 技术方案、接口和约束            | `plan.md`、`contracts/`                       |
| 调研过程和备选方案              | `research.md` 或有明确归属的技术文档          |
| 重要决策及理由                  | 必要 ADR                                      |
| 任务状态、依赖和下一步          | `tasks.md`                                    |
| 真实验证证据和已知阻塞          | 任务条目或明确关联的验收记录                  |

![跨会话开发记忆的持久化结构](/media/sdd-study/05_cross_session_memory.svg)

### 7.2 新会话如何恢复工作

一个可靠的恢复顺序是：

1.  读取项目入口，找到当前有效的规则和规范位置；
2.  定位当前 Feature 的 Spec、Plan、Tasks；
3.  读取必要的接口契约和相关代码；
4.  对照任务状态、测试结果和实际代码确认当前断点；
5.  明确下一项任务及其前置依赖，再继续执行。

不要仅凭聊天摘要或未经验证的任务勾选继续写代码。

### 7.3 团队共享时要与代码版本关联

如果要把项目资料交给同事，建议通过代码仓库、分支和评审流程共享，并确保规范对应明确的代码版本。

需要避免： - 将未确认的讨论直接当成正式规范； - 多个文档分别维护同一条接口规则； - 把临时推理轨迹无限期保存； - 将凭据、生产数据等敏感信息写入普通共享文档。

这里讨论的是开发过程的外部知识与状态持久化，不是模型参数中的记忆，也不是运行时自动摘要、向量检索记忆或把完整聊天历史复制给同事。

------------------------------------------------------------------------

## 八、核心结论

Spec Kit 的价值不在于让每个任务都执行更多步骤，而在于把需求、设计、任务和实现结果组织成可以跨会话维护的工程依据。

结合 AaaS V1 的实际实践，可以总结为：

1.  **长期原则与 Feature 需求分层。** Constitution 管长期原则，Spec 定义当前功能，Plan 记录技术方案，Tasks 管理执行和进度。
2.  **工作流按任务风险裁剪。** 复杂功能、接口、安全边界和核心执行链路需要更完整的规范与验收；普通局部改动不必承担全部流程成本。
3.  **测试、需求检查和一致性分析必须区分。** Checklist 不是代码测试，Analyze 不是运行验证，Converge 也不是发布验收。
4.  **规范必须持续维护。** 工具不能自动保证 Spec 与代码一致，发现偏差后需要更新受影响的 Spec、Plan、Contract 和 Tasks。
5.  **跨会话依赖持久化项目事实。** 共享已确认的规范、状态和证据，而不是依赖聊天历史或模型内部记忆。

最重要的一句话：

**SDD 要把开发方向固定下来，但不应该把每个局部实现都流程化；规范保持统一，执行强度按风险分级。**

------------------------------------------------------------------------

## 参考资料与来源

### 用户提供的原始资料

- SDD 工作流截图 2.5.5：OpenSpec、GitHub Spec Kit、Superpowers 对比；Spec Kit 工件、命令及边界。
- SDD 工作流截图 2.5.7：跨会话恢复与团队共享开发记忆。
- 用户已确认的 Agent 平台 AaaS V1 项目事实：Constitution 1.0.0 / 1.1.0、根 `AGENTS.md`、Pi 指令、Codex / DeepSeek Harness 加载验证、Router V1、Sandbox Runtime、Context Management。
- 用户 2026-12-05 的实际使用反馈：引入 Spec Kit 后，同样工作消耗成倍 Token 和时间；与 Agent 检查后，弱化无差别自动生成测试、强制执行测试和每任务完整验证等要求，保留 Spec / Plan / Tasks 的核心价值。

### 官方资料

1.  **[GitHub Spec Kit — Spec-Driven Development Quickstart](https://github.github.com/spec-kit/quickstart.html)**\
    短流程与完整流程、初始化、Constitution、Specify、Clarify、Plan、Checklist、Tasks、Analyze、Implement、Converge。

2.  **[GitHub Spec Kit — Agentic SDD Reference](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)**\
    各 Agent Skill 的职责、输入输出、质量门禁、分阶段实施与 Converge 的边界。

3.  **[OpenSpec — Workflows](https://github.com/Fission-AI/OpenSpec/blob/main/docs/workflows.md)**\
    当前 `core` 与扩展工作流、Explore / Propose / Apply / Update / Sync / Archive 的使用场景。

4.  **[OpenSpec — Commands](https://github.com/Fission-AI/OpenSpec/blob/main/docs/commands.md)**\
    OPSX 命令参考、不同 Coding Agent 的调用方式及旧命令说明。

5.  **[obra/superpowers — GitHub Repository](https://github.com/obra/superpowers)**\
    当前基本开发工作流、Skills 分类、TDD、子 Agent 和代码评审机制。

### 版本与事实边界

- OpenSpec 的命令与工作流已按 2026-12-05 官方文档更新；不把 2026-11-24 原始截图中的旧流程直接当作当前默认流程。
- 官方 Spec Kit 当前命令是能力参考，不代表用户项目逐一执行过所有命令。
- 用户实际项目未修改 Spec Kit 内置模板和工作流；工作流裁剪发生在项目级执行要求和风险策略上。
- Context Management 的节点完成情况按原始记录时间 2026-11-20 表述，不推断之后的部署或完成状态。
- 不将未验证的 Token 节省比例、开发效率提升比例或生产上线情况写成项目成果。
