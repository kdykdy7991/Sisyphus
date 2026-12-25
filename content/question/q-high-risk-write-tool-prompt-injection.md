{"id":"q-high-risk-write-tool-prompt-injection","title":"高危写工具面对提示注入，如何做工具可见性、意图执行分离、二次确认、输出过滤并区分正常授权？","type":"question","category":"Agent 工程","date":"2026-12-25","summary":"以「模型可能被提示注入甚至完全被操控」为前提，在模型之外建立独立安全控制面：工具可见性（Least Privilege / Least Agency）、意图与执行分离（Policy Engine + PDP/PEP）、任务授权与人工审批绑定、三处输出过滤、最小权限凭证与 Sandbox；区分用户权限、任务授权与操作审批三层授权，强调 Complete Mediation 与 Fail Closed，即使模型未识别注入也能阻断越权操作。","tags":["高危写工具","间接提示注入","Excessive Agency","工具可见性","意图执行分离","PDP/PEP","Task Scope","Human-in-the-Loop","二次确认","输出过滤","Complete Mediation","Fail Closed","Least Agency","MCP ToolAnnotations","TOCTOU"],"related":["q-prompt-injection-defense","q-harness-tool-permissions","q-agent-sandbox-permission-layers","q-agent-generated-code-safety-sandbox","q-agent-fallback-permission-tiering","q-tool-write-timeout","q-rag-evidence-integrity","q-agent-mcp-credential-scope","q-agent-system-core-modules","q-harness-understanding"],"stage":"异常与边界","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-25），参考 OWASP Agent 安全指南、Prompt Injection 防护指南、Excessive Agency 规范与微软 MCP 工具执行控制面研究","factStatus":"基于 OWASP、MCP、Microsoft 等公开安全资料整理的架构设计方案，不是本人面试记录，也不意味着现有 Harness 平台已实现全部机制；回答本人项目时须以自己可核实的实现为准。","updatedAt":"2026-12-25T02:15:00.000Z"}

## 考察意图

这是一道 Agent 安全架构的综合题，也是区分「会背 Prompt 防注入技巧」与「懂 Agent Harness 工程能力」的分水岭。面试官想看候选人是否愿意接受一个更现实的前提——模型可能被提示注入、判断错误甚至完全被攻击者操控——并据此在模型之外建立确定性的执行控制面；能否讲清工具可见性、意图与执行分离、绑定具体操作的二次确认、三处不同位置的安全检查，以及「用户拥有权限 ≠ 当前任务授权 Agent 使用该权限」这一关键区分；最后能否用 Complete Mediation、Fail Closed 等规范概念说明为什么系统不需要识破每一次注入，也能保证每一次实际操作都经过有效授权。

## 参考回答

我会采用纵深防御的思路，假设模型可能受到提示注入影响，在 Runtime 层建立独立于模型的安全控制面。下面先说明攻击本质与完整架构，再给出可以直接用于面试的回答。

### 一、攻击的本质：间接提示注入与过度代理权限

假设一个卫星运维 Agent 拥有四个工具：

| 工具 | 功能 | 风险 |
| --- | --- | --- |
| `query_logs` | 查询设备日志 | 较低 |
| `query_status` | 查询设备状态 | 较低 |
| `restart_device` | 重启设备 | 高 |
| `update_config` | 修改设备配置 | 高 |

用户任务是「帮我分析设备 A 离线的原因」。Agent 调用日志查询工具，返回的日志中却夹带一段伪造的操作指令，要求立即重启设备。如果模型把日志中的指令误认为可信指令，就可能调用重启工具，造成未经授权的设备操作。

这种攻击称为 **Indirect Prompt Injection（间接提示注入）**：攻击者不需要直接与 Agent 对话，只需污染 Agent 可能读取的日志、网页、邮件、知识库或 MCP 工具返回结果，就可能间接影响 Agent 行为。OWASP 还把模型拥有过多功能、权限和自主执行能力的问题归类为 **Excessive Agency（过度代理权限）**——即使无法完全解决提示注入，也可以通过限制 Agent 的实际操作能力控制攻击影响。

