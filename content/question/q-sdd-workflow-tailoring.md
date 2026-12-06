{"id":"q-sdd-workflow-tailoring","title":"Spec Kit 的开发流程有哪些阶段？每个功能都需要走完整流程吗？","type":"question","category":"Agent 工程","date":"2026-12-05","summary":"理解 Spec Kit 的流程阶段、质量门禁和按风险裁剪。","tags":["SDD","Spec Kit","AI Coding"],"related":["spec-driven-agent-work","spec-kit-engineering-practice","q-agent-sdd-deliverable"],"stage":"工程实践","source":"SDD规范驱动开发专题_最终整合包.zip · Q226 · 专题延伸题"}

**题目类型**：专项延伸题（从 Q077 / Q078 的流程裁剪追问及 K137 / K140 / K143 提炼，不是原始截图面经原题）  
**技术标签**：Spec Kit、工作流、Clarify、Checklist、Analyze、Converge、风险分级  
**题型标签**：系统设计、项目经验、机制实现  
**关联知识**：K137、K140、K143、K144

### 一、考察意图

- 是否理解 Spec Kit 工作流各阶段的职责和边界。
- 是否能区分需求质量检查、文档一致性分析、代码测试和最终验收。
- 是否知道完整流程与短流程的适用场景。
- 是否能结合真实项目解释如何控制流程成本。

## 参考回答

### 二、面试回答（口述版）

Spec Kit 的核心流程可以概括为 Specify、Plan、Tasks、Implement 和 Converge。复杂功能还可以增加 Clarify、Checklist 和 Analyze 等质量门禁。Constitution 通常是项目级建立，不是每个 Feature 都重新制定。

Specify 明确需求和边界，Clarify 解决重要歧义，Plan 制定技术方案，Checklist 检查需求质量，Tasks 拆解执行项，Analyze 检查 Spec、Plan、Tasks 之间是否有遗漏或冲突，Implement 按任务实施，Converge 再对照规范检查是否还有遗漏。

我认为不需要每个功能都走完整流程。涉及接口、权限、并发、持久化和核心状态的变更，应该完整评审并验证关键链路；普通局部修改可以复用已有规范，只执行必要的任务拆分和针对性验证。

在我的项目中，保留 Spec、Plan、Tasks 的核心价值，但弱化无差别自动生成测试、每个任务强制测试和每次完整验证。这个调整发生在项目级执行要求和风险策略上，没有修改 Spec Kit 内置模板和工作流。

### 三、深入理解与实现展开

#### 1. 主流程与可选质量门禁

**常规短流程：**

```text
Specify → Plan → Tasks → Implement → Converge
```

**复杂功能可增加的质量门禁：**

```text
Constitution（项目级原则）
        ↓
Specify
        ↓
Clarify（可选：需求歧义）
        ↓
Plan
        ↓
Checklist（可选：需求质量）
        ↓
Tasks
        ↓
Analyze（可选：工件一致性）
        ↓
Implement
        ↓
Converge
```

Constitution 通常按项目建立；Clarify、Checklist、Analyze 根据需求歧义和变更风险选择。

#### 2. 不能把所有检查都叫作“测试”

| 阶段 | 检查对象 | 解决的问题 |
|---|---|---|
| Checklist | 需求规范 | 是否完整、清晰、无歧义 |
| Analyze | Spec / Plan / Tasks | 文档之间是否冲突或遗漏 |
| 实现测试 | 代码行为 | 实际实现是否满足预期 |
| 集成 / 端到端验证 | 多模块真实链路 | 关键模块协作和运行结果是否正确 |
| Converge | 规范、任务与实现的完整性 | 是否还有规范要求未落实 |

Checklist 不是代码测试报告；Analyze 不是运行测试；Converge 也不是发布验收。

#### 3. 按风险决定流程强度

| 变更类型 | 建议流程 |
|---|---|
| 需求范围、用户可见行为变化 | 更新 Spec，评审 Plan 和任务，验证受影响场景 |
| API / 数据契约变化 | 明确契约和兼容性，检查调用方并做集成验证 |
| 权限、安全、并发、持久化、状态机变化 | 完整设计评审，验证异常和关键真实链路 |
| 普通局部实现，不改变外部行为 | 复用已有规范，定向实现和必要回归 |
| 文档、注释、格式整理 | 更新受影响文档，做链接或格式检查 |

风险判断不能只看代码改动行数。一个很小的权限判断或状态更新，也可能有很高的失败代价。

#### 4. 如何理解项目中的流程裁剪

项目反馈是：引入 Spec Kit 后，同样的开发工作会消耗更多 Token 和时间；检查后发现测试生成和验证要求偏多，于是弱化无差别的自动测试生成、强制测试和逐任务完整验证。

合理解释不是“为了省 Token 不测试”，而是：

- 需求、设计和任务依然明确；
- 高风险变更仍必须验证；
- 普通低风险任务只做与风险相称的检查；
- 未执行的测试不能写成通过；
- 关键真实链路仍然需要独立证据。

没有经过统一实验测量，不应给出节省了多少 Token 或工时的量化比例。

### 四、延伸追问

**追问 1：Checklist 和 Analyze 有什么区别？**

Checklist 检查需求本身是否清晰完整；Analyze 检查 Spec、Plan、Tasks 之间是否相互一致。

**追问 2：Converge 通过是不是就代表功能验收通过？**

不是。它主要检查规范与实现的完整性，不能替代真实测试、部署检查和人工验收。

**追问 3：如果一个小改动涉及权限边界，还能走轻量流程吗？**

不能仅因为代码改动小就降低验证强度。权限和安全边界失败代价高，应明确约束并做针对性验证。

---

### 关联资料

- [SDD 核心方法与工程实践](#/doc/spec-driven-agent-work)
- [Spec Kit 核心机制、个人实践与工作流裁剪](#/doc/spec-kit-engineering-practice)
- [GitHub Spec Kit Quickstart](https://github.github.com/spec-kit/quickstart.html)
- [GitHub Spec Kit — Agentic SDD Reference](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)
