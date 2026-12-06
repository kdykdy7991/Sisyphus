{"id": "agent-skill", "title": "Agent Skill：按需加载的能力包、编写约束与评测闭环", "type": "knowledge", "category": "Agent 工程", "date": "2026-12-05", "updatedAt": "2026-12-05T23:58:00.000Z", "summary": "从 Skill 的定位与边界、三层渐进式披露机制，讲到 description 触发、自由度控制、引用组织、评测迭代、模型分级、生命周期与权限边界，并解析官方 code-review 插件案例。", "tags": ["Agent Skill", "渐进式披露", "上下文工程", "评测", "MCP"], "related": ["q-agent-skill-boundaries", "q-agent-skill-description-trigger", "q-agent-skill-progressive-disclosure", "q-agent-skill-eval-loop", "q-agent-skill-cost-model-tiering", "q-agent-skill-lifecycle", "q-agent-skill-project-practice"], "source": "用户提供的《3 SKILL》章节截图（14 张）；补充 Anthropic 工程博客与 news、agentskills.io 规范、claude-plugins-official 的 code-review README 与命令源码、Claude Platform 工具上下文管理文档", "factStatus": "机制与字段约束来自官方文档与源码，已标注核验日期；材料中的错误与版本差异已在正文更正；code-review 为官方插件案例，非个人项目经历；项目关联仅引用既有项目档案中已记录的 Skills 设计"}

## 导读

**学习主线：Skill 的价值不在「把提示词写长」，而在「把一类任务的做法做成可被发现、按需加载、可评测、可退休的资产」。**

面向 Agent 应用开发、Harness 与 AI 平台工程师。全文按「是什么 → 怎么加载 → 怎么写对 → 怎么测 → 怎么省 → 怎么退役 → 边界」的顺序展开。

阅读前需要明确的三个前提：

1. **Skill 是文件，不是能力。** 装一个 Skill 不等于获得外部系统的访问权，也不等于模型一定会在正确的时机使用它。触发靠 `description`，效果靠评测，这两件事都没有捷径。
2. **渐进式披露是整个设计的核心。** 元数据常驻、正文命中才加载、资源按需读取——这个三层结构决定了 Skill 的成本模型，也决定了「正文该写什么、引用该放什么」。
3. **官方最佳实践在持续演进。** 本专题核验日期为 2026-12-05，涉及具体字段、阈值和插件流程时均标注适用条件；材料中与当前官方实现不一致的部分已在正文更正，不要直接照抄旧描述。

材料来源与性质：用户提供的 14 张截图是一份第三方整理稿，其中 Q1、Q2 的 code-review 经历属于**材料作者本人**，不是本项目经历。本专题把 code-review 作为**官方插件案例**解析，项目关联部分只引用既有项目档案中已记录的 Skills 设计，不把他人经历写成本人实践。

## 第一章 Skill 是什么：定位与边界

### 1.1 最小形态：一个目录加一份 SKILL.md

一个 Skill 就是一个目录，至少包含一份 `SKILL.md`：

```text
skill-name/
├── SKILL.md          # 必需：YAML frontmatter + Markdown 指令
├── scripts/          # 可选：可执行代码（Python / Bash / JS 等）
├── references/       # 可选：按需读入上下文的文档
└── assets/           # 可选：用于产出物的模板、图片、字体、数据文件
```

`SKILL.md` 必须以 YAML frontmatter 开头，后接 Markdown 正文：

```yaml
---
name: pdf-processing
description: Extracts text and tables from PDF files, fills PDF forms, and merges multiple PDFs. Use when working with PDF documents or when the user mentions PDFs, forms, or document extraction.
---

# PDF Processing

1. Extract text with pdfplumber (see references/REFERENCE.md for all methods).
2. For form filling, read references/FORMS.md — only when the task involves forms.
3. Validate the output with scripts/validate.py before returning.
```

frontmatter 字段约束（agentskills.io 规范）：

| 字段 | 必需 | 约束 |
| --- | --- | --- |
| `name` | 是 | 1–64 字符；仅小写字母、数字、连字符；不能以连字符开头或结尾；不能出现连续连字符；**必须与父目录名一致** |
| `description` | 是 | 1–1024 字符；非空；需同时说明「做什么」和「何时使用」，并包含帮助模型识别任务的具体关键词 |
| `license` | 否 | 许可证名称或随附许可证文件的引用 |
| `compatibility` | 否 | ≤500 字符；环境要求（目标产品、系统包、网络访问等） |
| `metadata` | 否 | 字符串键值映射，供客户端存放规范未定义的属性 |
| `allowed-tools` | 否 | 空格分隔的预批准工具列表，**规范标注为实验性**，各实现支持程度不同 |

命名反例：`PDF-Processing`（大写）、`-pdf`（连字符开头）、`pdf--processing`（连续连字符）都是无效的。描述反例：`Helps with PDFs.`——过于模糊，模型无法据此判断何时触发。

![官方 PDF Skill 的 SKILL.md 结构](/media/official/02-skillmd-anatomy.jpg)

> 图：官方 PDF Skill 的 `SKILL.md` 真实结构——YAML frontmatter 只有 `name` 与 `description`，正文的 `## Overview` 里用相对路径点名 `./reference.md` 与 `./forms.md`。出处：[Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)，2025-10-16；本地存档 `images/official/02-skillmd-anatomy.jpg`，核验日期 2026-12-05。

### 1.2 它解决什么问题：程序性知识与组织上下文

模型知道怎么解析 PDF，但不知道这家公司的表单怎么填；会做财务分析，但不知道团队的对账顺序与例外规则。这类知识有两个特征：**它是程序性的**（步骤、顺序、判断标准），**它是组织特有的**（口径、模板、偏好）。

这类知识不适合写进权重——更新成本太高；也不适合全量塞进系统提示——会挤占上下文窗口并稀释关键指令。Skill 的定位就是把它放在模型之外、做成可版本化的目录，让通用 Agent 按需特化。Anthropic 的类比是「给新同事的入职指引」：与其为每个用例定制一个 Agent，不如把专家知识封装成可组合的能力。

由此得到三个属性：

- **可组合**：多个 Skill 可以叠加，模型自行判断需要哪些。
- **可移植**：同一格式在 Claude 应用、Claude Code 与 API 之间通用；开放标准发布后被 30 余款编码 Agent 采纳。
- **按需加载**：只在相关时载入，保持运行效率。

Skill 目录可以放进 Git 仓库，团队约定随代码一起版本化。这一点是它相对「一段贴在系统提示里的段落」的本质区别：后者可复用但不可发现、不可版本化、不可按需加载。

### 1.3 三组边界：Prompt、MCP、Tool 与确定性工作流

**Skill vs Prompt。** Prompt 是一次性对话内容，需要自己保存、复制粘贴，模型不知道什么时候该用哪一段，而且要全量占住上下文。Skill 把提示词工程化封装成目录：可被自动发现、按需加载、可版本管理、易协作共享。结论不是「Skill 是更复杂的提示词」，而是**把复杂提示词变成有结构、可复用、可自动调用的模块**。

**Skill vs MCP。** Anthropic 的表述是「MCP connects Claude to data, Skills teach Claude what to do with data」。MCP 是独立运行的程序，提供标准化、可复用的工具箱；Skill 是文档，是带目录的说明书。二者互补而非替代：

| 维度 | Agent Skill | MCP |
| --- | --- | --- |
| 核心问题 | 这类任务应该怎么做 | 外部能力如何标准化接入 |
| 载体 | Markdown 文件 + 可选脚本与资源 | 软件包（Server、Tools、Resources、Prompts） |
| 执行方式 | 模型读取指令后调用已有工具或脚本 | Client 按协议请求 Server 执行 |
| 复用对象 | 任务方法与知识资产 | 外部服务能力与接口 |
| 权限 | 不授予任何新权限 | 由 Server 侧认证与授权决定 |

工程上的两个具体做法：在 MCP Server 文档中附上对应 Skill 的链接，让模型知道这个 Server 该怎么用、遇到问题怎么排查；用 Skill 编排多个 MCP Server 的工作流。**装了 Skill 不会建立连接，写了 Skill 也不会获得数据访问能力。**

**Skill vs Tool / 确定性工作流。** 严格固定的计算、权限校验、必须按顺序执行且不允许跳步的控制流，应直接由程序实现，而不是写进 Skill 让模型「遵守」。判断标准是：这件事的正确性是否依赖模型的理解？如果依赖，就留在 Skill 里；如果不依赖，就交给代码、Hook、CI 或工作流引擎。Skill 指令也**不能自动扩大工具权限**——权限边界由 Harness 和宿主环境决定。

### 1.4 开放标准与平台扩展字段

这里有一个容易混淆的点：**开放标准只有两个必需字段，而各宿主平台在此之上扩展了自己的字段。**

agentskills.io 规范定义的是 `name`、`description`（必需）与 `license`、`compatibility`、`metadata`、`allowed-tools`（可选）。Claude Code 额外支持的字段包括：

| 字段 | 作用 |
| --- | --- |
| `disable-model-invocation: true` | 只有用户能通过 `/skill-name` 触发，模型不会自动加载；同时阻止该 Skill 被预加载进子代理 |
| `user-invocable: false` | 从 `/` 菜单隐藏，只有模型能自动触发；适合背景知识类 Skill |
| `allowed-tools` | Skill 激活期间可免提示使用的工具。**这是预批准，不是限制**——其他工具仍可调用 |
| `disallowed-tools` | Skill 激活期间从可用工具池移除的工具，限制在下一条消息时自动解除 |
| `model` | 指定该 Skill 使用的模型 |
| `context: fork` + `agent` | 在隔离子代理中运行，避免污染主对话上下文 |
| `argument-hint` / `arguments` / `when_to_use` | 补全提示、具名参数、补充触发场景（与 `description` 合并后共享 1536 字符上限，超出截断） |
| `hooks` | Skill 作用域内的生命周期钩子 |

两个必须记住的陷阱：`disable-model-invocation: true` 与 `user-invocable: false` 同时设置会让 Skill 完全不可达；`allowed-tools` 不能当作安全边界使用，真正的限制要靠 `disallowed-tools` 或 Harness 层的授权。

由于 Claude Code 2.1.3 起 Skills 与 Commands 已统一（`.claude/commands/` 合并入 `.claude/skills/`，旧路径仍向后兼容），「命令」与「Skill」在实现层面是同一套机制，区别只在调用方式：前者用 `disable-model-invocation: true` 限定为手动触发。该版本信息来自第三方整理，核验日期 2026-12-05。

### 1.5 演进时间线与版本敏感点

| 时间 | 事件 | 对实践的影响 |
| --- | --- | --- |
| 2025-10-16 | Anthropic 发布 Agent Skills（产品 + 工程博客） | 确立目录 + `SKILL.md` + 渐进式披露的基本形态 |
| 2025-12-18 | 发布为跨平台开放标准（agentskills.io），并加入组织级管理与合作伙伴 Skill 目录 | 同一份 Skill 可在多款 Agent 产品间移植 |
| 2026-03-03 | 发布《Improving skill-creator: Test, measure, and refine Agent Skills》 | skill-creator 开始支持编写 eval、benchmark 模式、多 Agent 并行评测、comparator agent 盲评与 description 优化建议 |

**版本敏感点：** 「官方没有内置评测工具，只能自建」这一说法在 2026-03 之前成立；此后 skill-creator 已内置 eval 编写与基准能力（详见第七章）。引用旧材料时必须标注时间。

## 第二章 目录结构与渐进式披露

### 2.1 三层加载与上下文成本

![Skill 渐进式披露：三层加载与上下文占用](/media/skill-progressive-disclosure.svg)

> 配图说明：上图自绘，表达「目录里的三层内容 → 实际进入上下文的范围」这一对应关系。官方另有一张三层数值表（列为 Level / File / Context Window / # Tokens，取值约 100、<5k、unlimited），因信息与下方表格重复，未插入正文；该图未同步到站点，存档于专题交付目录。

渐进式披露是让 Skill 既能承载大量知识、又不压垮上下文的核心机制。三层分别是：

| 层级 | 内容 | 加载时机 | 规模建议 |
| --- | --- | --- | --- |
| L1 元数据 | `name` + `description` | 启动时预加载进 system prompt，**始终在上下文** | 约 100 tokens / skill |
| L2 指令层 | `SKILL.md` 正文 | Skill 被触发后整篇读入 | 建议 < 5000 words（约 500 行以内） |
| L3 资源层 | `scripts/` `references/` `assets/` | 按需读取 | 不受上下文窗口限制 |

关键的成本结构：**常驻成本只有 L1**。未被触发的 Skill，其正文与资源对上下文的占用为 0。因此 Skill 数量可以持续增加，而上下文开销只随元数据线性增长。

这也解释了两个设计约束的来源：

- `description` 必须写在 frontmatter 而不能写在正文。正文在触发之后才加载，写在正文里的「什么时候用我」对模型的触发判断毫无作用。
- L3 的规模可以远超上下文窗口，因为脚本可以在不读入上下文的情况下执行。