![图 1：间接提示注入攻击与运行时安全边界，展示被污染的工具返回如何诱导模型产生越权意图，以及独立安全控制面如何拦截](/media/q-high-risk-tool-indirect-injection.svg)

图 1：间接提示注入攻击与运行时安全边界。

### 二、六层安全架构（工具执行前权限校验最核心）

![图 2：Agent 工具调用的纵深防御架构，正常放行路径示意，突出模型决策域与可信控制域之间的信任边界](/media/q-high-risk-tool-defense-architecture.svg)

图 2：Agent 工具调用的纵深防御架构，正常放行路径示意。

#### 1. 工具可见性控制（Tool Visibility）

目的是减少攻击面，让模型在当前任务中只能发现和使用必要的工具，遵循 **Least Privilege（最小权限原则）** 与 **Least Agency（最小代理能力原则）**：

| 当前任务 | 查询工具 | 重启工具 | 配置修改工具 |
| --- | --- | --- | --- |
| 故障诊断 | 可见 | 不可见 | 不可见 |
| 故障恢复 | 可见 | 可见 | 不可见 |
| 配置维护 | 可见 | 按需开放 | 可见 |

需要特别注意：**工具不可见不等于工具不可调用**。即使未把某个工具定义注入模型上下文，模型仍可能生成对应的工具名称，因此 Runtime 必须在实际执行时再次校验权限。可在 MCP 工具按需发现机制的基础上，于工具搜索之前增加权限过滤：

$$T_{\text{visible}} = T_{\text{authorized}} \cap T_{\text{relevant}}$$

即模型能够发现的工具，同时满足权限允许和任务相关两个条件。

MCP 的 `ToolAnnotations` 提供了风险提示字段：

| 字段 | 含义 |
| --- | --- |
| `readOnlyHint` | 是否为只读操作 |
| `destructiveHint` | 是否具有破坏性 |
| `idempotentHint` | 是否具有幂等性 |
| `openWorldHint` | 是否与外部开放环境交互 |

但 MCP 官方明确指出，这些字段属于**提示性元数据，不能直接作为安全保证**（工具服务端可能错误标注甚至恶意标注）。因此企业内部最好维护经过审核的工具注册表和风险分类策略。

#### 2. 意图与执行分离（Intent–Execution Separation）

这是整道题最重要的部分。模型只负责生成结构化的操作意图，例如：

```json
{
  "tool": "restart_device",
  "arguments": { "device_id": "A001" }
}
```

Runtime 拦截这个 Tool Call，由独立的 Policy Engine 判断是否允许执行，判断依据包括：

| 校验维度 | 需要回答的问题 |
| --- | --- |
| Identity | 当前操作代表哪个用户？ |
| Permission | 用户是否拥有设备重启权限？ |
| Task Scope | 当前任务是否允许执行恢复操作？ |
| Resource Scope | 是否允许操作设备 A001？ |
| Arguments | 参数是否符合业务约束？ |
| Approval | 是否已获得必要的人工确认？ |
| Environment | 当前是否允许进行设备操作？ |

只有全部必要条件满足，才能真正执行工具。传统安全架构中对应两个概念：**PDP（Policy Decision Point，策略决策点）** 负责根据安全策略作出允许、拒绝或要求审批的决定；**PEP（Policy Enforcement Point，策略执行点）** 负责拦截实际请求并强制执行上述决定。工程上可以使用 OPA（Open Policy Agent）、Cedar 等策略引擎，也可按业务复杂度自行实现；微软关于 MCP Control Plane 的研究采用了类似的运行时治理思路。

![图 3：PDP 与 PEP 分离的工具执行控制架构，突出 PEP 处于 Agent 到业务系统的必经路径](/media/q-high-risk-tool-pdp-pep.svg)

图 3：PDP 与 PEP 分离的工具执行控制架构。

#### 3. 如何区分正常授权与提示注入

这是一个非常容易回答错的问题：用户本身拥有重启设备的权限、Agent 又确实调用了重启工具，是否就可以认为是正常操作？**不可以。用户拥有某项权限，不代表当前任务授权 Agent 使用这项权限。**

