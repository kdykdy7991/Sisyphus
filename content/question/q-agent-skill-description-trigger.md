{"id": "q-agent-skill-description-trigger", "title": "为什么 Skill 该触发时不触发、不该触发时乱触发？如何写好 description？", "type": "question", "category": "Agent 工程", "date": "2026-12-05", "summary": "description 是唯一触发依据：正文在触发前不可见。讲清两种失败模式的根因、写法规则、触发测试设计与调用控制兜底。", "tags": ["Agent Skill", "description", "触发精度", "上下文工程"], "related": ["agent-skill", "q-agent-skill-boundaries"], "stage": "工程实践", "status": "initial", "source": "用户提供的《3 SKILL》章节截图；补充 Anthropic skill-creator 与 agentskills.io 规范、Claude Code frontmatter 文档；第三方写法共识已标注；核验日期 2026-12-05", "factStatus": "机制与字段约束来自官方文档；写法共识与触发测试规模来自第三方整理；官方 description 优化实证经第三方翻译转述", "updatedAt": "2026-12-05T23:58:00.000Z"}

## 考察知识点

- 三层渐进式披露中只有元数据常驻，正文与资源在触发前不可见
- `description` 是唯一触发依据，因此「何时使用」不能写在正文
- 漏触发（undertrigger）与误触发（overtrigger）的根因与处置
- 写法规则：第三人称、what + when、用户原话短语、负向触发、不总结工作流
- 两层长度上限：开放规范 1024 字符；Claude Code 侧与 `when_to_use` 合并后 1536 字符截断
- 触发测试的正负样本设计
- 调用控制字段作为兜底，以及触发与权限的分离

## 参考回答

我理解 Skill 的触发完全靠 `description`。启动时宿主只把每个已安装 Skill 的 `name` 和 `description` 预加载进 system prompt，正文、`references/`、`scripts/` 在触发之前模型根本看不到。所以「什么时候用我」必须写在 frontmatter——写在正文里没有任何作用，正文是触发之后才加载的。

两种失败模式。漏触发是该用时没用，根因通常是描述太窄、缺少用户真实会说的说法、触发关键词不足；误触发是不该用时乱用，根因是描述太宽、缺负向边界，把相邻任务也吸进来了。

我的写法有几条。第三人称开头，因为 `description` 是被模型当作触发条件来评估的，第一人称读起来像一条执行指令。同时写清「做什么」和「Use when...」。触发短语直接用用户会打出的原话，不要改写成名词短语——`create a hook` 能触发，`hook creation workflows` 可能不能。3 到 5 个短语起步。再覆盖不知道这个 Skill 存在的用户会用的朴素说法，因为他们不会搜索 Skill 名字。然后加负向触发，比如 `Don't use it for Vue, Svelte, or vanilla CSS projects.`

有一个反直觉的点：**不要在 `description` 里总结工作流**。如果描述里已经写了步骤摘要，模型可能跳过正文直接走捷径，把正文里的关键约束丢掉。

长度有两层要分清。开放规范限制 `description` 为 1–1024 字符；Claude Code 侧 `description` 与 `when_to_use` 合并后在 Skill 列表中最多截断至 1536 字符，所以重点词必须靠前。

验证只能靠实测，把 `description` 读一遍觉得写得挺清楚不构成任何证据。我会准备大约 20 条 query，分「应该触发」和「不应该触发」两类。query 要像真人说话，带文件路径、个人背景、口语化表达、缩写和错别字。否定样本要有区分度——用「写个斐波那契函数」当 PDF Skill 的否定样本没有测试价值，因为它离得太远。长度混合，重点放在边界情况。每条跑 3 次取均值，按 60/40 拆训练测试集，用测试集得分选最优，避免对着同一批样本反复改描述导致过拟合。

如果文案压不住误触发，就改调用方式而不是继续改文案：把 `disable-model-invocation` 设为 `true`，改成只有用户能通过 `/skill-name` 手动触发。这个字段是 Claude Code 平台扩展，不在 agentskills.io 开放标准里，跨宿主移植时不能依赖它。

最后一点：触发和权限是两回事。Skill 被触发不等于获得任何新权限，指令文本无法扩大工具或资源范围。

## 深入理解

### 为什么写在正文里无效

| 层级 | 内容 | 加载时机 |
| --- | --- | --- |
| L1 元数据 | `name` + `description` | 启动时预加载进 system prompt，始终在上下文 |
| L2 指令层 | `SKILL.md` 正文 | Skill 被触发后整篇读入 |
| L3 资源层 | `scripts/` `references/` `assets/` | 按需读取 |

推论有两条：所有 when-to-use 信息必须写在 frontmatter；`description` 的 token 成本是常驻的，每个会话都要为全部已安装 Skill 的描述付费，因此要密度优先，不要重复 `name`，不要解释什么是 Skill。

### 好坏描述对比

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

### 改 description 是必要但不充分

- 官方在自家 document-creation Skill 上做描述优化，6 个 Skill 中有 5 个触发准确度提升（官方博客，经第三方翻译转述）——连官方样例都需要专门调触发条件。
- 第三方转述的 Vercel Next.js 16 agent evals 显示，56% 的场景里即便挂着 Skill 也没有被实际 invoke。
- 同一来源提到，有作者做了三轮 `description` 迭代，触发率仍未超过基线。
- 成本要一起算：第三方口径是每次 Skill 调用平均增加约 14 秒和约 12,400 tokens。

结论是描述优化必须配合触发测试与量化指标，且要和「这个 Skill 到底该不该存在」一起判断。

### 调用控制兜底

| 配置 | 效果 | 适用场景 |
| --- | --- | --- |
| `disable-model-invocation: true` | 只有用户能通过 `/skill-name` 触发；同时阻止该 Skill 被预加载进子代理 | 有副作用的操作；触发噪声无法靠文案压住 |
| `user-invocable: false` | 从 `/` 菜单隐藏，只有模型能自动触发 | 背景知识类 Skill |
| 两者同时设置 | **Skill 完全不可达** | 无——这是常见配置事故 |

## 可能追问

**Q1：为什么强调第三人称？**

因为模型是把 `description` 当触发条件来评估的，人称会改变它的解读方式。`Processes files` 读起来像一个待检验的条件，`I process files` 或 `You can process files` 读起来像一条执行指令。这条来自第三方整理的社区共识，官方文档只要求写清 what 与 when。

**Q2：`allowed-tools` 能当安全边界吗？**

不能。它在开放规范里标注为实验性，在 Claude Code 侧的语义是「Skill 激活期间可免提示使用的工具」，即预批准而非限制，其他工具仍然可以调用。真正做限制的是 `disallowed-tools`，或 Harness 层的授权机制。

**Q3：Skill 越来越多时怎么控制描述成本？**

L1 是随 Skill 数量线性增长的常驻成本。控制手段是密度优先：用更少的词覆盖更多触发模式，不重复 `name`，不解释概念，不在描述里写步骤摘要。另外要定期按生命周期审视——一个既不能稳定触发、又不能稳定带来增益的 Skill，团队可能只是在为「安心感」付费。

## 参考来源

- [agentskills.io 规范 — description field](https://agentskills.io/specification)
- [Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)
- Anthropic skill-creator（`anthropics/skills`）
- 第三方整理的写法共识与触发测试实践（已标注为非官方标准）

> 公开资料核查日期：2026-12-05。第三方数据（56% 未 invoke、+14 秒、+12,400 tokens）来自转述，未经独立复现。
