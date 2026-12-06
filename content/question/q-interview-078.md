{"id":"q-interview-078","title":"你在 Vibe Coding 的工程中，有没有什么比较 AI Native 的方法，可以介绍一下吗？","type":"question","category":"Agent 工程","date":"2026-12-05","summary":"介绍项目约束、任务上下文、执行与验收实践。","tags":["SDD","Spec Kit","AI Coding"],"related":["spec-driven-agent-work","spec-kit-engineering-practice","q-agent-sdd-deliverable"],"stage":"工程实践","source":"SDD规范驱动开发专题_最终整合包.zip · Q078 · 原始面经题"}

**技术标签**：AI Coding、SDD、Spec Kit、Context Engineering、Harness、测试验收  
**题型标签**：项目经验、系统设计、机制实现  
**关联知识**：K138、K140、K141、K143、K144、K145

> **来源**：原始资料截图 2.5.6 第 2 题；资料标注为字节 2026 年 10 月秋招 Agent 开发一面，面经来源未独立核实。

### 一、考察意图

- 能否把 AI Native 开发讲成一套工程方法，而不只是 Prompt 技巧。
- 是否理解项目级约束、任务级上下文、执行范围和验收证据。
- 是否有真实 Coding Agent / Harness 使用经验。
- 是否能解释单 Agent、分阶段执行、工具权限和规范同步的取舍。

## 参考回答

### 二、面试回答（口述版）

有。我在 Agent 平台研发中主要做了三件事。

第一，把项目约束从聊天中沉淀到仓库。长期原则放在 Constitution，`AGENTS.md` 和 Pi 指令作为项目规则入口，每个功能再通过 Spec、Plan、Tasks 管理需求、设计和进度。我验证过 Codex 和 DeepSeek Harness 能加载相应项目规则，但不会假设所有 Agent 都会自动读取。

第二，按任务组织上下文和执行范围。比如上下文管理功能，我先让 Agent 核查源码和接入位置，再评审方案，然后按八个节点推进。每一阶段只处理当前任务及其依赖，避免实现一个功能时顺带扩大到其他模块。关键要求发生变化时，更新对应规范，而不是只在聊天里反复提醒。

第三，用真实执行结果验收。沙箱功能不只看代码或 Agent 的解释，而是通过 Router、Pi 和受限 bash 的真实链路验证 Python、Node 执行和文件产出；上下文恢复也验证真实 Router 链路和 Tool Calling。

整体上，我默认使用单 Agent，按风险决定是否增加独立审查。重点是把需求、架构、范围和验收控制好，而不是为了 AI Native 就堆多 Agent、Hooks 或复杂工作流。实际也遇到过实现改了、规范没有及时同步的问题，后来对 AaaS 的 Spec 和接口契约做了增量修订。

### 三、深入理解与实现展开

#### 1. 项目级上下文：让 Agent 每次都能找到稳定约束

项目长期原则不能依赖某个会话的聊天历史。项目入口文件负责告诉 Agent 去哪里读取约束，Constitution 保存跨 Feature 适用的原则，宿主规则文件负责接入 Coding Agent 的读取机制。

这里需要区分两件事：

- 文件已经存在于仓库；
- 当前 Agent 在当前工作目录和调用方式下确实读取了该文件。

项目对 Codex 和 DeepSeek Harness 的加载行为有验证记录，但不能推断其他工具、其他入口或所有子 Agent 都会自动加载。对关键规则应有明确入口和实际检查方式。

#### 2. 任务级上下文：只给当前任务真正需要的信息

长任务不应该把所有历史讨论、全部文档和所有代码一次性塞进模型上下文。更合理的方式是：

1. 从项目入口读取全局约束；
2. 定位当前 Feature 的 Spec、Plan 和 Tasks；
3. 读取当前任务及前置依赖涉及的代码和契约；
4. 明确本次允许修改的范围；
5. 完成后记录结果、证据和下一步。

这既能减少无关上下文，也能降低 Agent 因理解了某段历史讨论就擅自扩大修改范围的风险。

#### 3. 执行与验收：Agent 的完成声明不是证据

验收需要能独立复核：

- 具体执行了什么命令；
- 在什么环境下执行；
- 测试输入和预期结果是什么；
- 是否有实际输出、日志或文件；
- 真实链路是否经过关键模块；
- 未执行的测试、失败项和剩余风险是什么。

例如沙箱验证不能只看 bash 工具返回“成功”，还要检查实际 Python / Node 执行和文件产出。对于关键链路，应验证真实调用路径，而不是只依赖孤立单元测试。

#### 4. 为什么默认单 Agent

Agent 数量解决的是执行角色和并行问题，不自动带来更高质量。增加 Agent 会带来上下文准备、任务协调、结果合并、权限和审查成本。

如果任务边界清楚、依赖顺序明确，单 Agent 分阶段执行通常更简单。只有在任务可以独立拆分、并行收益明显，或需要独立审查视角时，再考虑子 Agent 或独立评审。

### 四、项目实践与事实边界

- **已确认**：使用 GitHub Spec Kit；Constitution 1.0.0 后续更新为 1.1.0。
- **已验证**：Codex、DeepSeek Harness 对项目规则有自动加载验证记录。
- **已采用**：默认单 Agent，按风险分级；未修改 Spec Kit 内置模板和工作流。
- **真实链路验证**：Sandbox Runtime 的 Router → Pi → 受限 bash 链路；Context Management 的 Router 链路和 Tool Calling 验证。
- **真实问题**：实现变更后规范同步遗漏，后续增量修订 Spec 和 contracts。
- **不能声称**：每次都使用多 Agent 独立评审、所有任务都运行 CI Hook、所有 Agent 入口都自动加载，或 Context Management 八个节点全部完成并已部署。

### 五、延伸追问

**追问 1：你怎么控制 Agent 不要顺手修改其他模块？**

执行前明确任务范围、输入和预期输出，先核查依赖与调用方；把关键约束放在可读取的项目规则和任务说明中。确定性限制应由权限、工具白名单、Harness 或测试等机制承担，不能只靠一句 Prompt。

**追问 2：怎么判断一个测试结果可信？**

要求实际命令、环境、输入、输出和可复现步骤；关键功能走真实链路，并由人检查关键结果。Agent 自己生成的测试报告或截图不能自动成为独立验收证据。

**追问 3：为什么不把所有开发步骤都做成 Skill / Hook？**

只有重复、稳定、边界明确的操作才值得固化。把所有任务都套上复杂流程，会增加上下文和维护成本。应优先固化高频、确定性强、失败代价高的约束。

---

### 关联资料

- [SDD 核心方法与工程实践](#/doc/spec-driven-agent-work)
- [Spec Kit 核心机制、个人实践与工作流裁剪](#/doc/spec-kit-engineering-practice)
- [GitHub Spec Kit Quickstart](https://github.github.com/spec-kit/quickstart.html)
- [GitHub Spec Kit — Agentic SDD Reference](https://github.com/github/spec-kit/blob/main/docs/reference/agentic-sdd.md)