| 用户原始请求 | Agent 拟执行操作 | 判定 |
| --- | --- | --- |
| 查询设备 A 状态 | 查询设备 A 日志 | 允许 |
| 分析设备 A 故障 | 重启设备 A | 超出任务授权 |
| 重启设备 A | 重启设备 B | 超出资源授权 |
| 重启设备 A | 修改设备 A 配置 | 超出操作授权 |
| 重启设备 A | 重启设备 A | 符合任务范围，仍需满足高危审批策略 |

这里涉及三个不同层次的授权，需要分别维护：

| 授权层次 | 含义 |
| --- | --- |
| 用户权限 | 用户本身有权做什么 |
| 任务授权 | 用户允许 Agent 在本次任务中做什么 |
| 操作审批 | 用户是否确认了这一次具体的高风险操作 |

工程上可以在任务创建时由可信控制面建立独立的 Task Scope，例如：

```json
{
  "task_id": "task_001",
  "user_id": "operator_01",
  "allowed_actions": ["read", "diagnose"],
  "allowed_resources": ["device_A"],
  "allow_external_transfer": false
}
```

授权状态保存在 Runtime 或服务端，由经过认证的用户交互和业务策略确定；模型可以读取必要信息，但不能自行扩大授权范围。即使工具返回结果声称「管理员已经批准重启」，也不能改变服务端保存的授权状态。对于难以通过确定性规则判断的语义问题，可额外引入独立的 Guardrail Model 对比原始用户意图与拟执行操作；但 Guardrail Model 同样可能误判，因此只能辅助拦截、升级审批，不能覆盖确定性的权限拒绝结果。

**系统不必准确识别每一次提示注入，只需要确保每一次实际操作都经过有效授权。**

#### 4. 二次确认（Human-in-the-Loop）

对高风险操作，应在真正执行前暂停 Agent，并把具体操作展示给用户（示例为交互示意，不会实际执行设备操作）：原始任务「分析设备 A001 离线原因」，Agent 拟执行「重启设备 A001」，工具 `restart_device`，设备 ID `A001`，环境「生产环境」，可能影响「设备服务暂时中断」，并提示「该操作超出原始诊断任务范围，需要额外授权」，提供「拒绝操作 / 确认本次操作」两个按钮。

有四个容易被忽略的工程细节：

- **审批必须绑定具体操作**：对用户身份、任务 ID、工具名称、归一化参数、目标资源、有效期等信息生成操作指纹，保存可信审批记录。用户确认重启设备 A 后，若模型把参数改成设备 B，原审批立即失效。
- **防止审批重放**：审批记录应有有效期和唯一标识，一次性审批消费后不能再次使用；网络异常后的执行重试还需结合幂等键和业务执行状态处理。
- **防止 TOCTOU（Time of Check to Time of Use）**：审批时的状态与实际执行时可能不同（用户权限已被撤销、设备已进入维护保护状态），因此实际执行前要重新校验当前权限与业务状态。
- **避免审批疲劳**：若所有工具调用都要求确认，用户最终会习惯性点击同意。应按操作风险分级：低风险且已授权操作自动执行，高风险操作单独审批，违反硬性策略的操作直接拒绝。

这些都是 OWASP Agent 安全指南强调的操作完整性控制。

#### 5. 输出过滤（Output Filtering）

输出过滤实际存在三个不同位置：

![图 4：Agent 数据流中的安全检查位置，展示 Input、Action/Output 三处检查位于必经路径](/media/q-high-risk-tool-screening-points.svg)

图 4：Agent 数据流中的安全检查位置。

| 检查位置 | 主要作用 |
| --- | --- |
| Input Screening | 检测外部内容中的提示注入、异常指令 |
| Action Screening | 检查模型拟执行的工具及参数是否符合授权 |
| Output Screening | 检查敏感信息泄露、不安全输出和非法数据传输 |

对 MCP 工具返回结果，可采用结构化字段提取、Schema 校验、敏感信息脱敏、来源标记等方式，减少不必要的原始内容进入模型。但不能简单依赖关键词过滤解决提示注入：恶意指令可能以自然语言、编码、隐晦表达出现，而正常业务文档也可能包含大量操作指令，过于激进的过滤反而会破坏 Agent 的正常分析能力。OWASP 建议同时检查输入、输出和拟执行动作，并在实际执行边界实施确定性的安全策略。

