{"id":"q-sdd-speckit-artifacts","title":"Spec Kit 中 Constitution、Spec、Plan、Tasks 分别解决什么问题？它们如何衔接？","type":"question","category":"Agent 工程","date":"2026-12-05","summary":"区分 Constitution、Spec、Plan 与 Tasks 的职责和衔接。","tags":["SDD","Spec Kit","AI Coding"],"related":["spec-driven-agent-work","spec-kit-engineering-practice"],"stage":"核心原理","source":"SDD规范驱动开发专题_最终整合包.zip · Q225 · 专题延伸题"}

**题目类型**：专项延伸题（从 Q077 的规范结构追问及 K138 / K143 提炼，不是原始截图面经原题）  
**技术标签**：Spec Kit、Constitution、Spec、Plan、Tasks、SDD  
**题型标签**：概念原理、机制实现、系统设计  
**关联知识**：K138、K139、K143、K144

### 一、考察意图

- 是否理解 Spec Kit 的核心工件，而不是只会背命令。
- 是否能区分长期原则、功能需求、技术设计和执行任务。
- 是否理解工件之间的依赖关系，以及哪些辅助文件应该按需创建。
- 是否能用自己的项目说明工件如何指导真实开发。

## 参考回答

### 二、面试回答（口述版）

我会把这四类工件理解成不同层级的开发依据。

Constitution 是项目级的长期原则，回答整个项目有哪些约束长期不能违反；Spec 是当前 Feature 的需求规范，说明要解决什么问题、包含什么行为、不包含什么范围，以及怎么验收；Plan 根据 Spec 制定技术方案，说明模块、数据、接口和关键实现取舍；Tasks 再把 Plan 拆成有依赖关系、可以逐项执行和验收的工作。

它们的关系是：Constitution 约束 Feature 的设计，Spec 定义目标和边界，Plan 负责实现方案，Tasks 负责执行顺序。代码完成后，还要用测试和真实链路验证结果，并同步任务状态和受影响的规范。

以 Router V1 为例，Spec 先明确 Task 是持久任务、Operation 是一次输入执行，并明确 MCP 动态注册不属于 V1；Plan 再确定 API、配置冻结和模块实现方式；Tasks 则拆成具体接口、执行策略和验证工作。这样 Agent 不需要自己猜业务语义。

### 三、深入理解与实现展开

#### 1. Constitution：项目级原则

它适合保存跨 Feature 长期有效的原则，例如架构边界、安全约束、代码组织和统一接口要求。

不适合把每个 Feature 的临时需求、实现步骤和未确认讨论都塞进去。否则项目规范会越来越长，每次任务都背负大量无关约束。

#### 2. Spec：定义 What / Why

Spec 关注用户要得到什么行为：

- 背景和目标；
- 功能范围与明确排除项；
- 用户故事和核心场景；
- 输入、输出和异常行为；
- 成功标准与验收要求。

Spec 不应过早决定具体函数、类或技术实现。如果技术方案改变了用户可见行为，应回到 Spec 确认。

#### 3. Plan：定义 How

Plan 将需求转成技术方案，说明：

- 系统架构和模块职责；
- 数据模型和状态变化；
- 接口与契约；
- 关键执行流程；
- 错误处理、安全和性能边界；
- 技术选型与关键取舍。

Plan 不能擅自扩大 Spec 已经确认的范围。

#### 4. Tasks：把方案转成可执行工作

Tasks 应该有清晰的动作、输入、输出、依赖和验收条件。任务粒度应以独立可交付、可检查为准，而不是机械按前端、后端拆分。

任务状态是进度记录，不是完成证明。标记完成后仍要有对应代码和验证证据。

#### 5. 其他文件不是必选项

`research.md`、`data-model.md`、`contracts/`、`checklists/` 等根据复杂度和复用需要创建。不要为了目录齐全而机械生成，也不要在多个文件中复制同一条规则，造成权威来源冲突。

### 四、项目案例：Router V1

已确认的 Router V1 设计中：

- 业务语义上区分 Task（持久任务）和 Operation（一次输入执行）；
- API Key 管理模型、工具和执行策略；
- Operation 执行时使用冻结配置；
- MCP 动态注册不在 V1 范围内；
- 对工具可见 Schema 和执行白名单的对齐有实际验收记录。

这类事实应该先在需求和契约层明确，再由 Plan 设计模块实现，最后拆成任务并用实际调用验证。不能让 Coding Agent 在编码时自行决定 Task 与 Operation 的语义。

### 五、延伸追问

**追问 1：Spec 和 Plan 有什么区别？**

Spec 讲用户需要的行为与边界，Plan 讲系统如何实现。技术实现变化但用户行为不变，通常更新 Plan；如果用户可见行为和范围改变，则需要回到 Spec。

**追问 2：所有 Feature 都需要 research、data-model、contracts 和 ADR 吗？**

不需要。只有复杂调研、复杂数据模型、跨模块契约或重要架构决策值得独立维护。

**追问 3：Tasks 里的验收标准和测试用例有什么区别？**

验收标准定义必须满足的行为和结果；测试用例是验证这些标准的一种可执行手段。不是所有验收都只能通过单元测试完成，关键链路可能需要集成验证或人工检查。

---

### 关联资料

- [SDD 核心方法与工程实践](#/doc/spec-driven-agent-work)
- [Spec Kit 核心机制、个人实践与工作流裁剪](#/doc/spec-kit-engineering-practice)
- [GitHub Spec Kit Quickstart](https://github.github.com/spec-kit/quickstart.html)
- [GitHub Spec Kit — Agentic SDD Reference](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)