### 2.2 一次触发的完整链路

![一次 Skill 触发的完整链路](/media/skill-runtime-sequence.svg)

以 Anthropic 工程博客中的 PDF skill 为例，一次触发的实际序列是：

1. 上下文窗口初始只有核心 system prompt、全部已安装 Skill 的元数据，以及用户消息。
2. 模型判断某个 Skill 与当前任务相关，通过工具调用读取 `pdf/SKILL.md` 的完整内容。
3. 模型根据正文中的指引，选择性读取随附文件（例如只在需要填表单时读 `forms.md`）。
4. 加载完所需指令后，模型继续执行用户任务。

需要纠正材料中一个常见误解：**读取动作不是宿主「主动喂给」模型，而是模型发起工具调用、宿主执行。** 宿主负责的是启动时预注入元数据、提供文件与代码执行环境、以及权限与沙箱控制。具体实现随宿主而异，但「加载时机由模型决定」这一点是渐进式披露的本质。

![官方原版的触发加载序列](/media/official/05-context-window-trigger.jpg)

> 图：官方原版的上下文窗口变化序列，与上方自绘时序图互补——自绘图表达「用户 / 宿主 / 模型」三方职责分工，本图给出真实调用细节：初始上下文含 system prompt 与各 Skill 的元数据片段，模型触发 PDF Skill 时执行 `Bash("cat /mnt/skills/pdf/SKILL.md")`，随后按需执行 `Bash("cat /mnt/skills/pdf/forms.md")`。出处：[Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)，2025-10-16；本地存档 `images/official/05-context-window-trigger.jpg`，核验日期 2026-12-05。

### 2.3 三条硬约束：500 行、一层引用、100 行加目录

这三条来自 Anthropic 的 skill-creator 最佳实践，是写 Skill 时最常被违反、也最容易在面试中被追问的细节。

**正文控制在 500 行以内。** 接近上限就拆分。拆分时必须在 `SKILL.md` 中显式引用，并说明**什么时候该读**——例如「当 API 返回非 200 状态码时，读取 `references/api-errors.md`」。笼统地写「详见 references/」等于没有引用，模型不会知道该在什么条件下打开它。

**引用只保持一层深。** 所有引用文件都从 `SKILL.md` 直接链接，不要在 `references/a.md` 里再链向 `references/b.md`。链式引用会让模型在层级中迷失，实践中表现为「只预览了开头就走」。

**超过 100 行的引用文件在顶部加目录。** 原因是模型在决定是否深入读取前，往往只预览文件开头。没有目录的长文件，模型看不到全貌，容易漏掉后半部分的关键约束。

三种常用的拆分模式：

```text
# 模式 1：高层指南 + 引用（按能力拆分）
pdf-skill/
├── SKILL.md            # 快速开始 + 指向各能力
└── references/
    ├── FORMS.md        # 表单填写完整指南
    ├── REFERENCE.md    # 全部 API 方法
    └── EXAMPLES.md     # 常见模式

# 模式 2：按领域拆分（避免加载无关领域）
bigquery-skill/
├── SKILL.md            # 概览与导航
└── reference/
    ├── finance.md      # 收入、计费指标
    ├── sales.md        # 商机、管道
    └── product.md      # API 用法、功能

# 模式 3：条件细节（基础内容 + 进阶链接）
docx-skill/
├── SKILL.md            # 创建文档；简单编辑直接改 XML
└── references/
    ├── REDLINING.md    # 需要修订留痕时
    └── OOXML.md        # 需要 OOXML 细节时
```

模式选择原则：**当一个 Skill 支持多种变体、框架或选项时，`SKILL.md` 只保留核心流程与选择依据，把变体专属的细节（模式、示例、配置）移进独立引用文件。** 用户问销售指标时，模型只读 `sales.md`。

![官方原版的引用组织方式](/media/official/03-bundled-content.jpg)

> 图：官方原版示范了「引用只保持一层深 + 写明读取条件」——`pdf/SKILL.md` 正文用 `./reference.md` 与 `./forms.md` 两个相对路径直接指向随附文件，并在句子里说明各自的使用时机（进阶特性看 reference，填表单看 forms）。出处：[Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)，2025-10-16；本地存档 `images/official/03-bundled-content.jpg`，核验日期 2026-12-05。

### 2.4 脚本为什么是省上下文的手段

Skill 可以携带可执行代码，模型按需把它当工具调用。价值有两层：

- **效率**：用 token 生成来排序一个列表，远不如直接运行排序算法便宜。
- **确定性**：许多应用需要只有代码才能提供的确定性。代码是确定性的，因此这类工作流可复现。

关键机制是：**脚本可以在不读入上下文的情况下执行，模型只拿到输出。** 官方 PDF skill 里有一个预写好的 Python 脚本读取 PDF 并提取全部表单字段，模型运行它时既不需要把脚本读进上下文，也不需要把整个 PDF 读进上下文。

![官方原版的脚本打包方式](/media/official/06-code-execution.jpg)

> 图：官方原版示范了「文档引用脚本、脚本独立执行」的分工——左侧 `pdf/forms.md` 只写明何时运行哪条命令（`python scripts/check_fillable_fields <file.pdf>`、`python scripts/extract_form_field_info.py`），右侧是 `pdf/extract_fields.py` 的实现，含参数校验与 Usage 提示。模型执行脚本时不把脚本读入上下文，只取回结果。出处：[Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)，2025-10-16；本地存档 `images/official/06-code-execution.jpg`，核验日期 2026-12-05。

工程上的分工原则：把脆弱、重复、必须一致的操作放进 `scripts/`（写成小而单一用途的 CLI，处理好错误和边界情况），把需要模型判断的部分留在正文。不要在 `scripts/` 里塞库代码——长期维护的库代码属于仓库的标准 CLI 目录。

`assets/` 与 `references/` 的区别同样值得记住：`references/` 是**要读进上下文**的文档；`assets/` 是**用在产出物里**的文件（模板、品牌素材、字体、样板代码），不需要读进上下文。

### 2.5 不该放进 Skill 的东西

- **面向人的文档**：`README.md`、`INSTALLATION_GUIDE.md`、`QUICK_REFERENCE.md`、`CHANGELOG.md`。Skill 只应包含支撑其功能的必要文件，创建过程的说明、测试流程、用户文档都不属于它。额外文档只会增加混乱。
- **模型已经知道的内容**：默认假设模型本身有能力，只补充它不具备的信息。对每一段内容问一句「模型真的需要这段解释吗？它值得它的 token 成本吗？」
- **与 `CLAUDE.md` 重复的内容**：既浪费上下文，又可能产生冲突。
- **工具凭据**：放进 Skill 文本等于把密钥送进模型历史、日志乃至输出。
- **时效性信息**：会过期的内容应集中放在带标注的「旧模式」区块，而不是散落正文。

### 2.6 与本专题面试题的对应