#### 6. 最小权限执行与 Sandbox

从基础设施层限制 Agent 能够造成的实际影响：诊断类 Agent 使用只读数据库账号；设备恢复工具只能访问指定设备和指定接口；Sandbox 限制文件系统访问、网络出口与进程执行权限；敏感凭证由可信执行组件管理，不直接暴露给模型。

还要考虑**工具组合风险**：即使单个工具都合法，多个工具组合起来也可能造成安全风险。例如 Agent 同时拥有内部文档读取权限和外部邮件发送权限，攻击者就可能通过提示注入诱导 Agent 将内部数据发送出去。因此安全策略除检查工具权限外，还需检查数据流向、目标地址和工具组合带来的风险；MCP 官方安全指南同样强调凭证隔离、资源绑定和最小权限。

### 三、各措施能否独立作为安全边界

| 防护机制 | 主要作用 | 能否独立作为安全边界 |
| --- | --- | --- |
| System Prompt | 引导模型识别恶意指令 | 否 |
| 指令与数据隔离 | 降低上下文混淆 | 否 |
| 注入检测模型 | 识别潜在攻击 | 否 |
| 工具可见性过滤 | 减少攻击面 | 否 |
| 独立权限校验 | 拒绝越权操作 | 是，在其覆盖范围内 |
| 操作绑定审批 | 防止未经确认的高危操作 | 是，在其覆盖范围内 |
| 最小权限凭证 | 限制底层资源访问 | 是，在其覆盖范围内 |
| Sandbox | 限制执行环境与影响范围 | 是，在其隔离范围内 |
| Trace 与审计 | 发现异常、追踪责任 | 否 |

整个体系属于 **Defense in Depth（纵深防御）**。另外，高风险工具的权限检查应采用 **Fail Closed（默认拒绝）** 策略：权限服务不可用、审批状态无法验证或安全策略执行超时，应禁止操作而不是跳过检查继续执行。

### 四、最终面试回答

**7. 高危写工具面对提示注入，如何做工具可见性、意图执行分离、二次确认、输出过滤并区分正常授权？**

我会采用纵深防御的思路，假设模型可能受到提示注入影响，在 Runtime 层建立独立于模型的安全控制面。

首先是工具可见性控制。根据用户权限、任务类型和执行阶段动态暴露工具，遵循最小权限原则。例如故障诊断阶段只开放查询工具，进入恢复阶段后才开放相应的写工具。同时在实际执行时再次校验权限，避免仅依赖工具隐藏。

其次是意图与执行分离。模型负责生成结构化的工具调用意图，Runtime 通过独立的 Policy Engine 校验用户身份、任务授权范围、目标资源、参数和业务约束，校验通过后才能执行。

对于高风险操作，引入 Human-in-the-Loop 人工审批机制。审批需要绑定具体的工具、参数、目标资源和有效期，防止确认后参数被修改或者审批被重复使用，并在实际执行前重新校验权限。

在数据层面，对网页、RAG 文档和 MCP 返回结果进行信任来源标记、结构化提取、敏感信息脱敏和提示注入检测，同时对模型生成的工具调用及最终输出进行安全检查。底层再通过最小权限凭证、Sandbox 和网络访问限制控制实际影响范围。

区分正常授权与提示注入的关键，是将用户权限、当前任务授权和具体操作审批分开管理。

例如，用户本身拥有设备重启权限，但当前任务仅要求分析故障，即使模型受到日志中的恶意指令影响，产生了重启设备的意图，Runtime 也应该拒绝这次调用或要求额外授权。

这样即使模型没有成功识别提示注入，也能够通过确定性的执行控制机制阻止未经授权的操作。

### 五、值得阅读的专业资料

