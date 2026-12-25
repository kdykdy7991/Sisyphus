{"id":"q-deepseek-harness-vs-langchain","title":"你最近在关注 Agent 领域的什么新技术？DeepSeek-Harness 和 LangChain 的本质区别是什么？Harness 解决了什么 LangChain 解决不了的问题？","type":"question","category":"Agent 工程","date":"2026-12-25","summary":"以 Harness Engineering 与 DeepSeek-Harness 的 Everything is a Plugin 为切入点，从架构抽象与扩展机制对比 LangChain（标准化抽象、组件/中间件/状态图、LangGraph 编排）与 DeepSeek-Harness（Cordis 插件内核、依赖注入与生命周期、Agent Loop 本身可替换）；并纠正「Harness 解决 LangChain 解决不了的问题」这一前提：LangChain 的 create_agent 与 Deep Agents 本身已是 Harness，真正差异在扩展粒度与实现同一能力的工程成本。","tags":["Harness Engineering","DeepSeek-Harness","LangChain","LangGraph","Deep Agents","Everything is a Plugin","Cordis","依赖注入","生命周期管理","Agent Loop 可替换","技术选型"],"related":["q-agent-harness-research-comparison","q-harness-understanding","q-agent-system-core-modules","q-harness-model-compensation-vs-infra","q-agent-harness-runtime-architecture","q-react-loop-execution","agent-framework-evaluation"],"stage":"技术对比","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-25），参考 DeepSeek-Harness / Cordis 公开架构与 LangChain create_agent / Deep Agents 官方文档","factStatus":"外部面经整理稿与公开资料调研，不是本人面试记录；本人项目底座为 Pi 而非 DeepSeek-Harness 或 LangChain，DeepSeek-Harness 处于预览迭代阶段，回答时须区分公开资料调研与实际生产落地。","updatedAt":"2026-12-25T07:11:00.000Z"}

## 考察意图

这是一道「技术敏感度 + 架构抽象能力」题，暗含一个常见的陷阱。面试官表面问「最近关注什么新技术」，实际想看三件事：是否持续跟踪 Agent 工程化方向（而不是只聊模型与 Prompt）；能否从**架构抽象与扩展机制**而非功能清单层面比较两个框架；最重要的是，能否识别并纠正「Harness 解决了什么 LangChain 解决不了的问题」这个不成立的前提——LangChain 官方同样把 `create_agent` 与 Deep Agents 定位为 Harness，差异在「以多大粒度控制运行机制、实现同一能力要付多少工程成本」，而不是「有没有 Harness 能力」。

## 参考回答

### 最近在关注什么新技术？

最近主要在关注 **Harness Engineering**，尤其是 DeepSeek 开源的 **DeepSeek-Harness**。

我比较关注它提出的 **Everything is a Plugin（万物皆插件）** 的架构理念。它基于 Cordis 构建，将 Agent Loop、会话管理、上下文组装、工具注册等核心能力都进行了插件化拆分。这种设计让开发者能够以更细的粒度组合、替换和扩展 Agent 的运行机制。

### DeepSeek-Harness 和 LangChain 的本质区别是什么？

我认为核心区别在于架构抽象和扩展机制。

LangChain 提供了一套标准化的 Agent 开发框架，通过统一的模型接口、工具抽象、中间件以及 LangGraph 的图编排能力，帮助开发者构建 Agent 应用。

DeepSeek-Harness 更强调运行环境本身的可组合性，通过插件、依赖注入和生命周期管理，将 Agent 的核心运行机制也纳入可替换范围。

![图 1：LangChain 与 DeepSeek-Harness 的默认架构及扩展机制对比，左侧蓝色为 LangGraph 之上的标准 Agent Loop 与 Middleware 扩展点，右侧紫色为 Cordis 插件运行时上独立可拆卸的插件及可替换的 Agent Loop](/media/q-deepseek-harness-vs-langchain.svg)

图 1　LangChain 与 DeepSeek-Harness 的默认架构及扩展机制对比。

| 对比维度 | LangChain | DeepSeek-Harness |
| --- | --- | --- |
| 核心设计 | 标准化抽象与流程编排 | 万物皆插件 |
| 组织方式 | 组件、中间件、状态图 | 插件、服务、依赖注入 |
| 扩展方式 | Middleware、自定义节点、修改执行图 | 注册、组合、替换插件 |
| 核心循环 | 默认提供标准 Agent Loop，可通过 LangGraph 自定义 | Agent Loop 本身也是可替换组件 |
| 设计侧重 | Agent 应用的构建与编排 | Agent 运行环境的组合与扩展 |

### Harness 解决了什么 LangChain 解决不了的问题？

严格来说，这个问题的前提并不完全成立。

Harness 是一种工程理念，LangChain 本身也提供 Harness 能力。官方将 `create_agent` 定位为高度可定制的 Harness，同时推出了集成上下文压缩、文件系统和子 Agent 等能力的 **Deep Agents**。

如果具体比较 DeepSeek-Harness 和 LangChain，我认为 DeepSeek-Harness 的优势主要体现在三个方面：