- Skill 与 Prompt、Tool、确定性工作流的边界题见 [什么样的能力适合封装为 Agent Skill](#/doc/q-agent-skill-boundaries)。
- description 写法与触发精度见 [为什么 Skill 该触发时不触发、不该触发时乱触发](#/doc/q-agent-skill-description-trigger)。
- 三层加载、引用组织与正文膨胀见 [Skill 的渐进式披露是怎么工作的](#/doc/q-agent-skill-progressive-disclosure)。

## 第三章 description 与触发

### 3.1 description 是唯一触发器

启动时宿主把每个已安装 Skill 的 `name` 和 `description` 预加载进 system prompt，**正文、`references/`、`scripts/` 在触发之前对模型完全不可见**。这带来两个直接推论：

1. 所有「何时使用」的信息必须写在 frontmatter。写在正文里的「When to Use This Skill」章节对触发判断毫无作用——正文在触发之后才加载。
2. `description` 的 token 成本是常驻的。每个会话都要为全部已安装 Skill 的描述付费，因此描述要密度优先：用更少的词覆盖更多触发模式，不要重复 `name`，不要解释什么是 Skill。

官方 skill-creator 对 `description` 的要求是：同时包含「这个 Skill 做什么」和「什么时候该用它」的具体触发条件/上下文，并且把所有 when-to-use 信息都放在这里。官方 `docx` skill 的示例描述值得照抄结构：

```yaml
description: Comprehensive document creation, editing, and analysis with support for tracked changes, comments, formatting preservation, and text extraction. Use when an agent needs to work with professional documents (.docx files) for: (1) Creating new documents, (2) Modifying or editing content, (3) Working with tracked changes, (4) Adding comments, or any other document tasks
```

结构是「能力清单 + Use when + 具体场景枚举」。注意它列举的是**场景**（创建、修改、留痕、加批注），不是**步骤**。

### 3.2 两种失败模式

![description 决定触发精度](/media/skill-description-trigger.svg)

| 模式 | 症状 | 根因 | 后果 | 处置 |
| --- | --- | --- | --- | --- |
| 漏触发 undertrigger | 该用时没用 | 描述太窄、缺少用户真实说法、触发关键词不足 | Skill 永远沉默，作者以为它在工作 | 补充原话短语、覆盖朴素说法、扩大场景枚举 |
| 误触发 overtrigger | 不该用时乱用 | 描述太宽、缺少负向边界、把相邻任务也吸进来 | 污染上下文、稀释其他指令、产出偏离 | 加负向触发；严重时改为手动触发 |

判断依据只有实测。**把 `description` 读一遍觉得「写得挺清楚」，不构成任何证据。**

### 3.3 写法规则：路由条件，不是说明书

社区在官方要求之上形成了几条共识（来自第三方整理，核验日期 2026-12-05）：

**第三人称是路由信号，不是风格偏好。** `Processes files` 读起来像一个待检验的条件；`I process files` 或 `You can process files` 读起来像一条执行指令。模型是把 `description` 当触发条件来评估的，人称会改变它的解读方式。

**触发短语必须是用户原话。** 路由匹配依赖字面 token，写用户真会打出的字，不要改写成名词短语：`create a hook` 能触发，`hook creation workflows` 可能不能。

**3–5 个触发短语起步。** 单短语描述漏检率高，多样化短语能覆盖同义表达空间。

**覆盖「不知道这个 Skill 存在」的用户。** 这类用户不会搜索 Skill 名字，只会用朴素语言描述问题。描述里要有这种说法。

**加负向触发。** 例如 `Don't use it for Vue, Svelte, or vanilla CSS projects.` 负向边界对压制 overtrigger 往往比缩窄正向描述更有效。

**不要在 `description` 里总结工作流。** 如果描述里已经写了步骤摘要，模型可能跳过正文直接「走捷径」，从而丢掉正文里的关键约束。

**长度上限要分两层看。** 开放规范限制 `description` 为 1–1024 字符；Claude Code 侧 `description` 与 `when_to_use` 合并后在 Skill 列表中最多截断至 1536 字符，因此重点词必须靠前。

好坏对比：

```yaml
# 差：模糊，几乎永不触发
description: Helps with projects.

# 差：总结了工作流，模型会跳过正文
description: Reads the diff, checks CLAUDE.md, scores issues 0-100, filters below 80, posts comments.

# 差：第一人称 + 没有触发条件
description: I can help you review code.

# 好：第三人称 + 能力 + 原话触发短语 + 负向边界
description: >-
  Reviews Python code for bugs, correctness, security and maintainability, and
  returns severity-rated findings with before/after fixes. Use when the user
  asks to "review this file", "check my changes", "find bugs in this PR", or
  wants verification that an implementation matches an active plan document.
  Don't use for formatting-only or lint-only requests.
```

补充两条实现细节：`description` 用 YAML 折叠标量 `>` 而不是 `|`，避免换行被保留成意外空白；frontmatter 里不要出现 XML 尖括号，可能导致解析问题。

### 3.4 触发测试怎么设计

官方检查清单里对应的一条是「Discovery tested：Skill 在预期的用户提示下会被激活」。具体怎么测，官方没有给出用例格式，社区实践（第三方来源）大致如下：

- **准备约 20 条评估 query，分「应该触发」和「不应该触发」两类。** 只有正向样本测不出 overtrigger。
- **query 要像真人说话**：带文件路径、带个人背景、口语化、有缩写和错别字。
- **长度混合，重点放在边界情况**，而不是显而易见的场景。
- **否定样本要有区分度。** 用「写个斐波那契函数」当 PDF Skill 的否定样本没有测试价值——它离得太远。好的否定样本是相邻任务，例如「解释一下什么是利润率」之于表格处理 Skill。
- **每条 query 跑 3 次取均值**，因为触发本身有随机性。
- **按 60/40 拆分训练/测试集**，以测试集得分选最优，避免对着同一批样本反复改描述导致过拟合。

好坏的 query 对比：

```text
# 差的评估 query：太泛、太明显，测不出边界
"Format this data"
"Extract text from PDF"

# 好的评估 query：真实、具体、含噪声
"我老板刚发了个 xlsx 文件（在下载文件夹里，叫 'Q4 sales final FINAL v2.xlsx'），
 她让我加一列利润率百分比。收入在 C 列，成本好像在 D 列"
```

### 3.5 实证：改 description 是必要但不充分

几条可引用的实证，能避免把「优化描述」当成万能药：

- **官方样例也需要调触发。** Anthropic 在自家 document-creation Skill 上做 description 优化，6 个 Skill 中有 5 个触发准确度提升（官方博客，经第三方翻译转述）。这说明连官方 Skill 的触发条件都不是一次写对的。
- **挂着不等于被用。** 第三方转述的 Vercel Next.js 16 agent evals 显示，56% 的场景里即便挂着 Skill 也没有被实际 invoke。
- **改描述未必能提触发率。** 同一来源提到，有作者做了三轮 description 迭代，触发率仍未超过基线。
- **成本要一起算。** 第三方给出的口径是每次 Skill 调用平均增加约 14 秒和约 12,400 tokens（按当时 API 价格约 0.04 美元）。一个既不能稳定触发、又不能稳定带来增益的 Skill，团队可能只是在为「安心感」付费。

结论：**description 优化必须配合触发测试与量化指标，且要和「这个 Skill 到底该不该存在」一起判断。**

### 3.6 调用控制：把选择权交给用户或模型

overtrigger 的工程处置是改调用方式，而不是继续改文案。Claude Code 提供两个字段：

| 配置 | 效果 | 适用场景 |
| --- | --- | --- |
| `disable-model-invocation: true` | 只有用户能通过 `/skill-name` 触发，模型不会自动加载；同时阻止该 Skill 被预加载进子代理 | 有副作用的操作（部署、提交、发消息）；触发噪声无法靠文案压住的 Skill |
| `user-invocable: false` | 从 `/` 菜单隐藏，只有模型能自动触发 | 背景知识类 Skill，用户不需要手动点名 |
| 两者同时设置 | **Skill 完全不可达** | 无——这是常见配置事故 |

两个必须记住的边界：这两个字段是 **Claude Code 平台扩展，不在 agentskills.io 开放标准里**，跨宿主移植时不能依赖它们；`allowed-tools` 的语义是**预批准而非限制**，其他工具仍可调用，不能当安全边界。

### 3.7 触发与权限必须分开看

Skill 被触发不等于获得任何新权限。指令文本无法扩大工具或资源范围，真正的边界在 Harness 与宿主环境：工具是否可用、凭据如何注入、是否需要审批，都由运行时决定。反过来，Skill 要求的动作如果超出授权范围，应当被拒绝而不是被满足。

## 第四章 自由度与输出质量

### 4.1 三档自由度

![自由度三档与收窄手段](/media/skill-degrees-of-freedom.svg)

官方 skill-creator 把指令的具体程度分成三档，要求与任务的脆弱性和可变性匹配：

| 档位 | 形式 | 何时使用 |
| --- | --- | --- |
| 高自由度 | 文本指令 | 多种方案都有效、决策依赖上下文、靠启发式判断 |
| 中自由度 | 伪代码或带参数脚本 | 存在首选模式、允许部分变化、配置影响行为 |
| 低自由度 | 具体脚本、少量参数 | 操作脆弱且易错、一致性关键、必须遵循特定顺序 |

官方给的类比很适合在面试中直接引用：**把模型想象成在走一条路——两侧是悬崖的窄桥需要具体护栏（低自由度），开阔的田野允许多条路线（高自由度）。**

选档的判断依据只有一条：**这件事的正确性依赖模型的理解吗？** 依赖，就留在指令里并给出判断标准；不依赖，就交给脚本、Hook 或工作流引擎。把需要判断的部分压成脚本会丢掉领域价值；把确定性计算写成「请模型务必按此执行」则既昂贵又不可靠。

### 4.2 高自由度任务为什么最容易翻车

代码审查是典型的高自由度任务：同一段代码「怎么审都算审了」，没有唯一的完成判据。模型因此容易过度发挥，典型症状是误报泛滥——

- 吹毛求疵的 nitpick，资深工程师根本不会提；
- linter 或类型检查器本来就能抓的问题；
- 用户这次根本没改的行；
- 看起来像 bug 但其实正确的代码；
- 依赖特定输入或状态才会触发的「潜在问题」；
- 主观的风格与质量建议。

根因不是模型能力不足，而是**缺少「什么算高价值问题」的判据**。此时写更多规则往往无效——规则越多，模型越容易在规则之间自由发挥。有效的做法是主动收窄自由度。

### 4.3 收窄手段一：rubric + 置信度打分 + 阈值过滤

给每个结论按档位打分，只输出达到阈值的结论。官方 code-review 插件 README 中的 rubric 原文：

| 分值 | 语义 |
| --- | --- |
| 0 | 不确定，属于误报 |
| 25 | 有些确定，可能是真问题 |
| 50 | 中等确定，真实但次要 |
| 75 | 高度确定，真实且重要 |
| 100 | 绝对确定 |

默认阈值为 80，可在命令文件中修改。

这套机制与 LLM-as-a-judge 是同一思路：**用带语义锚点的量表替代「好/不好」的二值判断，再用阈值把决策从模型手里拿走。** 两个实现要点：分档必须写语义，只给数字模型无法对齐；阈值要按漏报与噪声的相对代价调，而不是越高越好。

### 4.4 收窄手段二：显式 false-positive 清单

阈值是被动兜底，清单是主动排除。官方 code-review 命令源码里明确列出了一份「这些是误报，不要报」的清单：

- 既存问题（pre-existing issues）；
- 看起来像 bug 但实际正确的代码；
- 资深工程师不会提的吹毛求疵；
- linter 会抓的问题（并且明确要求不要为了验证去跑 linter）；
- 泛泛的代码质量顾虑（例如缺少测试覆盖、一般性安全问题），除非 `CLAUDE.md` 明确要求；
- `CLAUDE.md` 提到但已在代码中被显式豁免的问题（例如通过 lint ignore 注释）。

清单的价值在于**让模型自我排除**。只靠阈值时，模型仍会把大量低价值问题写出来、消耗上下文和复核成本；有了清单，它在生成阶段就过滤掉一大部分。

### 4.5 收窄手段三：硬标准 + 独立验证

当前 code-review 命令源码用的是更硬的路线——先规定「只报什么」，再对每条结论做独立复核。原文中的 HIGH SIGNAL 标准：

**只报：**

- 代码会编译或解析失败（语法错误、类型错误、缺失导入、未解析引用）；
- 无论输入如何都必然产生错误结果（明确的逻辑错误）；
- 清晰无歧义的 `CLAUDE.md` 违规，且能引用被违反的确切规则。

**不要报：**

- 代码风格或质量顾虑；
- 依赖特定输入或状态的潜在问题；
- 主观的建议或改进。

并且给出一句可以直接引用的原则：**如果不确定一个问题是否真实，就不要报。误报会侵蚀信任并浪费审查者的时间。**

验证环节的做法是：对每个候选问题启动并行子代理独立复核，子代理拿到 PR 标题、描述与问题描述，任务是确认这个问题是否真的成立——例如「变量未定义」是否真的在代码中成立、`CLAUDE.md` 的规则是否真的适用于该文件并且真的被违反。bug 与逻辑问题用 Opus 子代理，`CLAUDE.md` 违规用 sonnet 子代理。未通过验证的问题在下一步被过滤掉。

**版本差异必须说清：** README（v1.0.0）描述的是「4 个并行 agent（其中 #4 分析 git blame/history）+ 每个问题独立打 0–100 置信度分 + 过滤低于 80 分」；当前命令源码已改为「2 个 sonnet 查合规 + 2 个 Opus 查 bug + 逐问题独立验证 + 过滤未验证通过」，不再有显式的 0–100 打分步骤；官网插件页则已写「5 个独立审查者」。三处描述对应不同版本，引用时必须标注来源与时间，不要混用。

### 4.6 验证优先：给模型一种检查自己输出的方法

收窄自由度之外，另一条同样重要的原则是**让模型能自查**。Anthropic 在 Claude Code 的使用建议中把验证称为「唯一最有影响力的建议」——给模型一种检查自己输出的方法（该表述经第三方转述，核验日期 2026-12-05）。

落地方式是 Plan → Execute → Verify 循环，具体手段包括：

- 在 `scripts/` 里放确定性校验脚本（格式检查、数据校验、边界检查），由模型在交付前运行；
- 在指令中写明每一步的完成判据，而不是只写「做完这一步」；
- 对质量关键的操作建立「运行 → 校验 → 修复 → 重跑」的反馈闭环。

一个官方案例能说明验证的价值：Anthropic 的 PDF Skill 在处理非可填写表单时表现很差，模型需要在没有字段引导的情况下把文本放到精确坐标，基本靠猜。评测定位到这个失败点后，修复方案是把定位锚定到提取出的文本坐标上。这类问题靠读指令是发现不了的，只能靠评测与验证暴露。

### 4.7 权衡与边界

- **阈值是决策参数，不是质量指标。** 阈值过高会漏报，过低回到噪声；调整阈值等于在漏报与噪声之间重新分配成本。
- **清单会膨胀。** false-positive 清单写得太长，会变成新的长正文，重新稀释指令——此时又要按第二章的规则外置。这是同一个问题的递归。
- **自由度不是越低越好。** 低自由度用在脆弱操作上是对的；把需要领域判断的部分也压成脚本，等于放弃了 Skill 的核心价值。
- **不要用 Skill 承载确定性控制流。** 必须保证顺序、重试、必需产物或硬停止的场景，应交给 Hook、脚本、CI 或工作流引擎；只有当模型必须解释具体情况时，判断才留在 Skill 里。

## 第五章 引用组织：让外置内容真的被读完

### 5.1 引用为什么会被「预览式」读不全

把长内容外置只是第一步。真正的失败往往发生在第二步：**模型不读，或者只读开头。**

典型现象是：模型用类似 `head -100` 的方式预览引用文件，看到开头就认为已经掌握，直接开始工作。规范的后半部分——往往正是最关键的例外条款——完全没进入上下文。

根因有两个：

1. **模型在决定是否深入读取之前，只能看到文件开头。** 没有目录的长文件，模型看不到全貌，无法判断里面有没有自己需要的内容。
2. **链式引用让模型在层级中迷路。** `SKILL.md` 指向中间文件、中间文件再指向真正的规范时，模型倾向于停在第一层，预览一下就返回。

这解释了一个反直觉的事实：**引用写得多，并不等于模型读得多。** 决定读取行为的是「引用结构是否扁平」和「正文是否说清了读取条件」。

### 5.2 四条引用规则

在第二章三条硬约束之上，补充第四条：

| 规则 | 做法 | 解决的问题 |
| --- | --- | --- |
| 只保持一层深 | 所有引用文件都从 `SKILL.md` 直接链接，不做链式嵌套 | 模型在层级中迷路 |
| 长文件加目录 | 超过 100 行的引用文件在顶部加 TOC | 模型预览时看不到全貌 |
| 写明读取条件 | 「当 API 返回非 200 时，读取 `references/api-errors.md`」，而不是「详见 references/」 | 模型不知道何时该读 |
| 超大文件给检索模式 | 对 10k+ words 的文件，在 `SKILL.md` 里给出 grep 搜索模式 | 全文读入代价过高 |

第四条来自第三方整理（核验日期 2026-12-05），官方文档中未明确出现，可作为经验性补充。

**信息归属原则：一条信息要么在 `SKILL.md`，要么在 `references/`，不要两边都有。** 重复既浪费上下文，又可能在两处表述不一致时产生冲突。

### 5.3 引用结构的诊断信号

迭代 Skill 时，读执行轨迹比只看最终输出更有价值。以下信号来自第三方整理的评测经验（核验日期 2026-12-05），可以直接当作排查清单：

| 观察到的现象 | 通常意味着 | 处置 |
| --- | --- | --- |
| 引用文件从未被读取 | 正文里的触发短语太隐晦，或这个文件根本不必要 | 写明读取条件；或直接删掉该文件 |
| 同一引用被反复读取 | 这段内容其实属于主流程 | 内联进 `SKILL.md` |
| 读取顺序与预期不符 | 目录结构不如假设的直观 | 重新排序或改名 |
| 模型在多个方案间反复尝试 | 指令太笼统 | 把成功路径提升为默认值 |
| 模型照做了不适用的规则 | 该章节范围太宽 | 加条件限定（if X then …） |
| 模型在选项间花大量 token 权衡 | 提供了太多并列选项 | 指定一个默认 + 一个兜底 |
| 某段内容对增益贡献为 0 | 这段是「死说明书」 | 删掉——它一直带着延迟和 token 成本 |

最后一条有实证支撑：第三方转述的一份基准显示，某 Skill 的通过率从 84% 提到 100% 看起来很漂亮，但 A/B 拆分后发现整整一节内容的增益贡献是 0，删掉效果一样。**不做对照，这类内容会带着成本一直留在生产里。**

### 5.4 团队规范外置的完整做法

这是引用组织最常见的应用场景：想让 Skill 严格按团队规范执行，但规范内容很多。

**错误做法：把规范全文塞进 `SKILL.md`。** 结果是正文超长、token 成本上升、关键指令被稀释，模型反而更容易漏掉其中几条。

**正确做法分三步：**

1. 把规范原文放进 `references/team-spec.md`（或按领域拆成多个文件）；
2. `SKILL.md` 正文只保留流程骨架，并明确写出读取条件——「审查前先读取 `references/team-spec.md`，逐条核对」；
3. 规范文件超过 100 行时在顶部加目录，让模型预览时就能看到全貌。

官方 code-review 插件把这个做法实现得更精细，值得对照学习：

- **只收集路径，不收集内容。** 它先用一个小模型返回相关 `CLAUDE.md` 的**文件路径列表**（明确要求不要返回内容），把「读哪些」和「读什么」分开。
- **按路径作用域收敛。** 合规检查时只考虑与被审文件共享路径或父路径的 `CLAUDE.md`，避免把无关规范带进来。
- **要求可引用的确切规则。** 判定违规时必须能引用被违反的确切规则，而不是「感觉不符合规范」。

这三步对应的正是「引用一层深 + 读取条件明确 + 判断可验证」。

### 5.5 正文越写越长时怎么办

随着业务变大，`SKILL.md` 不断膨胀，模型开始忽略其中某些指令——这是指令被稀释的典型表现。三个方向，按优先级排列：

**第一，随模型能力做减法。** 很多指令是「防御式」写的：当年模型比较弱，需要反复叮嘱。模型一代代变强后，很多话不必再说。做法是定期用最新模型跑一遍测试，把那些「不写它也照样能做对」的指令精简掉。**正文越短，剩下的关键指令越不容易被淹没。**

**第二，渐进式披露外置。** 业务变大时真正膨胀的是规范、清单、细则。把它们放进 `references/`，正文只留「什么时候该读哪份、怎么逐条核对」的流程骨架。这样正文能稳定控制在几百行以内，不随业务变长。

**第三，把外置文件的引用组织好。** 光搬出去还不够——引用套了太多层、文件太长没有目录，模型就只预览开头、读不全。保证外置内容真能被完整读到，核心是引用拍平、长文件加目录。

三条合起来就是：**正文做减法、长内容做外置、引用做拍平。** 三者缺一，`SKILL.md` 都会随着业务变大而指令失灵。

## 第六章 五种典型范式

![五种典型范式](/media/skill-patterns.svg)

以下范式来自用户提供的第三方整理稿，属于**示意性写法**，不是官方规范；其中的 MCP 工具名与参数为示意，不是真实接口。范式的价值在于展示「指令如何组织成结构」，可以叠加使用。

### 6.1 顺序工作流编排

当任务有多个步骤、且必须按指定顺序执行时使用。

```text
## Workflow: Onboard New Customer

### Step 1: Create Account
Call MCP tool: `create_customer`
Parameters: name, email, company

### Step 2: Setup Payment
Call MCP tool: `setup_payment_method`
Wait for: payment method verification

### Step 3: Create Subscription
Call MCP tool: `create_subscription`
Parameters: plan_id, customer_id (from Step 1)

### Step 4: Send Welcome Email
Call MCP tool: `send_email`
Template: welcome_email_template
```

核心要点：**步骤顺序、步骤间依赖、每一步如何验证、失败时如何回滚。** 注意 Step 3 显式标注 `customer_id` 来自 Step 1——依赖关系必须写出来，不能假设模型会自己推断；Step 2 显式写了等待验证，这是「每步如何验证」的最小形式。

典型失败模式：模型跳步或并行执行；某步失败后没有回滚路径，后续步骤基于脏数据继续。

### 6.2 多 MCP 协作

当任务流程包含多个 MCP Server 时使用。

```text
### Phase 1: Design Export (Figma MCP)
1. Export design assets from Figma
2. Generate design specifications
3. Create asset manifest

### Phase 2: Asset Storage (Drive MCP)
1. Create project folder in Drive
2. Upload all assets
3. Generate shareable links

### Phase 3: Task Creation (Linear MCP)
1. Create development tasks
2. Attach asset links to tasks
3. Assign to engineering team

### Phase 4: Notification (Slack MCP)
1. Post handoff summary to #engineering
2. Include asset links and task references
```

核心要点：**多 MCP 步骤间如何传递数据、错误异常处理、清晰的步骤界限。** 每个 Phase 归属哪个 Server 必须标清，否则模型会在错误的 Server 上找能力。

典型失败模式：阶段之间靠模型记忆传数据（应通过清单文件或上一阶段的显式产出传递）；一个 Server 不可用时整个流程没有降级路径。

### 6.3 迭代优化

当需要通过多次迭代提升输出质量时使用。

```text
## Iterative Report Creation

### Initial Draft
1. Fetch data via MCP
2. Generate first draft report
3. Save to temporary file

### Quality Check
1. Run validation script: `scripts/check_report.py`
2. Identify issues:
   - Missing sections
   - Inconsistent formatting
   - Data validation errors

### Refinement Loop
1. Address each identified issue
2. Regenerate affected sections
3. Re-validate
4. Repeat until quality threshold met

### Finalization
1. Apply final formatting
2. Generate summary
```

核心要点：**清晰的质量标准、迭代提升、验证脚本、何时停止迭代。** 质检由脚本而非模型判断，这是关键——如果「有没有缺章节」也交给模型自己看，迭代就退化成自我确认。

典型失败模式：没有终止条件导致无限循环；只重生成整篇而不定位受影响部分，成本失控；质量阈值是主观描述而非可检查条件。

### 6.4 上下文感知工具选择

当需要根据上下文场景动态选择不同工具时使用。

```text
## Smart File Storage

### Decision Tree
1. Check file type and size
2. Determine best storage location:
   - Large files (>10MB): Use cloud storage MCP
   - Collaborative docs: Use Notion/Docs MCP
   - Code files: Use GitHub MCP
   - Temporary files: Use local storage

### Execute Storage
Based on decision:
- Call appropriate MCP tool
- Apply service-specific metadata
- Generate access link

### Provide Context to User
Explain why that storage was chosen
```

核心要点：**清晰的选择策略、兜底选择、选择理由透明。** 最后一步「向用户解释为什么选这个存储」常被忽略，但它带来两个收益：用户能发现判断错误，也让模型的选择可被审计。

典型失败模式：没有兜底分支（所有条件都不匹配时模型自由发挥）；判据重叠导致选择不稳定；阈值是拍脑袋定的、与实际成本无关。

### 6.5 领域专业智能

当 Skill 需要使用特定领域的知识来完成任务时使用。

```text
## Payment Processing with Compliance

### Before Processing (Compliance Check)
1. Fetch transaction details via MCP
2. Apply compliance rules:
   - Check sanctions lists
   - Verify jurisdiction allowances
   - Assess risk level
3. Document compliance decision

### Processing
IF compliance passed:
- Call payment processing MCP tool
- Apply appropriate fraud checks
- Process transaction
ELSE:
- Flag for review
- Create compliance case

### Audit Trail
- Log all compliance checks
- Record processing decisions
- Generate audit report
```

核心要点：**将专业知识嵌入逻辑、合规性保证、详尽的领域文档。**

这一范式最值得警惕的地方是：**合规判断不能完全交给模型自由裁量。** 制裁名单核查、辖区准入这类判定，正确性不依赖模型理解，应当由确定性程序完成，模型只负责组织流程与解释结果。范式中的 IF/ELSE 结构是示意性的——真实系统里「是否通过」应由外部风控或合规服务给出，Skill 只负责按结果分支并留下审计记录。

### 6.6 范式选择的判断顺序

1. **是否受合规与领域知识约束？** 是则先套用领域专业智能范式，把检查前置、审计留痕。
2. **是否跨多个系统？** 是则按系统划分阶段，明确数据传递方式与失败边界。
3. **是否需要多轮提升质量？** 是则引入验证脚本与明确的停止条件。
4. **步骤顺序是否固定？** 是则按顺序编排，并写出依赖与回滚。
5. **是否需要按场景选工具？** 是则补决策树与兜底分支。

范式可以叠加。一个面向生产的 Skill 往往是「领域专业智能 + 顺序工作流 + 迭代优化」的组合：合规检查按固定顺序执行，处理结果再经校验脚本多轮修正。

## 第七章 评测与迭代闭环

### 7.1 为什么「触发了」不等于「做对了」

Skill 装上去之后，最容易出现的错误认知是：看到它被触发、输出看起来像样，就认为它有效。这条路上有三个陷阱：

- **触发不等于做对。** 触发只说明 `description` 起了作用，输出质量完全是另一回事。
- **效果全凭感觉。** 「这次审得挺准」「改完好像更好了」都不构成证据，因为人天然有确认偏见——倾向于看到自己想看到的结果。
- **没有 baseline 就没有对比。** 不测「不加载 Skill 时模型表现如何」，就无法判断 Skill 带来了增益还是只是改变了风格。

真正的解法是建立验证闭环，也就是评测驱动开发（Evaluation-Driven Development）。

### 7.2 评测驱动开发的标准流程

![评测驱动的迭代闭环](/media/skill-eval-loop.svg)

官方指引的核心是一句反直觉的话：**在写大段文档之前先建评测。** 完整流程是：

1. **识别缺口。** 不加载 Skill，让模型跑代表性任务，记录它在哪里吃力、缺什么信息、重复做了什么。
2. **建立评测。** 针对这些缺口构建至少 3 个场景。
3. **建立 baseline。** 测量不加载 Skill 时的表现。
4. **写最小指令。** 只写刚好能补上缺口、通过评测的内容，克制过度规范化。
5. **迭代。** 执行评测、与 baseline 对比、精炼。

这套流程保证 Skill 解决的是真实问题，而不是「想象中的需求」。第 4 步的克制尤其重要：写得多不等于效果好，多余的指令会稀释关键指令并增加 token 成本。

### 7.3 eval 用例的结构与写法

官方给出的评测数据结构：

```json
{
  "skills": ["pdf-processing"],
  "query": "Extract all text from this PDF file and save it to output.txt",
  "files": ["test-files/document.pdf"],
  "expected_behavior": [
    "Successfully reads the PDF file using an appropriate PDF processing library or command-line tool",
    "Extracts text content from all pages in the document without missing any pages",
    "Saves the extracted text to a file named output.txt in a clear, readable format"
  ]
}
```

字段含义：`skills` 指定被测 Skill，`query` 是用户会真实发送的任务提示，`files` 是提供的测试文件路径，`expected_behavior` 是具体且可验证的预期行为列表。

**关键在 `expected_behavior` 的写法。** 官方示例里每一条都是可核对的：读完全部页面、把结果存到 `output.txt`、格式清晰可读。写成「正确处理 PDF」等于没写——无法判断是否达标。

最小用例集应当覆盖三类（该分类来自第三方整理，核验日期 2026-12-05）：

| 类型 | 目的 | PDF Skill 示例 |
| --- | --- | --- |
| basic case | 最常见的使用场景 | 「提取这个 PDF 的文本」→ 正确返回全部文本 |
| edge case | 棘手或不常见的场景 | 「提取这份扫描件 PDF 的文本」→ 使用 OCR 或明确报告这是图片型文档 |
| error case | 输入非法或异常时 | 「提取这份损坏的 PDF」→ 优雅报错，不崩溃 |

三类无效用例要主动避免（来自第三方整理的评测经验）：

- **基础模型本来就能答对的用例。** 它测不出 Skill 的价值。
- **需要 Skill 与引用文件之外信息的用例。** 它测的是基础模型，不是 Skill。
- **预期输出会随时间变化的用例。** 它会很快失效（go stale）。

难度也要分层：至少包含一条 Skill 不太可能完美处理的用例，否则评测集只会给出虚高的通过率。

### 7.4 Claude A / Claude B 双实例模式

这是官方推荐、也是最容易被忽略的迭代方式：用两个角色分工，而不是一个会话既当作者又当测试者。

- **Claude A** 是协作者，帮你设计与精炼 Skill。
- **Claude B** 是加载了 Skill 的全新实例，在真实任务中执行并暴露缺口。

工作方式是交替进行：用 Claude A 起草 → 交给 Claude B 做真实任务 → 观察 Claude B 的行为（轨迹、输出、错误）→ 带着**具体观察**回到 Claude A → 改 → 再用新的 Claude B 测。

两条实践要点：

**必须用全新实例。** 如果用写 Skill 的那个会话去测，它脑子里还残留着作者上下文，会自动「脑补」指令里的漏洞——那些你在对话里说过但没写进 `SKILL.md` 的信息，会被它当成已知。测试环境的干净程度决定了评测的有效性。

**反馈必须是具体观察，不是笼统评价。** 不要说「它没 work」，而要说「Claude B 在区域报告里忘了过滤测试账号，尽管 skill 里提到了过滤」。具体观察才能定位到是哪段指令不够突出、该加条件还是该重排结构。

新 Skill 的起步方式也值得照搬：先在正常对话里和 Claude A 一起完成一个真实任务，注意你反复提供的信息（表名、过滤规则、格式偏好）——这些重复上下文就是可复用的模式。然后直接说「把我们刚才用的这套模式做成一个 Skill」。Claude 原生理解 Skill 格式，不需要特殊提示。

### 7.5 官方内置评测能力（2026-03 起）

材料里「官方无内置评测工具，只能自建」的说法已经过时。2026-03-03 Anthropic 发布《Improving skill-creator: Test, measure, and refine Agent Skills》，把软件工程里的测试、基准、迭代引入 Skill 创作，且不需要写代码：

| 能力 | 作用 |
| --- | --- |
| eval 编写辅助 | 根据需求生成测试用例，定义测试提示（可附文件）并描述「好的输出长什么样」，自动判定是否达标 |
| benchmark 模式 | 用 eval 做标准化测试，跟踪三个指标：eval 通过率、耗时、token 用量；数据存本地，可接 dashboard 或 CI |
| 多 agent 并行评测 | 并行启动多个独立 agent 跑 eval，每个 agent 有干净上下文与独立的 token、耗时统计，避免上下文交叉污染 |
| comparator agent | 盲评两个版本的 Skill，或 Skill 与无 Skill 两组输出，由不知道哪个是哪个的评判 agent 打分，消除确认偏见 |
| description 优化建议 | 分析描述与样本提示，给出修改建议以减少假阳性与假阴性 |

官方给出的 eval 两个核心用途，正好对应第九章要讲的生命周期问题：

1. **捕捉质量回退。** 模型与周边基础设施在演进，上个月跑得好的 Skill 今天可能表现不同。在新模型上跑一遍 eval，能在问题影响团队之前发现。
2. **判断模型能力是否已超越 Skill。** 这主要针对能力增强型 Skill：如果基础模型不加载 Skill 也能通过 eval，说明 Skill 里的技巧已被模型默认行为吸收——Skill 没坏，但可能不再必要。

官方自己的例子能说明 eval 的价值：他们的 PDF Skill 在处理非可填写表单时表现很差，模型需要在没有字段引导的情况下把文本放到精确坐标，基本靠猜。eval 定位到这个失败点后，团队发布修复，把定位锚定到提取出的文本坐标上。

### 7.6 三个测试维度

| 维度 | 测什么 | 判据 |
| --- | --- | --- |
| 触发测试 | Skill 是否在正确时机被加载 | 该触发时触发；不该触发时不触发（发现性测试） |
| 功能测试 | Skill 产生的结果是否正确 | 输出符合预期、API 正确调用、错误处理正确、边界情况被覆盖 |
| 性能测试 | Skill 是否真的带来收益 | 与不使用 Skill 对比：用户介入次数、API 调用失败次数、Token 消耗是否下降 |

性能测试最容易被跳过，也最能暴露「看起来有用其实没用」的 Skill。第三章提到的第三方口径——每次 Skill 调用平均增加约 14 秒和约 12,400 tokens——说明 Skill 的成本是实打实的，收益必须被测量。

### 7.7 官方检查清单中的测试项

- 至少创建 3 个 eval；
- 用所有目标模型测试（Haiku、Sonnet、Opus）；
- 在真实使用场景中测试，而不只是理想环境；
- 收集并整合团队反馈（如果适用）。

团队反馈这一项常被忽略。其他使用者会撞到作者想不到的场景，他们的失败是最好的 gotcha 来源。

### 7.8 常见误区

- **凭感觉判断「变好了」。** 这是最普遍也最贵的错误。改完跑一次，有改善就开心，没改善就困惑——整个过程没有对照。
- **用作者自己的会话测。** 残留上下文会掩盖指令漏洞（见 7.4）。
- **eval 只覆盖 happy path。** 没有 edge 与 error case 的评测集会给出虚高的通过率。
- **把 eval 当一次性验收。** eval 是持续回归的基础设施：换模型、改 Skill、升级依赖之后都要重跑。
- **eval 本身会陈旧。** 预期输出会随时间变化的用例要定期清理，否则评测集会逐渐失去判别力。
- **只看最终输出，不读执行轨迹。** 轨迹才能揭示 Skill 是在帮忙还是在帮倒忙——第五章 5.3 的诊断信号表就是读轨迹得到的。

## 第八章 成本与模型分级

### 8.1 成本从哪来：四段都要算

![成本结构与模型分级](/media/skill-model-tiering.svg)

Skill 的成本不是单一数字，而是四段叠加：

| 成本段 | 特征 | 控制手段 |
| --- | --- | --- |
| L1 元数据 | 常驻，随 Skill 数量线性增长 | description 密度优先，不重复 `name`、不解释概念 |
| L2 正文 | 命中后整篇进入上下文 | 正文做减法、长内容外置 |
| L3 资源 | 按需读取，但长文件无目录时易被整篇读入 | 引用一层深、长文件加目录、写明读取条件 |
| 子代理 | 每路独立上下文，成本按路数叠加 | 模型分级、按需升级 |

第三段常被低估：一个没有目录的长引用文件，模型一旦决定读就是整篇进入上下文，代价远超预期。

### 8.2 多 agent 并行：隔离是优势，钱是代价

多 agent 并行是 Skill 常见的高阶用法（例如官方 code-review 插件启动多个 agent 各审一个视角）。它的收益和代价需要分清：

**收益是上下文隔离。** 每个子 agent 有独立的上下文窗口，各自去读代码、各自汇总，最后只把结论回传主对话。这意味着子 agent 读到的大量代码不会污染主对话的上下文——**上下文隔离本身就是多 agent 的优势，而不是副作用。**

**代价是 token 叠加。** 几路并行如果都用最贵的模型，token 成本成倍上涨。官方 code-review 的实际分档是：资格检查与 `CLAUDE.md` 路径收集用 haiku，PR 摘要与规范合规用 sonnet，bug 检测用 Opus，逐问题复核时 bug 用 Opus、合规用 sonnet。

### 8.3 按「要不要读懂代码」分三档

分档依据不是「任务听起来难不难」，而是**要不要读懂代码语义**：

| 档位 | 任务特征 | 典型任务 |
| --- | --- | --- |
| Haiku | 判断规则固定，不需要理解代码语义 | 资格检查（是否需要 review）、收集文件路径列表、打分、摘要、格式过滤 |
| Sonnet（默认档） | 需要读懂 diff 或上下文才能判断 | 规范合规判断、变更摘要、规则是否适用于该文件 |
| Opus（按需升级） | 需要跨文件推理或定位隐蔽问题 | 跨文件架构问题、隐蔽并发、安全 bug |

这个分档与官方 code-review 命令源码的实现一致，可以互相印证。

不同模型对指令详细程度的要求也不同（来自第三方清单，核验日期 2026-12-05）：

| 模型 | 指令详细程度 |
| --- | --- |
| Haiku | 需要更明确的指令和更具体的示例 |
| Sonnet | 清晰高效，中等细节 |
| Opus | 避免过度解释，信任模型的推理能力 |

如果一个 Skill 要同时服务多档模型，指令应当按最弱的目标模型来写。

### 8.4 必须测所有计划使用的模型

官方检查清单明确要求用所有目标模型测试。原因有两个：

1. **同一份指令在不同能力的模型上表现差异很大。** 在 Opus 上能靠推理补全的隐含条件，在 Haiku 上就是缺失指令。
2. **模型升级会改变 Skill 的价值。** 新模型可能已经吸收了 Skill 里的技巧（能力增强型），也可能让某些指令变得多余。这需要靠第七章的 benchmark 模式定期重测。

实操上，把「换模型后重跑 benchmark」作为固定动作：eval 通过率、耗时、token 用量三个指标一起看，通过率没变但 token 翻倍也是回退。

### 8.5 成本控制的工程手段

按收益从高到低排列：

1. **正文做减法。** 定期用最新模型跑测试，删掉「不写它也照样能做对」的指令。这是收益最高、副作用最小的手段。
2. **模型分级。** 机械判断派给便宜模型，需要语义理解留在默认档，极难推理才升级。
3. **脚本替代 token 生成。** 确定性的校验、排序、格式转换交给 `scripts/`，模型只拿输出。既省 token 又提高可靠性。
4. **上下文隔离。** 需要读大量材料的任务派给子代理，只回传结论，避免主对话被撑爆。
5. **引用按需。** 保持一层深、长文件加目录、写明读取条件，避免模型整篇读入不需要的文件。
6. **description 密度优先。** 每个会话都要为全部 Skill 的描述付费，用更少的词覆盖更多触发模式。

工具侧的成本手段（提示缓存、工具搜索、上下文编辑）属于工具上下文管理范畴，本专题只覆盖 Skill 侧的四段成本。

### 8.6 权衡与边界

- **分级省的是钱，不是判断力。** 把需要判断的活派给便宜模型会直接降低质量；该升级时省钱，代价是漏掉高价值问题。
- **成本要和质量一起看。** 一个不能稳定触发、又不能稳定带来增益的 Skill 是净成本——团队可能只是在为「安心感」付费。
- **不要为了省 token 牺牲可验证性。** 砍掉验证脚本或 eval 换来的成本下降，会以漏报和回退的形式还回来。
- **并行不等于更好。** 多 agent 并行解决的是上下文隔离与视角覆盖问题；如果任务本身是单一视角的串行推理，并行只会增加成本。

## 第九章 生命周期与退休

### 9.1 两类 Skill，两种保质期

![两类 Skill 的生命周期](/media/skill-lifecycle.svg)

Anthropic 在 2026-03-03 的官方博客里给出一个直接影响维护策略的分类：

| 类型 | 定义 | 例子 | 失效方式 |
| --- | --- | --- | --- |
| 能力提升型 capability uplift | 帮助模型完成基础模型无法完成、或无法稳定完成的任务 | 官方文档创建 Skill，编码了比单独提示更能产生好输出的技术和模式 | 随模型改进可能变得不再必要 |
| 偏好编码型 encoded preference | 记录模型已经能完成每个部分、但按团队流程排序的工作流 | 按设定标准审查 NDA；利用多个 MCP 的数据起草每周更新 | 更持久，但价值取决于对实际工作流的忠实度 |

**两类都需要评测，但目的不同：** 能力提升型靠 eval 判断「什么时候变多余了」；偏好编码型靠 eval 验证「是否仍然忠实于真实工作流」。

工程上的含义很直接：**优先投资偏好编码型。** 能力提升型 Skill 往往从写完那一刻就开始倒计时——写得越精致，越可能在下一轮模型升级后被抵消，因为那部分能力模型已经自带。偏好编码型只要团队流程还在，就一直有价值。

### 9.2 退休判据

**能力提升型的退休信号：基础模型不加载 Skill 也能通过你的 eval。** 这说明 Skill 里的技巧已被模型的默认行为吸收——Skill 没坏，只是不再必要。官方把「判断模型能力是否超越 Skill」列为 eval 的两个核心用途之一。

**偏好编码型的失效信号：流程变了但 Skill 没跟上。** 例如市场部调整了产品卖点框架，而落地页生成 Skill 还在用旧版结构。这类失效与模型能力无关，只能靠保真度检查发现。

第三方补充了一条可操作的量化经验（核验日期 2026-12-05）：用最新基础模型直接跑 eval 集，如果通过率超过较高阈值（例如 85%），说明这项能力已被模型原生掌握。这个阈值是经验值，不是官方标准，实际应当按任务风险设定。

### 9.3 退休不是删除

「Skill 过期了」的正确处置流程：

1. **先量化。** 跑 benchmark 记录三个指标：eval 通过率、耗时、token 用量。
2. **做 A/B 对照。** 用 comparator agent 盲评「有 Skill」与「无 Skill」两组输出，避免确认偏见。
3. **判断。** 如果无 Skill 版本质量不差于有 Skill 版本，且 token 与延迟更省，则具备退役条件。
4. **归档而非直接删除。** 记录退役原因、退役时的 eval 结果与模型版本，便于回滚与复盘。

**不要因为「模型变强了」就批量删 Skill。** 必须靠 eval 判定——凭印象删除，很容易删掉仍然提供增益的偏好编码型 Skill。

### 9.4 什么时候该改、什么时候该退

| 情况 | 类型 | 处置 |
| --- | --- | --- |
| 模型已能独立通过 eval | 能力提升型 | 退役（先 A/B 确认） |
| 团队流程变更 | 偏好编码型 | 修订，不退役 |
| Skill 中某几节对增益贡献为 0 | 混合型 | 拆开看：已被吸收的部分删掉，仍有增益的部分保留 |
| 触发率长期低于基线 | 两者都可能 | 先按第三章优化 `description`；仍无改善则考虑退役 |
| 目标模型升级后 token 翻倍、通过率不变 | 两者都可能 | 属于成本回退，需要精简正文或重新分档 |

混合型的拆解尤其重要。第五章提到的实证已经说明：一个通过率从 84% 提到 100% 的 Skill，A/B 拆分后发现整整一节内容的增益贡献是 0。**不做对照，这类「死说明书」会带着延迟和 token 成本一直留在生产里。**

### 9.5 持续测量的节奏

- **换模型后**：重跑 benchmark，三个指标一起看。通过率没变但 token 翻倍，同样是回退。
- **改 Skill 后**：用同一套 eval 重跑，对照 baseline 判断是进步还是退步。
- **定期审视**：按季度或按模型发布节奏，检查是否仍有增益。
- **团队反馈**：其他使用者撞到的场景是最好的 gotcha 来源，能发现作者自己测不出来的问题。

### 9.6 生命周期治理的工程化

把 Skill 当作可版本化的技术资产来管：

- **Skill 目录进 Git**，与代码一起版本化；团队约定随仓库分发。
- **eval 集与 Skill 同仓库**，让「改指令」和「改测试」在同一个提交里可追溯。
- **benchmark 数据落本地**，可接 dashboard 或塞进 CI，让退化在合并前暴露。
- **在 frontmatter 的 `metadata` 里记录类型**（capability-uplift / encoded-preference），让后续维护者知道该用哪种策略。

最后一条是实践建议而非规范要求——`metadata` 是规范允许的任意键值映射，正好用来承载这类治理信息。

### 9.7 一个容易被忽视的事实

技能过期是 AI 时代特有的技术债务，它的可怕之处在于**悄无声息**：没有报错、没有崩溃，只是输出质量在不知不觉中下滑。人类技能的半衰期以年计，AI Skill 的半衰期可能只有几个月——基础模型一更新，曾经精心设计的 Skill 可能瞬间从资产变成负债。

因此「持续测量」不是可选项，而是 Skill 治理的前提。没有 eval 与 benchmark，团队就无法知道一个 Skill 是在帮忙还是在拖后腿。

## 第十章 与 MCP 的互补

### 10.1 职责边界：三个不同的问题

![Skill、MCP 与 Harness 的职责边界](/media/skill-mcp-boundary.svg)

Anthropic 的原话是「MCP connects Claude to data, Skills teach Claude what to do with data」。把三者放在一起看，各自回答的问题完全不同：

| 层 | 回答的问题 | 载体 | 权限属性 |
| --- | --- | --- | --- |
| Skill | 这类任务应该怎么做 | Markdown 指令 + 可选脚本与资源 | 不授予任何权限、不建立连接、不提供数据 |
| Harness | 这次执行能不能做、由谁做 | 运行时：工具注册、凭据注入、沙箱、审批、上下文管理 | **真正的权限边界** |
| MCP | 外部系统的数据与能力如何接入 | Server、Tools、Resources、协议消息与 Schema | 权限由 Server 侧认证与授权决定 |

混淆其中两个，就会写出无法落地的设计。典型错误是「在 Skill 里写清楚需要哪些权限，所以运行时就该给」——指令文本不构成授权。

![官方的 Agent + Skills + Virtual Machine 结构](/media/official/01-skillmd-overview.jpg)

> 图：官方原版从物理部署角度补充了上方自绘的职责边界——已装备的 Skill 位于 Agent 一侧，其目录内容存放在 Agent 可访问的文件系统里（`skills/bigquery/`、`skills/docx/`、`skills/pdf/` 等），由 Agent 的虚拟环境（Bash / Python / Node.js）执行；已装备的 MCP Server 则在远端，通过协议访问。这一区分正是「Skill 不建立连接、MCP 才提供访问」的物理依据。出处：[Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)，2025-10-16；本地存档 `images/official/01-skillmd-overview.jpg`，核验日期 2026-12-05。

### 10.2 为什么 Skill 有时可以替代 MCP 接入

如果 Agent 已经有可用的 CLI、脚本或 SDK，就不一定需要为某个固定任务再包装一个 MCP Server。判断条件：

- 任务是读取本地 Markdown 之类的本地资源；
- 已经有可用的文件读取命令；
- 只需要一份 Skill 说明读取、整理、生成报告的方法。

这时「Skill + 现有工具」比新建 MCP Server 更简单。新建 Server 要处理协议实现、认证、部署与运维，成本并不低。

### 10.3 为什么 Skill 又不能完全替代 MCP

以公司内部订单系统为例：

- 数据库不允许员工电脑直接访问；
- 没有可用的 CLI 或 SDK；
- 只能通过经过身份验证和权限控制的服务端接口查询订单。

此时即使写了 Skill，Agent 也无法凭空得到订单数据。**Skill 提供操作方法，MCP 提供标准化能力接入；接入了 MCP 不代表自动获得完整业务权限，写了 Skill 也不代表自动获得数据访问能力。**

### 10.4 工程做法一：在 MCP Server 文档中附 Skill

材料给出的最佳实践是：在 MCP Server 的文档中附上一份 SKILL.md（或指向它的链接），让用户与模型更清楚这个 Server 该怎么用、遇到问题如何解决，从而取得更稳定的结果。

这个做法的价值在于：**MCP 的工具 Schema 只能描述「有哪些工具、参数是什么」，无法描述「什么场景下该用哪个、常见坑怎么避」。** 后者正是 Skill 的职责。

官方 code-review 插件提供了权限侧的对照：它的 `allowed-tools` 只开放 `gh` 的只读操作与评论权限，明确不能修改代码。工具能力边界由配置声明，而不是靠指令文本约束。

### 10.5 工程做法二：用 Skill 编排多个 MCP Server

第六章的范式二已经给出结构，这里补充三条落地约束：

1. **编排层不负责数据访问。** Skill 只决定顺序、阶段边界与数据传递方式，真正的访问由 MCP Server 完成。
2. **跨 Server 数据要显式传递。** 通过清单文件或上一阶段的明确产出传递，不要依赖模型记忆——模型在长流程中可能记错、漏记或编造中间结果。
3. **为每个 Server 准备降级路径。** 某个 Server 不可用时，流程应当能停在明确的边界上并报告缺失，而不是让模型用推测填补。

### 10.6 纠正「MCP 一次性塞入所有提示词」的说法

材料里「MCP 一次性塞入所有提示词、Token 消耗高」的说法不准确，需要按当前实现修正。

官方工具上下文管理文档给出四种手段，各自解决不同的上下文压力：

| 方法 | 减少的内容 | 适用时机 |
| --- | --- | --- |
| 工具搜索 Tool Search | 预加载的工具定义 | 大量工具（10 个以上）且多数工具并非每轮都需要 |
| 程序化工具调用 | tool_result 往返次数 | 可作为单一脚本执行的工具调用链 |
| 提示缓存 | 重复工具定义的成本 | 跨多请求保持稳定的工具定义 |
| 上下文编辑 | 历史中的旧 tool_result | 早期结果已不再相关的长对话 |

Tool Search 的机制是：把工具定义标记为 `defer_loading: true`，初始上下文只包含搜索工具本身与非延迟工具；模型需要时用 `tool_search_tool_regex_20251119` 或 `tool_search_tool_bm25_20251119` 搜索，API 返回 `tool_reference`（默认最多 5 个）并自动展开为完整定义。

官方给出的量化参考：50 个工具的定义大约占 10–20K token；一次加载超过 30–50 个工具时，模型挑对工具的能力开始下降；工具少于十个、定义本来放得下时，全部提前加载通常更快。

第三方实测（Claude Code 2.1.285，5 个 MCP Server、65 个工具，核验日期 2026-12-05）：首请求从 27,184 tokens 降到 9,722（-64%）；整个任务节省 46%，因为多了一次搜索往返。**注意一个容易踩的坑：当 `ANTHROPIC_BASE_URL` 指向非官方 API 时，Claude Code 会默认关闭 tool search**，此时工具定义会全量进入每一轮请求。

**Skill 与 Tool Search 是同一思路的两种对象**：Tool Search 按需加载工具定义，Skill 按需加载任务方法与参考资源。二者可以同时使用，分别压住工具侧与知识侧的上下文压力。

### 10.7 完整对比

| 维度 | Agent Skill | MCP |
| --- | --- | --- |
| 核心问题 | 这类任务应该怎么做 | 外部能力如何标准化接入 |
| 载体 | Markdown 文件 + 可选脚本与资源 | 软件包（Server、Tools、Resources、Prompts） |
| 执行方式 | 模型读取指令后调用已有工具或脚本 | Client 按协议请求 Server 执行 |
| 复用对象 | 任务方法与知识资产 | 外部服务能力与接口 |
| Token 特征 | 渐进式披露：元数据常驻，正文与资源按需 | 工具定义默认注入，可用 Tool Search 延迟加载 |
| 开发门槛 | 低：写文档 + 可选脚本 | 高：协议实现、认证、部署、运维 |
| 权限 | 不授予任何权限 | 由 Server 侧认证与授权决定 |
| 典型组合 | 在 Server 文档中附 Skill；用 Skill 编排多个 Server | 为 Skill 提供受控的数据与能力入口 |

## 第十一章 安全与权限边界

### 11.1 核心原则：Skill 是内容，不是权限

![安全边界分层](/media/skill-security-boundary.svg)

三条必须记住的边界：

1. **安装 Skill 不建立连接。** Skill 可以说明如何使用某个 MCP 工具，但装上它不会产生这个连接。
2. **Skill 指令不能自动扩大工具或资源权限。** 指令要求某项动作超出授权范围时，应当被拒绝而不是被满足。
3. **真正的边界在 Harness。** 工具是否可用、凭据如何注入、是否需要人工审批、能否访问网络与文件系统，都由运行时决定。

### 11.2 `allowed-tools` 的真实语义

这是最常见的误解来源。

**开放规范层面：** `allowed-tools` 是空格分隔的预批准工具列表，规范明确标注为**实验性**，各 Agent 实现的支持程度可能不同。

**Claude Code 层面：** 它是 Skill 激活期间可**免提示使用**的工具——即预批准，**不是限制**，其他工具仍然可以调用。真正做限制的是 `disallowed-tools`（Skill 激活期间从可用工具池移除，且限制在下一条消息时自动解除）。

结论：**不要把 `allowed-tools` 当安全边界。** 需要硬限制时，用 `disallowed-tools` 或 Harness 层的授权机制。

### 11.3 调用控制与安全的交叉

`disable-model-invocation: true` 不只是触发精度工具，它同时是安全控制手段。有副作用的操作——部署、提交代码、发送消息、修改外部系统——应当默认设为手动触发，理由是：

- 自动触发意味着模型可以在用户没有明确意图时执行副作用操作；
- 触发判定依赖 `description` 的语义匹配，本身有误判概率；
- 手动触发让用户有机会在执行前确认。

### 11.4 注入即不可信

Skill 与记忆都会进入 system prompt，因此属于**不可信输入的持久化载体**。这带来三个要求：

- **防注入。** Skill 内容可能包含试图改变模型行为的指令，尤其是从外部获取的 Skill。
- **防污染。** 错误知识一旦进入长期载体，会持续放大——形成一条记忆或一个 Skill 并不证明性能改善。
- **对来源与版本负责。** 记录 Skill 从哪里来、什么版本、谁审过。

这也是为什么「形成一条记忆或一个 Skill」不能当作优化成果，必须有对照评测（见第七章）。

### 11.5 脚本执行的风险

Skill 可以携带可执行代码，由模型按需调用。这带来两类风险：

- **恶意 Skill 可诱导越权调用或外发数据。** 官方建议只使用可信来源的 Skill，并整体审计其内容。
- **兼容性风险。** 一个 Skill 包可能依赖特定工具、路径、库或运行时行为，换到其他宿主就可能失败或行为异常。

第三方转述的一个实现参考（核验日期 2026-12-05）：有框架把 skill-tool 审批设为默认，并建议生产环境的脚本运行器具备沙箱、资源限制、输入校验与审计日志。这可以作为自建 Skill 执行环境的参考，但**不应当当作已验证的官方标准**。

### 11.6 供应链视角

Skill 目录本质上是内容与软件的供应链，需要两侧共同负责：

| 角色 | 责任 |
| --- | --- |
| 写作者 | 定义清晰的触发条件与边界；说明脚本的依赖与副作用；不把凭据写进 Skill |
| 运营者 | 审查脚本、依赖、权限与来源；只安装可信来源；保留版本与审计记录 |

跨宿主移植时还要额外验证：包依赖的工具、路径、库或运行时行为在目标环境是否可用。

### 11.7 项目中的对应实现

以下机制引用既有项目档案中已记录的 Skills 相关设计，**未在本批重新核验仓库代码**：

- 平台以 API Key 管理能力范围，受理时冻结 Server Revision、工具 Schema、Skill 和执行策略；
- 运行时按冻结授权注册可用 MCP 工具，实际调用边界再次检查权限与凭据；
- 后续 Operation 可以拥有不同能力，**不会因为同属一个 Task 而自动继承上一轮的工具权限**；
- Skill / SOP 提供业务知识和调查方法，**不能自动扩大工具或资源权限**。

这组设计正好对应本章的分层：能力快照解决「这次执行允许什么」，运行时校验解决「实际调用边界」，而 Skill 本身始终不携带权限。

### 11.8 边界清单：什么必须由运行时保证

| 必须由运行时保证 | 原因 |
| --- | --- |
| 工具是否可用、参数是否被允许 | 指令文本无法授予或限制能力 |
| 凭据的持有与注入 | 放进 Skill 文本等于送进模型历史、日志与输出 |
| 沙箱与文件系统、网络边界 | Skill 携带的脚本不应默认获得宿主全部权限 |
| 高风险操作的人工审批 | 审批是控制流，不是提示词 |
| 配置冻结与能力快照 | 保证同一次执行内权限不漂移、可复现 |
| 审计日志 | 事后可追溯「谁在什么授权下做了什么」 |

## 第十二章 官方 code-review 插件案例解析

### 12.1 为什么用它做案例

`anthropics/claude-plugins-official` 仓库里的 code-review 插件是**官方公开源码**的实现案例，它的价值在于把本专题前十一章的原则同时落到一个真实系统里：多 agent 并行、模型分级、置信度与验证过滤、工具权限最小化、引用组织、误报清单。

**必须先声明：这是官方插件案例，不是个人项目经历。** 面试中可以用它讲设计原理，但不能用它代替自己的项目实践（项目关联见第十四章）。

### 12.2 完整流程逐段拆解

以下按当前命令源码（`plugins/code-review/commands/code-review.md`）的 9 个步骤拆解。

**第 1 步：资格检查（haiku）。** 判断是否需要 review，命中任一条件就停止：

- PR 已关闭；
- PR 是草稿；
- PR 不需要代码审查（例如自动化 PR、显然正确的琐碎改动）；
- Claude 已经在这个 PR 上评论过（用 `gh pr view --comments` 检查）。

源码特别注明：**仍然要审查 Claude 生成的 PR。** 这一条容易被忽略——自己生成的 PR 也要过同一套检查。

**第 2 步：收集规范（haiku）。** 返回相关 `CLAUDE.md` 的**文件路径列表，明确要求不返回内容**，包括根 `CLAUDE.md`（如果存在）与被修改文件所在目录下的 `CLAUDE.md`。

**第 3 步：概述变更（sonnet）。** 读取 PR 并返回变更摘要。

**第 4 步：启动 4 个并行 agent 独立审查。** 每个 agent 返回问题列表，每个问题包含描述与被标记的原因（例如「CLAUDE.md adherence」或「bug」）：

| Agent | 模型 | 任务 | 关键约束 |
| --- | --- | --- | --- |
| 1 + 2 | sonnet | 审计 `CLAUDE.md` 合规性（两路并行） | 评估某文件的合规性时，**只考虑与该文件共享路径或父路径的 `CLAUDE.md`** |
| 3 | Opus | 扫描明显 bug | **只看 diff 本身，不读额外上下文**；只报重大 bug，忽略 nitpick 与可能的误报；无法在不读 diff 外上下文的情况下验证的问题不报 |
| 4 | Opus | 找引入代码中的问题（安全、错误逻辑等） | 只看变更范围内的代码 |

每个子 agent 都要拿到 PR 标题与描述，以理解作者意图。

这一步给出硬性的 HIGH SIGNAL 标准（原文）：

> **只报**：代码会编译或解析失败（语法错误、类型错误、缺失导入、未解析引用）；无论输入如何都必然产生错误结果（明确的逻辑错误）；清晰无歧义的 `CLAUDE.md` 违规，且能引用被违反的确切规则。
>
> **不要报**：代码风格或质量顾虑；依赖特定输入或状态的潜在问题；主观的建议或改进。
>
> 如果不确定一个问题是否真实，就不要报。误报会侵蚀信任并浪费审查者的时间。

**第 5 步：逐问题独立验证。** 对第 4 步中 agent 3 与 agent 4 发现的每个问题，启动并行子代理验证。子代理拿到 PR 标题、描述与问题描述，任务是确认这个问题是否真的成立——例如「变量未定义」是否真的在代码中成立、`CLAUDE.md` 的规则是否真的适用于该文件并且真的被违反。bug 与逻辑问题用 Opus 子代理，`CLAUDE.md` 违规用 sonnet 子代理。

**第 6 步：过滤。** 丢掉第 5 步未通过验证的问题，得到高信号问题列表。

**第 7 步：输出到终端。** 有问题就逐条列出简要描述；没有问题则输出 `No issues found. Checked for bugs and CLAUDE.md compliance.`。**如果没有传 `--comment` 参数，到此停止，不发任何 GitHub 评论。**

**第 8 步：列出计划评论。** 仅供自查，确认自己对这些评论感到满意，**不要发布这个列表**。

**第 9 步：发布 inline comment。** 用 `mcp__github_inline_comment__create_inline_comment` 并带 `confirmed: true`：

- 简要描述问题；
- 对小而自包含的修复，给出可提交的 suggestion 块；
- 对较大的修复（6 行以上、结构性改动、跨多个位置），只描述问题与建议，不给 suggestion 块；
- **只有提交后能完全修复该问题时才给 suggestion**，需要后续步骤时不给；
- 每个唯一问题只发一条评论，不重复。

链接格式是硬要求：`https://github.com/owner/repo/blob/[完整 SHA]/path/file.ext#L[起始]-L[结束]`，必须用完整 SHA（不能用 `$(git rev-parse HEAD)` 这类命令替换，因为评论是直接渲染的 Markdown）、必须用 `#L` 记法、必须包含至少 1 行上下文。

### 12.3 三处版本差异

引用这个案例时必须标注来源与时间，因为三处描述对应不同版本：

| 来源 | 描述 |
| --- | --- |
| README（v1.0.0） | 4 个并行 agent（#1、#2 查 `CLAUDE.md` 合规；#3 扫描明显 bug；**#4 分析 git blame/history**）；每个问题打 0–100 置信度分；过滤低于 80 分的问题；rubric 为 0 = false positive、25 = 可能对、50 = 真实但次要、75 = 高置信且重要、100 = 绝对确定 |
| 当前命令源码 | 4 个并行 agent（2 个 sonnet 查合规 + 2 个 Opus 查 bug，**没有 git blame/history agent**）；**没有显式的 0–100 打分步骤**，改为逐问题独立验证 + 过滤未验证通过；共 9 步 |
| 官网插件页 | **5 个独立审查者**：CLAUDE.md 合规、bug 检测、git 历史上下文、历史 PR 评论审查、代码注释验证 |

三者的 agent 数量、第 4 个 agent 的职责、是否显式打分都不同。**混用会得出错误结论**——例如按 README 说「用置信度阈值过滤」，但当前实现里并没有这一步。

### 12.4 原则与实现的对应

| 本专题原则 | code-review 的实现 |
| --- | --- |
| 引用只保持一层深（2.3） | 第 2 步只收集 `CLAUDE.md` 路径，不收集内容 |
| 引用按条件收敛（5.2） | 合规检查只考虑与被审文件共享路径或父路径的规范 |
| 自由度收窄（4.3–4.5） | HIGH SIGNAL 硬标准 + 误报清单 + 逐问题独立验证 |
| 模型分级（8.3） | 资格检查与路径收集用 haiku，摘要与合规用 sonnet，bug 用 Opus |
| 上下文隔离（8.2） | 4 个 agent 并行、各自独立上下文，只回传问题列表 |
| 验证优先（4.6） | 第 5 步用独立子代理复核，不让提出问题的 agent 自己确认 |
| 权限最小化（11.2） | `allowed-tools` 只开放 `gh` 只读操作、评论权限与 inline comment 工具，不能修改代码 |
| 调用控制（3.6） | frontmatter 显式写 `disable-model-invocation: false`，即允许模型自动触发 |

### 12.5 四个值得单独学习的设计决策

1. **收集路径而不是内容。** 把「读哪些文件」和「读什么内容」分开，避免把大量规范塞进上下文，同时保留按路径作用域精确匹配的能力。
2. **给 bug agent 刻意限制上下文。** 第 3 个 agent 明确要求「只看 diff 本身，不读额外上下文」，并要求「无法在不读 diff 外上下文的情况下验证的问题不要报」。这是主动收窄信息源，换取更高的信号纯度。
3. **生成与验证分离。** 提出问题的 agent 不负责确认自己的问题，另起独立子代理复核。这比让同一个 agent「再检查一遍」更有效，因为自我确认的倾向很难靠提示词消除。
4. **工具权限按只读 + 评论收敛。** 审查类 Skill 不需要写代码权限，把它显式排除在 `allowed-tools` 之外。

### 12.6 局限与边界

- **不替代人工审查。** 官方明确把它定位为人工审查的起点；阈值 80 意味着只报高置信问题，其余仍靠人。
- **依赖 GitHub 与 `gh` CLI。** 不是通用的代码审查方案。
- **效果取决于 `CLAUDE.md` 的质量。** 规范写得越具体，合规检查越有效；规范缺失时这部分能力基本失效。
- **阈值是默认值。** 80 是默认阈值，可通过修改命令文件调整，但调高会漏报、调低会回到噪声。
- **README 与源码不一致。** 引用时必须说明依据的是哪一份。

## 第十三章 常见失败模式与排查清单

### 13.1 按症状排查

| 症状 | 可能原因 | 排查动作 | 章节 |
| --- | --- | --- | --- |
| Skill 从不被触发 | `description` 太窄、缺用户原话、缺触发关键词 | 补原话短语与场景枚举；跑触发测试 | 3.2、3.3 |
| Skill 到处乱触发 | `description` 太宽、缺负向边界 | 加负向触发；严重时改手动触发 | 3.2、3.6 |
| 触发了但输出没变化 | 指令与模型默认行为重复；或缺关键约束 | 删掉「不写也能做对」的指令；确认缺口是否真实存在 | 2.5、9.4 |
| 引用文件从没被读 | 正文没写明读取条件；或该文件根本不必要 | 写明「何时读哪个」；或删掉该文件 | 5.2、5.3 |
| 同一引用被反复读 | 这段内容属于主流程 | 内联进 `SKILL.md` | 5.3 |
| 模型只读引用开头 | 长文件无目录；或引用嵌套太深 | 加 TOC；引用拍平到一层 | 2.3、5.2 |
| 模型在多个方案间反复权衡 | 给了太多并列选项 | 指定一个默认 + 一个兜底 | 5.3 |
| 输出忽好忽坏 | 缺 baseline 与 eval，靠感觉判断 | 建 eval 集与 baseline，用全新会话测 | 7.2、7.4 |
| 改完说不清是进步还是退步 | 没有同一套 eval 对照 | 每版用同一套 eval 重跑 | 7.8 |
| 成本或延迟明显上升 | 正文过长、长引用被整篇读入、全部用最贵模型 | 正文做减法；加 TOC；模型分级 | 8.5 |
| 模型升级后效果变差 | 能力提升型 Skill 被模型追平；或依赖隐含条件 | 重跑 benchmark；按 9.4 判断改还是退 | 9.2、9.4 |
| 脚本执行失败 | 依赖缺失、路径错误、错误处理缺失 | 实际运行测试脚本；补依赖说明与错误信息 | 2.4 |
| 在弱模型上失效 | 指令详细程度按强模型写的 | 按最弱目标模型重写，补明确指令与具体示例 | 8.3、8.4 |

### 13.2 动手写之前的五个问题

1. **不写这个 Skill，模型会差在哪里？** 说不出具体失败点，说明还没到写 Skill 的时候——先裸跑真实任务记失败点。
2. **这是能力提升型还是偏好编码型？** 前者要准备好 eval 与退役计划，后者要保证流程描述的准确性（9.1）。
3. **这件事的正确性依赖模型理解吗？** 不依赖就交给脚本、Hook 或工作流引擎（4.1、11.8）。
4. **模型已经知道什么？** 默认假设模型有能力，只补它缺的；每段内容都要能回答「值得它的 token 成本吗」（2.5）。
5. **它会不会变成第二个系统提示？** 如果内容主要是规范、清单、细则，直接外置成 `references/`，正文只留流程骨架（5.5）。

### 13.3 上线前检查清单

官方 skill-creator 检查清单中与上线直接相关的项：

- `description` 具体，包含关键术语；
- `description` 同时写了「做什么」与「何时用」；
- `description` 用第三人称；
- 主指令文件在 500 行以内；
- 细节放在独立引用文件（需要时）；
- 没有时效性信息；
- 术语全篇一致；
- 示例是具体的（不是抽象描述）；
- 文件引用只保持一层深；
- 恰当地使用渐进式披露；
- 工作流步骤清晰；
- 脚本自己解决问题而不是把问题抛回给模型；
- 错误处理明确且有用；
- 没有无法解释的常量；
- 依赖的包已列出并验证可用；
- 脚本有清晰的使用说明；
- 路径全部使用正斜杠；
- 关键操作有校验步骤；
- 质量关键的任务有反馈闭环；
- MCP 工具使用全限定名（`ServerName:tool_name`）；
- 至少创建了 3 个 eval；
- 用所有目标模型测试过（Haiku、Sonnet、Opus）；
- 在真实使用场景中测试过；
- 已纳入团队反馈（如果适用）。

本专题补充的四项：

- 触发测试覆盖了「应该触发」与「不应该触发」两类样本（3.4）；
- 引用文件超过 100 行时已加目录（2.3）；
- 有副作用的操作已设为手动触发（11.3）；
- 已在 `metadata` 里记录 Skill 类型，便于后续按生命周期策略维护（9.6）。

## 第十四章 项目关联

### 14.1 项目中 Skills、MCP、RAG、Harness 的分工

卫星物联网故障诊断 Agent 中，四类能力的分工如下（引自项目档案）：

| 能力 | 对模型而言是什么 | 在故障调查中起什么作用 |
| --- | --- | --- |
| Skill | 领域排查策略与工作约束 | 告诉模型应该如何调查、如何核查证据、何时承认未知 |
| MCP Tool | 有明确名称和参数 Schema 的业务能力 | 查询监控、日志、指标、CMDB、工单等真实信息 |
| RAG | 可主动检索的外部知识 | 查找相似故障、术语、历史处理经验，并保留来源 |
| Harness | 受控执行环境 | 决定能访问哪些工具、保存轨迹、管理上下文、交付报告 |

项目档案给出的关键判断：**Skill 并不是一段替代模型的固定代码。它提供领域方法，模型根据查询结果选择后续动作；MCP 才是访问业务数据的具体接口。RAG 返回的历史经验是调查线索，不是本次故障的直接证明。**

这与本专题的边界完全一致：Skill 提供方法、MCP 提供访问、Harness 决定权限（第十章、第十一章）。

### 14.2 与本专题原则的对应

| 本专题原则 | 项目中的对应机制 | 依据 |
| --- | --- | --- |
| Skill 不授予权限（11.1） | 平台以 API Key 管理能力范围；Skill / SOP 提供业务知识与调查方法，不能自动扩大工具或资源权限 | 项目档案、安全专题 |
| 配置冻结保证可复现（11.8） | 受理时生成不可变能力快照，记录模型、参数、授权工具、Schema、**Skill hash** 与上下文协议版本 | 项目档案 |
| 权限不跨轮继承（11.8） | 后续 Operation 可以拥有不同能力，不会因为同属一个 Task 而自动继承上一轮的工具权限 | 项目档案 |
| 凭据不进上下文（11.5） | 连接凭据由平台管理、传输层注入；业务敏感参数按 Server、Tool、参数名绑定，调用时由运行时补入，不暴露给模型 | 项目档案 |
| 检索按需而非全量注入（2.1） | 检索作为 MCP 工具暴露给 Agent，不是每个请求都固定注入一大段知识，而是根据调查进展主动获取 | 项目档案 |
| 证据可追溯（4.6） | 返回片段携带来源，便于将结论与证据关联；报告包含故障原因、证据引用与处置建议 | 项目档案 |

**Skill hash 进入能力快照**这一点值得单独指出：它把「Skill 内容」纳入了配置冻结范围，使得同一次执行使用的 Skill 版本可复现、可审计。这是本专题第九章生命周期治理在工程上的一个具体落点。

### 14.3 事实边界

这一节必须严格区分三类信息，面试中不能混用。

**项目档案中已记录的：**

- 四类能力的分工与职责边界；
- 专家排查经验整理为 Skills、跨系统查询封装为 MCP 工具、领域知识库补充历史案例；
- 能力快照包含 Skill hash；
- 受理时冻结 Server Revision、工具 Schema、Skill 与执行策略；后续 Operation 不自动继承上一轮权限；
- 典型调查流程的五个环节（定位对象、绑定指标、核验异常、判断影响、知识补充）——档案明确标注「**根据已有案例整理，并非逐字 Skill 文件**」。

**项目档案中未记录的（不得声称）：**

- 具体有多少个 Skill、分别覆盖哪些告警类型；
- `SKILL.md` 的结构、行数、`description` 的具体写法；
- 是否使用 `references/`、`scripts/`、`assets/`，以及引用组织的具体方式；
- Skill 的版本管理、评测方式与退役机制；
- Skill 的加载策略细节（如何被发现、如何注入 Pi 会话）。

**不能用作 Skill 效果证据的数字：**

- 18/19 与 87/88：前者是工程执行状态，后者是 MCP 调用成功情况，**都不是报告准确率**，不能用它们替代业务专家评审指标；
- 多轮任务完成率从 74% 提升到 98%：这是简历记录的上下文工程改善，现行档案未列该实验的逐题分母与完整分组明细，不能与 Token 对照实验合并，也不能归因到 Skill；
- 执行结束的 `completed` 状态本身不代表调查达到了业务质量要求。

### 14.4 面试表述建议

**可以说：** 项目把专家排查经验做成 Skills 而不是为每类告警硬编码工作流，Skill 负责调查方法与证据核查约束，MCP 负责受授权的跨系统查询，RAG 提供历史线索，Harness 决定权限边界并冻结 Skill hash 保证可复现。

**不要说：** 「我们的 Skill 里写了五个步骤」「我们的 `SKILL.md` 有 references 目录」「Skill 让准确率提升了多少」——这些在现有档案中都没有依据。典型调查流程的五个环节是事后根据案例整理的归纳，不是 Skill 文件的原文。

**被追问时的正确处理：** 如果面试官追问 Skill 的编写细节，应当说明现有材料只记录到职责分工与能力快照层面，具体 Skill 文件内容以代码与实际配置为准；然后把话题转到本专题的通用机制上（渐进式披露、description 触发、评测闭环），展示你理解原理而不是编造细节。

## 第十五章 来源与边界

### 15.1 官方来源

| 来源 | 用于核验的内容 | 核验方式 |
| --- | --- | --- |
| [Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)（2025-10-16） | 三层渐进式披露、加载序列、代码执行、开发与评测建议、安全注意事项；6 张官方图 | 抓取 HTML 提取图片地址并下载存档 |
| [Anthropic — Introducing Agent Skills](https://www.anthropic.com/news/skills) | 发布信息、可组合/可移植/高效三属性、跨产品支持、skill-creator | 网页检索 |
| [agentskills.io 规范](https://agentskills.io/specification) | frontmatter 字段约束、三层加载规模、引用一层深、500 行、目录结构 | 网页读取 |
| Anthropic skill-creator（`anthropics/skills`） | 三档自由度、description 写法、引用规则、eval 结构与评测流程、检查清单 | 镜像文档读取 |
| [Improving skill-creator: Test, measure, and refine Agent Skills](https://www.anthropic.com/news)（2026-03-03） | 两类 Skill 分类、eval 的两个用途、benchmark 模式、多 agent 并行评测、comparator agent、description 优化 | 经第三方翻译转述 |
| `anthropics/claude-plugins-official` — code-review README | 4 agent 架构、置信度 rubric、阈值 80、误报清单、配置项 | 读取仓库 README |
| `anthropics/claude-plugins-official` — `commands/code-review.md` | 9 步流程、模型分档、HIGH SIGNAL 标准、验证机制、`allowed-tools`、链接格式 | 读取仓库源码 |
| [Claude Platform — 管理工具上下文](https://platform.claude.com/docs/zh-TW/agents-and-tools/tool-use/manage-tool-context) | 工具搜索、程序化工具调用、提示缓存、上下文编辑；50 个工具约 10–20K token、30–50 个工具阈值 | 网页读取 |
| [Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool) | `defer_loading`、两个搜索工具变体、`tool_reference` 默认最多 5 个 | 网页读取 |

### 15.2 第三方来源

以下内容来自第三方整理或转述，**不作为官方事实**，正文引用时均已标注：

| 来源 | 提供的内容 |
| --- | --- |
| skillmd.com 等 skill 清单站点 | 第三人称是路由信号、触发短语需为用户原话、3–5 个起步、负向触发、不在 `description` 里总结工作流、折叠标量 `>`、超大文件给 grep 模式、三类最小用例（basic / edge / error） |
| 第三方评测经验整理 | 触发测试约 20 条 query、每条跑 3 次取均值、60/40 训练测试拆分；执行轨迹诊断信号表；「某节增益贡献为 0」的实证 |
| 第三方基准转述 | 56% 场景挂着 Skill 未被实际 invoke；三轮 `description` 迭代未超基线；每次调用约 +14 秒与 +12,400 tokens |
| Claude Code 使用建议转述 | 「验证是唯一最有影响力的建议」 |
| Claude Code 2.1.285 实测 | 65 个 MCP 工具首请求 27,184 → 9,722 tokens、整任务节省 46%；`ANTHROPIC_BASE_URL` 指向非官方 API 时 tool search 默认关闭 |
| Claude Code 版本整理 | 2.1.3 起 Skills 与 Commands 统一 |

### 15.3 材料中被更正的内容

| 材料说法 | 核验结论 | 处置 |
| --- | --- | --- |
| SKILL 于 2025-10-16 提出，12 月左右慢慢被市场支持 | 2025-10-16 发布；2025-12-18 发布为跨平台开放标准 | 改为准确时间线（1.5） |
| MCP 一次性塞入所有提示词，Token 消耗高 | 不准确。工具搜索可延迟加载，Claude Code 默认 defer MCP 工具定义 | 改为四类工具上下文管理手段（10.6） |
| Skill 的安全性和稳定性都不如 MCP | 表述不当。Skill 是文档加可选脚本，执行与权限取决于宿主运行时 | 改为职责边界与安全分层（10.1、第十一章） |
| Skills 开发难度低于 MCP，开发速度低很多 | 原文自相矛盾 | 删除 |
| code-review 插件 7 阶段，#4 看 git blame/history，0–100 置信度打分，阈值 80 | 当前命令源码为 9 步、2 sonnet + 2 Opus、逐问题独立验证；README 与官网描述又各不相同 | 按版本分别标注（12.3） |
| 官方无内置评测工具，需自建 | 2026-03 起 skill-creator 已内置 eval 编写、benchmark、多 agent 并行评测、comparator agent | 标注时间线（7.5） |
| `disable-model-invocation` 是 Skill 通用字段 | 是 Claude Code 平台扩展，不在开放标准中 | 明确区分开放标准与平台扩展（1.4） |
| 材料中 Q1、Q2 的 code-review 经历 | 属于材料作者本人经历 | 改为官方插件案例解析（第十二章），项目经历只用既有项目档案（第十四章） |

### 15.4 配图来源与检索结论

**官方图（6 张，其中 5 张已同步到站点 `/media/official/`，全部存档于专题交付目录 `images/official/`）**：全部来自 Anthropic 工程博客，均标注标题、原始出处与核验日期。

| 文件 | 内容 | 是否插入正文 |
| --- | --- | --- |
| `02-skillmd-anatomy.jpg` | 官方 PDF Skill 的 `SKILL.md` 结构 | 是（1.1） |
| `03-bundled-content.jpg` | 引用组织：正文用相对路径点名随附文件 | 是（2.3） |
| `05-context-window-trigger.jpg` | 触发加载序列与真实 Bash 调用 | 是（2.2） |
| `06-code-execution.jpg` | 文档引用脚本、脚本独立执行 | 是（2.4） |
| `01-skillmd-overview.jpg` | Agent + Skills + Virtual Machine 物理结构 | 是（10.1） |
| `04-progressive-disclosure.jpg` | 三层数值表（Level / File / Context Window / # Tokens） | 否，未同步到站点（信息与 2.1 表格重复） |

**自绘图（10 张 SVG，位于 `images/`）**：在完成上述检索后绘制，绘制前已确认对应主题无合适的官方或高质量现成图。检索过程中命中的第三方图（自由度谱系图、Skill/MCP 选型决策树等）因带 AI 生成水印或属风格化插画而未采用。

### 15.5 事实边界声明

- 本专题的机制描述、字段约束、阈值与流程来自官方文档与公开源码，均标注来源与核验日期（2026-12-05）；涉及版本差异时明确适用条件。
- 第三方整理的经验性做法（触发测试规模、训练测试拆分、诊断信号、量化阈值）在正文中均标注为第三方来源，不作为官方标准。
- 官方图中的 token 规模取值为官方文档给出的建议值；第三方论文图中出现的其他数值（如每 skill 约 30 tokens、正文 200–2k tokens）与官方规范不一致，未采用。
- code-review 插件为官方公开案例，不是个人项目经历。
- 第十四章的项目内容仅引用既有项目档案中已记录的机制，未在本批重新核验仓库代码；档案未记录的 Skill 编写细节不得声称。
- 材料中的错误与不严谨表述已在 15.3 逐条更正，未静默修改。