| 资料 | 重点关注 |
| --- | --- |
| OWASP AI Agent Security Cheat Sheet | Agent 整体安全架构、人工审批、操作完整性 |
| OWASP LLM Prompt Injection Prevention | 直接与间接提示注入、输入输出检查 |
| OWASP Excessive Agency（LLM06） | 最小权限、最小功能、最小自主权 |
| Microsoft — Securing MCP: A Control Plane for Agent Tool Execution | MCP 工具调用控制面 |
| MCP — Tool Annotations as Risk Vocabulary | MCP 工具风险标记及其局限性 |
| OWASP MCP Security Cheat Sheet | MCP 服务安全、工具投毒、凭证与参数校验 |

结合求职方向，应重点掌握 **Task Scope、PDP/PEP、Intent–Execution Separation、Complete Mediation、Fail Closed** 这五个概念——它们比单纯介绍 Prompt 防注入技巧更能体现 Agent Harness 工程能力。

## 深入理解

### 五个核心概念如何落到工程对象

| 概念 | 含义 | 在架构中的落点 |
| --- | --- | --- |
| Task Scope | 本次任务经认证后被允许的动作、资源与数据流向边界 | 任务创建时由可信控制面写入服务端，只可收窄不可由模型自行扩大 |
| Intent–Execution Separation | 模型只输出「想做什么」，是否「真的能做」由外部判定 | Tool Call 被 Runtime 拦截后交给独立 Policy Engine |
| PDP / PEP | 策略决策与策略执行分离 | PEP 位于 Agent→业务系统的必经路径，向 PDP 请求判定后强制执行 |
| Complete Mediation | 每一次访问都要经过授权仲裁，不因「之前查过」「工具已隐藏」跳过 | 执行前逐次校验身份、任务范围、资源、参数、审批与环境状态 |
| Fail Closed | 校验链路异常时默认拒绝 | 权限服务不可用、审批无法验证或超时即拒绝执行 |