- **更细粒度的可替换性**：包括 Agent Loop、会话管理在内的核心运行机制都可以独立替换。
- **更统一的扩展机制**：核心能力与外围功能采用统一的插件体系，减少不同扩展机制带来的复杂度。
- **更灵活的运行时管理**：借助 Cordis 的依赖注入和生命周期管理机制，支持插件的动态装卸与依赖管理。

这些能力通过 LangChain 和 LangGraph 也可以实现，但可能需要更多自定义开发。

两者真正的差异在于**实现同一种能力所需要付出的工程成本**，以及**框架允许开发者以多大的粒度控制 Agent 的运行机制**。

## 深入理解

### 为什么「Harness 解决 LangChain 解决不了的问题」是个陷阱

Harness 不是某个框架的专属能力，而是「模型之外，承载循环、会话、上下文、工具、权限与恢复的运行环境」这一类工程理念——见 [你怎么理解 Harness？](#/doc/q-harness-understanding) 与 [一个完整的 Agent 系统通常包含哪些核心模块？相比传统应用多了什么？](#/doc/q-agent-system-core-modules)。LangChain 侧有 `create_agent`（可定制的 Agent Harness）与 Deep Agents（batteries-included Agent Harness，基于 LangGraph 运行时，内置文件系统、上下文管理、子智能体、人在回路审批与技能渐进式披露）。因此不能把「有 Harness」归给 DeepSeek-Harness、把「没有 Harness」归给 LangChain。

高分回答应当先纠正问题前提，再把比较落到**可验证的工程维度**：核心运行机制是否可在配置层替换、扩展机制是否统一、依赖与生命周期如何治理、实现同一定制要写多少胶水代码。这与 [Agent 框架的源码阅读与选型方法](#/doc/agent-framework-evaluation) 中「用同一组最小用例验证关键接口与异常行为，而不是按功能数量排名」一致；与 [你调研过哪些 Agent Harness？如何从架构和工程边界比较它们，并解释为什么选择 Pi？](#/doc/q-agent-harness-research-comparison) 中已记录的 DeepSeek Harness 调研相互印证，但本题聚焦它与 LangChain 生态的**架构抽象差异**，而非四者选型。

### 「核心循环即插件」与「Middleware 拦截循环」的区别

LangChain 的默认 Agent Loop 由框架提供，Middleware 在循环的关键节点插入横切逻辑，复杂控制流则通过 LangGraph 的 StateGraph 编排；循环本身是运行时底座，定制它往往需要改图或重写执行逻辑。DeepSeek-Harness 基于 Cordis，内核只负责插件的注册、依赖接线与卸载时的副作用撤销，模型适配器、工具注册表、会话日志、系统提示词组装乃至 **Agent Loop 本身**（`core/agent-loop` 实现 `core/agent` 接口）都是可替换插件，配置层即可组合。

这解释了图 1 中右侧用虚线轮廓和替换箭头标出 Agent Loop 的原因：它不是一个特权内核，而是众多插件中的一个。Cordis 强调「时空可组合性」——时间维度上卸载要完整撤销注册时的副作用，空间维度上替换要安全传播到依赖方；这也是插件化真正的工程难点，而不只是把功能拆成模块。

### 插件化的代价与选型判断

更细粒度的可替换性并非没有成本：插件契约、版本兼容、依赖图和生命周期管理都会变复杂，调试栈从「怪模型」变成「排查插件接线」；当契约不稳定时，插件只是把耦合从代码搬到了配置。这些是 [你调研过哪些 Agent Harness？如何从架构和工程边界比较它们，并解释为什么选择 Pi？](#/doc/q-agent-harness-research-comparison) 中「插件架构有什么代价」与「没有稳定契约时插件只是把耦合从代码移到配置」的延续，也与 [如果模型突然变强十倍，你这套系统里哪一部分可以直接删掉？哪一部分删不掉？为什么？](#/doc/q-harness-model-compensation-vs-infra) 中「工程基础设施删不掉」的判断相关：无论选哪个框架，会话、授权、恢复与执行控制面都要自己治理。

回答本人项目时，应说明实际底座与理由：本项目基于 Pi 的执行循环与工具会话能力，外部自建 Router 与业务治理层，并未在生产中使用 DeepSeek-Harness 或 LangChain；DeepSeek-Harness 与 Deep Agents 属于公开资料调研与架构对照，不是同条件性能实测。

## 证据边界

以上为他人面经问答的归纳框架，不是本人面试记录。DeepSeek-Harness 基于 Cordis 的「Everything is a Plugin」架构、LangChain 对 `create_agent` 与 Deep Agents 的 Harness 定位，均可由双方公开文档核实；但 DeepSeek-Harness 处于快速迭代的开发者预览阶段（Cordis 与 dsh 均提示 API 尚未稳定、可能有破坏性变更），具体插件清单与接口应以面试当时的官方仓库为准。文中「三方面优势」是架构特性层面的比较，不是同模型、同工具、同任务集下的量化实测；本人项目底座为 Pi，回答时须明确区分公开资料调研与实际生产落地。