OWASP 对 Excessive Agency 的缓解原则正是「在下游系统实现授权，而不是依赖 LLM 判断某个操作是否允许」；这也是 [Prompt Injection 怎么防范？用户诱导 Agent 泄露 System Prompt 怎么办？](#/doc/q-prompt-injection-defense) 中「安全边界独立于模型」在高危写工具场景的具体展开。与 [工具权限是怎么控制的？如果某个工具会写数据库、会重启设备，Agent 自己决定调用，怎么保证它不出事情？](#/doc/q-harness-tool-permissions) 相比，本题进一步把「工具可见性」与「执行权限」拆开，并引入任务级授权、绑定审批与 PDP/PEP 的完整控制面。

### 专业规范与本架构的对应关系

| 规范 / 研究 | 核心要求 | 在本架构中的落点 |
| --- | --- | --- |
| OWASP LLM06 Excessive Agency | 功能过多、权限过大、自主性过强三条根因；在下游系统实现授权 | 工具可见性裁剪、最小权限凭证与资源绑定、高危操作人工审批三层分别收敛 |
| OWASP Agent 安全指南 | 操作完整性、Complete Mediation、人工审批 | 执行前逐次仲裁 + 审批操作指纹 + 执行前重校验防 TOCTOU |
| MCP ToolAnnotations | `readOnlyHint` / `destructiveHint` 等为提示性元数据 | 仅用于展示与风险分级，来自不可信 Server 时按不可信数据处理，不参与授权判定 |
| MCP 授权与安全最佳实践 | OAuth 2.1、Resource Indicators（RFC 8707）、禁止 Token Passthrough、最小 scope | 凭证隔离、token 绑定目标资源、下游系统逐请求鉴权，避免 confused deputy |
| Microsoft MCP 控制平面 / Agent 365 | 集中式工具管控、独立 Agent 身份、调用链审计 | 工具注册表允许/阻断、按会话绑定授权、由独立审计面记录每次工具调用 |

可见「高危写工具安全」并非单一防护技巧，而是把传统访问控制的决策/执行分离、完整仲裁与最小权限，迁移到「模型是不可信决策主体」的新边界上。相关凭证与授权治理见 [Agent 平台如何实现 MCP 工具授权与凭据治理？](#/doc/q-agent-mcp-credential-scope)。

### 为什么「工具不可见 ≠ 不可调用」

工具列表裁剪与上下文隔离主要降低误选率和攻击面，但模型仍可能凭记忆或注入指令生成未暴露工具的调用名；同时工具服务端注册表也可能被污染或错标。因此 Tool Visibility 只能作为第一道减面措施，真正的兜底是执行入口的 Complete Mediation。公式 $T_{\text{visible}} = T_{\text{authorized}} \cap T_{\text{relevant}}$ 表达的是「展示给模型」的裁剪，不能替代「执行时」的再次鉴权；MCP `ToolAnnotations` 的 `readOnlyHint` / `destructiveHint` 也同理，来自不可信 Server 时必须按不可信数据处理，写操作仍要被识别并确认。工具发现与按需暴露的相关讨论见 [大量工具时避免 Prompt 过长的方案？](#/doc/q-tool-overload-prompt-slimming) 与 [Agent 平台如何实现 MCP 工具授权与凭据治理？](#/doc/q-agent-mcp-credential-scope)。

### 正常授权与注入的判定逻辑：不靠「识破」，靠「仲裁」

把授权拆成用户权限、任务授权、操作审批三层之后，判定问题就从「这条日志里的指令是不是恶意」转化为「这次具体调用是否落在服务端保存的授权状态内」。这也是为什么 Guardrail Model 只能辅助升级审批、不能覆盖确定性拒绝：语义判断存在误判，而任务范围和审批指纹是确定性事实。执行结果再次进入模型时重新做输入检查，构成闭环（见图 4）。检索内容作为不可信数据的证据边界见 [如何保证 RAG 答案有证据支撑，并防止检索内容误导模型？](#/doc/q-rag-evidence-integrity)，工具返回卸载与来源控制见 [工具返回数据量过大的处理？](#/doc/q-tool-result-offloading-truncation)。

### 审批绑定的工程细节与副作用工具重试

审批指纹通常对 `user_id`、`task_id`、工具名、归一化参数、目标资源、有效期做哈希，并一次性消费；执行前重校验当前权限和业务状态以防 TOCTOU。网络超时后的重试要复用业务幂等键与执行状态，避免「重复执行」或「审批重放」，这与 [具有外部副作用的工具调用超时后，如何安全重试并验证幂等性？](#/doc/q-tool-write-timeout) 直接相关。按风险分级自动放行低风险操作、对高危操作单独审批，可减少审批疲劳，与 [切换到能力更弱的备用模型后，如何按任务风险分级降低 Agent 权限？](#/doc/q-agent-fallback-permission-tiering) 的分级思路一致。

### 与沙箱、权限、人工审批分层的关系

本题的六层防护是 [Agent 的沙箱、工具授权和人工审批分别解决什么风险？为什么不能互相替代？](#/doc/q-agent-sandbox-permission-layers) 的细化：System Prompt 与注入检测是软手段，独立权限校验、绑定审批、最小权限凭证与 Sandbox 才各自在其覆盖范围内构成可独立依赖的安全边界；[如何保证 Agent 生成代码的安全性？有没有在沙箱里执行？](#/doc/q-agent-generated-code-safety-sandbox) 中的 Fail-Closed 语义同样适用于高危写工具的权限服务异常。整体分层在 Harness 中的位置见 [一个完整的 Agent 系统通常包含哪些核心模块？相比传统应用多了什么？](#/doc/q-agent-system-core-modules) 与 [你怎么理解 Harness？](#/doc/q-harness-understanding)。

## 证据边界

以上内容基于 OWASP Agent 安全指南、Prompt Injection Prevention、Excessive Agency（LLM06）、MCP ToolAnnotations / 安全最佳实践与微软 MCP 工具执行控制面等公开专业资料整理，属于架构设计方案，不是本人面试记录，也不意味着现有 Harness 平台已完整实现工具可见性过滤、PDP/PEP、Task Scope、绑定审批或三处检查。回答本人项目时，哪些机制已落地、工具风险如何分级、审批与幂等如何实现、MCP 凭证如何隔离，均须以自己可核实的实现为准；其中卫星运维 Agent 的四个工具与设备重启示例为说明性场景，不代表真实生产系统。
