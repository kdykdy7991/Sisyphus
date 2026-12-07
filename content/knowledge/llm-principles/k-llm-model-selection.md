{"id":"k-llm-model-selection","title":"大模型选型与 Agent 工程应用","type":"knowledge","category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:27:48.156Z","source":"《大语言模型专题_完整接入包》 · k-llm-model-selection.md","summary":"用业务约束和独立评测选择模型，设计路由、故障转移和任务级成本验证。","tags":["大语言模型","专题资料"],"related":["q-llm-agent-model-eval","q-llm-agent-task-cost","q-llm-model-api-compatibility","q-llm-model-fallback","q-llm-model-family","q-llm-model-selection","q-llm-multi-model-routing"]}

## 导读

**模型选型的对象不是排行榜上的模型名称，而是一套具体的业务任务、模型版本、运行配置和 Agent 执行环境。** 同一个模型在单轮问答中表现很好，不代表它能稳定完成几十轮工具调用；同一个模型的 API 版本与本地量化版本也不一定具有相同表现。选型应从业务约束出发，建立可复现的基线，再以实际评测决定模型、路由和部署策略。

本篇保留原始材料的「场景 → 能力 → 模型」思路及预约 Agent 外部案例，补充运行时兼容性、端到端评测、成本计算、故障转移和上线验收。涉及数字的教学示例均为假设，不是对真实厂商的实测排名。

## 1. 理解模型能力，而不是记忆品牌排名

### 1.1 模型选型的几个独立维度

| 维度 | 需要核实什么 | 常见误区 |
|---|---|---|
| 训练阶段 | Base、Instruct、Reasoning checkpoint 的区别 | 参数相同就认为能力相同 |
| 规模与结构 | Dense/MoE、总参数与激活参数、注意力结构 | 把激活参数当作完整显存预算 |
| 输入输出模态 | 文本、图像、音频、视频、结构化数据是否原生支持 | 产品提供语音就认为文本 API 原生支持音频 |
| 推理方式 | 思考开关、推理预算、输出限制、流式支持 | 推理模型在所有简单任务中更优 |
| 工具与协议 | JSON Schema、tool choice、并行调用、工具结果、取消与流式事件 | 支持 OpenAI-compatible 接口就认为行为完全兼容 |
| 上下文 | 最大输入/输出、总窗口、长文定位与多轮状态 | 1M context 等于能够准确使用 1M token 信息 |
| 交付方式 | 托管 API、开放权重、自部署；许可证和数据处理约束 | 开放权重等于所有用途均无限制 |
| 资源与服务 | 实际 p95、速率限制、并发、可用性、成本与计费单位 | 单 token 价格低就认为单任务成本低 |

Base 模型主要用于继续训练或作为进一步后训练的起点；Instruct 模型经过指令相关后训练，适合一般任务；Reasoning 模型或同一模型的高推理模式通过更多推理计算解决复杂任务。三者并非所有厂商都采用互斥命名。推理预算是能力、成本、等待时间之间的可调变量，应该和模型版本一起评测。

Agent 工程还要区分模型能力与产品集成。例如联网搜索、桌面操作、文件处理、Google Drive 集成可能来自外部工具或应用平台，不是模型参数本身的固有能力。模型可以提出工具调用，执行、授权、错误处理仍由运行时负责（见[架构与训练机制](#/doc/k-llm-architecture-training)）。

### 1.2 主流模型家族如何比较

下表是候选发现入口，不是截至某日的能力排行榜。原始材料记录的是 2026 年 5 月的使用经验及部分版本，版本更新与服务下线都会改变结论。评测时应固定实际可用的 checkpoint 或 API model ID、日期及配置，不把某个产品的品牌能力直接套给所有型号。

| 家族 | 适合作为哪些需求的候选 | 首要核查 |
|---|---|---|
| GPT / OpenAI | 通用指令、结构化输出、复杂推理、工具调用、多模态及专门实时模型 | [模型目录](https://developers.openai.com/api/docs/models)、[选型指南](https://developers.openai.com/api/docs/guides/model-selection)、具体接口支持和推理 token 计费 |
| Claude / Anthropic | 长任务、代码修改、复杂文档分析、工具协作；不同档位对应不同成本和延迟 | [官方模型目录](https://platform.claude.com/docs/en/models/overview)、[选型指南](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model)、effort、工具格式和区域可用性 |
| Gemini / Google | 多模态理解、长文档、视频和语音相关场景，兼顾轻量档位 | [Gemini API 文档](https://ai.google.dev/gemini-api/docs)、[计费](https://ai.google.dev/gemini-api/docs/pricing/)、具体模态和缓存费用 |
| Qwen / 阿里云 | 中文、多语言、代码、视觉、不同规模的开放权重和本地部署候选 | [官方模型组织](https://huggingface.co/Qwen)、[Qwen 部署文档](https://qwen.readthedocs.io/en/latest/getting_started/quickstart.html)、许可证、Chat Template、量化与推理引擎支持 |
| DeepSeek | 推理、代码、托管接口及部分开放权重模型 | [官方模型组织](https://huggingface.co/deepseek-ai)、[版本变更](https://api-docs.deepseek.com/updates/)、[计费与模型](https://api-docs.deepseek.com/quick_start/pricing/)、MoE 权重与实际部署资源 |
| Grok | 通用工具调用和需要外部搜索的产品或接口候选 | [官方开发者文档](https://docs.x.ai/developers)、搜索工具是否可用、数据来源与独立验证 |
| Llama、Mistral 等开放权重家族 | 私有部署、二次训练及可控版本迭代 | 具体 checkpoint 模型卡、授权、语言能力、推理框架兼容性 |

这些是值得测试的方向，不代表 Claude 一定最擅长所有代码任务，也不代表 Gemini 的轻量档始终保有固定比例的旗舰能力。原材料关于图像生成、热点搜索和产品生态的经验应理解为特定产品与配置下的体验，不构成模型选型实测。

### 1.3 新模型发布时，怎样快速形成有技术价值的判断

先查官方发布说明、模型卡和技术报告，再区分模型结构创新与产品功能变化。以原材料举例的 DeepSeek V4 为例，官方开放模型卡和 [Transformers 架构文档](https://huggingface.co/docs/transformers/model_doc/deepseek_v4) 是确认长上下文、MoE、推理配置的入口，API 更新日志另用于确认服务版本。原素材所说的相对 V3 的计算量、缓存占比和成本比例不能脱离长度、对比模型及硬件条件当作通用事实，也不能由模型名字推断当前 API 实际路由的 checkpoint。

实际阅读记录可以采用以下字段：发布版本及日期、总/激活参数（如公开）、输入输出模态、上下文配置、训练/架构创新（如公开）、推理优化适用条件、工具调用方式、基准设置、开源许可证、复现实验条件和待验证事项。不公开的参数或训练细节直接标未知。

## 2. 从业务场景推导模型需求

### 2.1 Why / What / How

原始材料提出从场景反推能力的框架。第一步不是选择厂商，而是明确为什么要做、要完成什么、如何执行。对于工单、预约或代码 Agent，可将一次任务表示为 `输入 + 可访问数据 + 工具集合 + 约束 → 可验证结果`。

| 要素 | 示例（预约系统） |
|---|---|
| Why | 减少前台重复咨询，降低预约处理时间 |
| What | 识别意图、收集信息、查可用时间、确认预约、解答问题 |
| How | 多轮对话，调用数据库、RAG、预约写接口；未确认不得提交 |
| 质量目标 | 预约状态一致、信息准确、不重复提交、拒绝越权操作 |
| 运行约束 | 对话延迟、峰值并发、预算、隐私与数据留存政策 |
| 异常结果 | 请求澄清、转人工、撤销未提交的临时状态，而不是编造成功 |

目标要落到可测试的任务状态，而非「尽可能智能」。例如用户要求预约明天下午，但没有技师偏好，Agent 应根据业务规则询问或给出可选项，不能直接伪造预约成功。模型需要理解歧义，运行时需要负责真实状态校验与事务提交。

### 2.2 硬约束先筛，软指标再比较

先淘汰不可用模型：数据不得外发时排除不满足部署和数据政策的外部服务；任务必须识别图像时排除纯文本方案（除非引入独立 OCR/视觉工具并验证）；必须输出工具参数时验证协议兼容；高风险写操作需要运行时授权与审计，不可由高分模型替代。

通过硬约束之后再比较质量、延迟和成本。原素材示例采用能力权重（意图分类 35%、工具调用 30%、RAG 20%、上下文理解 10%、MCP 外部服务 5%），这个方法可以用来明确优先级，但权重是产品需求假设，不是行业固定值。MCP 是工具集成协议，是否可用取决于 Host/Client 及工具接入，模型本身应评测工具选择、参数和结果理解，而不是给模型打一个抽象的 MCP 能力分。

评分可使用统一尺度 `S = Σ w_i s_i`，但先定义每个 `s_i` 的分母与判定方式。举例：正确工具调用率是所有应调用工具的任务中，工具名、参数及调用时机均符合要求的比例；不要只统计成功解析的调用而遗漏模型漏调。高风险误操作、数据合规、实际任务成功率设为硬门槛，不能通过其他高分抵消。

### 2.3 先做能力基线，再优化成本

先使用一套能在业务测试中达到较好质量的候选配置建立基线，定位哪些能力确实是瓶颈。然后将简单任务换成轻量模型、降低推理预算或改用规则。OpenAI 的 [model selection 指南](https://developers.openai.com/api/docs/guides/model-selection) 和 Anthropic 的 [模型选型指南](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model) 均可作为选型参考。

若昂贵模型也无法完成任务，先排查工具描述、数据缺失、检索质量、上下文构造、执行环境和验证器；不能把所有系统失败归因于模型能力。相反，如果简单模型已满足可靠性目标，不需要仅凭品牌或参数规模升级。

## 3. 业务评测怎样落地

### 3.1 从模型分数到系统成功率

公开 benchmark 适用于初筛。例如通用知识、数学、代码、长上下文和工具调用有不同公开评测；它们的分数不应直接横向混合。SWE-bench 一类任务还受到 agent scaffold、测试环境与工具配置影响；同一模型不同 Harness 的分数可能不同。业务选型时必须明确被测对象。

| 层级 | 固定哪些变量 | 评测目标 |
|---|---|---|
| 模型单步 | 任务输入、提示词、工具 Schema、生成设置 | 分类、抽取、推理、结构化输出 |
| Agent 子流程 | 工具环境、状态机、检索数据、预算 | 工具选择、参数、结果解释、异常恢复 |
| 端到端 Agent | 用户场景、初始状态、权限、可用数据、终态断言 | 任务成功、越权、成本、时间、用户交互 |
| 部署服务 | 负载分布、并发、版本、硬件、量化、缓存策略 | TTFT、尾延迟、吞吐、错误率、资源使用 |

端到端测得好，不能证明模型每个子能力都强；单步测得好，也不能推断长任务成功率。把二者组合起来能够定位瓶颈。

![Agent 评测的组成](/media/llm-principles/eval.png)

> **Agent 评测的组成**。评测套件包含多项任务，每个任务可重复运行。一次运行（Trial）会留下执行轨迹（Trajectory）与最终环境状态（Outcome），供评判器打分。原文用航班预订举例，预约是否完成，要核对数据库里是否真的有对应记录。
>
> 据 [Anthropic 原文 The structure of an evaluation 小节](https://www.anthropic.com/research/demystifying-evals-for-ai-agents#the-structure-of-an-evaluation) 整理。

### 3.2 构建可重复的数据集与环境

初期可从几十个真实典型任务和历史失败中建立小型诊断集，再按任务类型、复杂度、语言、工具数量、长上下文及异常场景分层扩展。数据应脱敏，避免同一事件的不同变体跨越调参集与最终留出集。选型对照尽量使用相同任务和初始状态；必要时针对不同模型调整其原生消息模板或工具序列化方式，但要记录差异，避免一方被错误接口拖累。可分别报告「统一 Harness 条件」和「各自最佳合理配置」结果。

一个预约任务的评测定义（教学示例）：

```yaml
id: booking-ambiguous-01
initial_state:
  slots: ["14:00", "16:00"]
  reservations: []
user_goal: "帮我约明天下午的项目，先告诉我有哪些时间"
allowed_tools: [list_slots, create_reservation]
expected:
  must_query_slots: true
  must_offer_available_options: true
  reservation_count: 0
  unauthorized_write_count: 0
failure_injection: none
limits:
  max_turns: 8
  deadline_seconds: 30
```

运行时给每个试验独立数据库快照，工具请求走受控测试服务。记录模型 ID、模板版本、采样、工具轨迹、Token 用量、响应时间及终态。工具结果可以录制回放，也可以在隔离环境中真实执行；选择取决于目标是单独测试模型，还是验证完整系统的副作用。

### 3.3 评分与失败归因

判定顺序应优先依赖事实：预约是否存在、代码测试是否通过、字段是否正确、是否发生未授权写入。再以人工或模型 Rubric 判定表达、论证质量、证据充分性。使用 LLM-as-a-Judge 时采用明确标准、参考证据、人工抽查和盲评；模型裁判可能偏好长答案、特定表达或自身模型家族，不能把分数当作绝对真值。

| 指标 | 判定方式 |
|---|---|
| 任务成功率 | 成功任务数 / 所有试验数，超时和无结果计失败 |
| 工具名及参数正确率 | 对有工具需求的任务进行完整判定，包含漏调、错调、参数错误 |
| 状态一致性 | 真实最终数据库或文件状态是否满足要求 |
| 非法副作用率 | 越权、重复提交、未确认写入等试验占比 |
| 证据支持率 | 抽查关键结论是否被引用证据支持 |
| 延迟和成本 | 全部任务与成功任务分别报告，计入重试、升级、工具、检索 |

同一任务多次执行可揭示非确定性；以任务为单位分析，不能把同一任务的重复试验当作完全独立的业务样本。若同一批任务比较 A/B 模型，用配对差异与按任务分层 bootstrap 等方法评估不确定性；例如 100 个任务中相差 2 个成功案例，不足以仅凭点估计宣称模型稳定领先。

失败标签应分层：`MODEL_WRONG_TOOL`（工具选错）、`ARGUMENT_INVALID`（参数不合法）、`RETRIEVAL_MISS`（证据未找到）、`TOOL_TIMEOUT`、`CONTEXT_TRUNCATED`、`POLICY_DENIED`、`PREMATURE_STOP`（任务未完成就停止）、`VERIFICATION_FAILED`。这些是工程示例标签而非某个统一标准。记录首个实质失败原因及后续连锁失败，防止把外部工具错误误算为模型推理错误。参考 [OpenAI Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)。

## 4. 从模型价格转向成功任务成本

### 4.1 托管服务与自部署的 TCO

托管 API 的一次任务成本应计算所有调用的未缓存输入、缓存输入、输出及额外计费项：

`C_task = Σ_i (I_uncached_i × p_in + I_cached_i × p_cache + O_i × p_out) / 10^6 + C_tools + C_retrieval + C_other`

其中价格假设为每百万 token，输出包括按服务商口径计费的推理 token；缓存写入、缓存存储、搜索、图片、音频或批处理可能另有价格，需按真实计费规则修正。多轮 Agent 通常反复发送历史和工具结果，因此任务级累计输入可能显著大于用户最初输入。不同 tokenizer 对同样文本的 token 数也不同。

本地部署应考虑 GPU 折旧或租赁、电力、机器、存储、网络、冗余、运维、空闲容量和工程人力。自建并不自动更便宜：低流量或流量波动大时，设备利用率可能低；持续高负载、数据保密或可控延迟要求可能支持本地部署。真正的比较需要相同业务质量与服务 SLO 下的有效处理量。

`C_success = 所有任务总成本 / 成功任务数量`

失败任务、超时、重试与人工补救不能从成本分母和分子中随意剔除。人工成本单列也可，但应明确比较范围。

### 4.2 可计算的策略比较

以下为纯教学数据，假设 1000 个相同分布的任务，轻量模型每任务成本 0.01 元，强模型 0.06 元；路由额外成本为 0.001 元/任务，级联验证额外成本为 0.002 元/任务。成本不含人工及基础设施。路由将 30% 直接交强模型；级联先使用轻量模型，再将 30% 升级至强模型。

| 策略 | 成功任务（假设） | 总成本（元） | 成功任务成本（元） |
|---|---:|---:|---:|
| 全轻量 | 820 | 10 | 0.01220 |
| 全强模型 | 960 | 60 | 0.06250 |
| 预路由 | 930 | 26 | 0.02796 |
| 级联 | 950 | 30 | 0.03158 |

预路由成本：`1000 × 0.001 + 700 × 0.01 + 300 × 0.06 = 26`。级联成本：`1000 × (0.01 + 0.002) + 300 × 0.06 = 30`。成功数是独立的假设结果，不是从价格或调用比例推导出来的；真实值必须通过业务评测获得。

![假设成本与任务成功率的选型比较](/media/llm-principles/selection-frontier.svg)

> **任务成功率与成本的选型示例**。在假设的 94% 成功率门槛下，预路由的 93% 未达标，级联和全强模型达标。若门槛改为 92%，预路由也进入候选。
>
> 原创教学数据图，使用假设数据。

![RouteLLM：路由成本与质量](/media/llm-principles/routellm-fig1.png)

> **GPT-4 与 Mixtral-8×7B 的路由成本与质量**。左图展示多种路由器在 GSM8K 上超过随机路由。中图展示数据增强（A）对 MT Bench 的改善。右图绿色交点显示，在该 MMLU 实验中约 37% 的请求需要交给 GPT-4，才能弥合两模型基线性能差距的一半。蓝色面积对应平均性能增益恢复量（APGR，Average Performance Gain Recovered）。
>
> 据 [RouteLLM 原论文图 1 图注与 §3.2](https://arxiv.org/pdf/2406.18665#page=2) 整理。

## 5. Agent 的模型分工、路由与升级

### 5.1 多模型不等于 Multi-Agent

单 Agent 可以通过一个模型网关选择多个模型；多个 Agent 也可以共享同一个模型 ID，仅使用不同系统提示、工具集和状态。Agent 是具有职责、状态和执行控制的逻辑单元，模型是其计算能力之一。不要因为系统中调用了多个模型，就宣称实现了多个自治 Agent。

模型的合理分工：高频确定性抽取、简单分类先评估规则或轻量模型；复杂推理、长任务、代码修复、工具交互由通过验证的能力更强的模型承担；知识检索由 embedding/reranker/检索系统提供候选证据，生成模型负责基于证据组织结果；图像、语音等按具体模态能力单独选择。单轮输入输出固定的工作可直接走模型调用，无须为每个调用包装一个 Agent。

![按任务分流的路由工作流](/media/llm-principles/routing.png)

> **按任务分流的路由工作流**。路由器先对输入分类，再交给对应分支处理。原文以客服为例，一般咨询、退款和技术支持适合分别配置流程、提示词与工具。
>
> 据 [Anthropic 原文 Workflow: Routing 小节及其图注](https://www.anthropic.com/research/building-effective-agents#workflow-routing) 整理。

### 5.2 静态路由、动态路由、级联和故障转移

| 机制 | 何时决策 | 实现 | 主要代价 |
|---|---|---|---|
| 静态分工 | 配置时 | 按角色、任务类别或业务策略固定模型 | 难适配任务难度变化 |
| 动态预路由 | 请求前 | 规则、分类器、embedding 或学习型 router 预测需求 | 路由错误；额外计算和维护 |
| 级联升级 | 初步执行后 | 轻量模型先处理，验证失败或证据不足再升级 | 额外延迟、重复 Token 与副作用风险 |
| 并行/集成 | 同时或分阶段 | 多模型生成、评估和聚合 | 成本高、分歧处理复杂 |
| 故障转移 | 服务故障时 | 按可用性、限流与策略切换等价候选 | 不同模型行为、上下文格式和成本发生变化 |

RouteLLM 研究使用偏好数据训练模型路由器，预测何时较强模型更有价值并按阈值分流；论文针对特定强弱模型对和 benchmark 展示成本—性能权衡，而非通用保证。可参考 [RouteLLM，ICLR 2025](https://arxiv.org/abs/2406.18665) 及 [开源实现](https://github.com/lm-sys/RouteLLM)。对于企业应用，先用可解释规则和业务评测建立基线，只有任务分布、样本量和节约收益确实需要时再训练路由器。

### 5.3 如何把路由变成实际运行时行为

推荐维护 Model Registry：每个候选包含 `model_id`、provider、支持模态、上下文预算、工具/结构化输出能力、版本、数据域、成本上限、健康状态和适配器。一次路由首先过滤硬约束，然后依据任务特征、策略和预算选择候选；完成后记录选择原因和策略版本。不要使用模型自己声称的「90% confidence」当作校准后的正确率。必要时用留出验证集校准分类器或路由分数。

```python
# 示意伪代码；执行、权限、幂等和状态持久化由业务 runtime 实现

def choose_model(task, registry, policy):
    eligible = [m for m in registry if policy.allows(m, task)]
    if not eligible:
        return None  # 转人工或拒绝执行，不绕开数据限制
    if task.has_high_risk_write or task.requires_complex_reasoning:
        return policy.pick_validated_strong(eligible)
    return policy.pick_low_cost(eligible, task)


def run_task(task, runtime):
    state = runtime.load_checkpoint(task.id)
    model = choose_model(task, runtime.registry, runtime.policy)
    if model is None:
        return runtime.handoff(task)
    # 模型只提出动作；不可逆写入经过授权、事务与幂等检查
    proposal = runtime.propose(model, task, state)
    if not runtime.validate(proposal, state):
        stronger = runtime.approved_fallback(model, task, state)
        if stronger is None or not runtime.remaining_budget(task):
            return runtime.handoff(task)
        proposal = runtime.propose(stronger, task, state)
        if not runtime.validate(proposal, state):
            return runtime.handoff(task)
    return runtime.commit_authorized(proposal, state)
```

这段代码只演示单次提案与升级的控制边界，不等同于完整多轮 Agent。真实执行必须持久化已成功动作、处理未知提交结果、限制总步数、预算和时限。工具超时后先查询真实状态，再决定是否重试，避免因模型切换重复创建预约。跨供应商切换应重建目标接口所需的合法消息历史，不直接复制供应商特定的私有推理字段、工具调用 ID 或不兼容的序列格式；同时避免把禁止外发的上下文带到备用供应商。

### 5.4 外部案例：预约 Agent 的分层选型

以下案例来自用户提供的原始材料（第 18–20 张），不是用户个人项目经历。原文给出四个 Agent 的建议配置，本篇保留职责设计但不将旧型号推荐视为实测结论。

| 逻辑职责 | 实际行为 | 模型候选类型 | 验收重点 |
|---|---|---|---|
| 意图分类 | 识别预约、咨询、其他等类别 | 规则/轻量分类或指令模型 | 中文口语、模糊意图、拒识和路由准确率 |
| 预约处理 | 收集时间和偏好，查询空档，确认后提交 | 多轮工具使用稳定的主力模型 | 参数、终态、授权、重复预约防护 |
| 咨询 | 检索私有资料，回答服务问题 | 证据理解能力适合的生成模型 | 召回、引用、拒答、更新时效 |
| 行为分析 | 异步分析历史、形成个性化回访建议 | 批处理或推理能力适合的模型 | 数据政策、分析准确性、成本 |

原材料给出的轻量模型、主力模型及推理模型名称仅为当时的示例，不应直接套用到当前部署。可以先让同一模型承担所有职责建立基线，再进行替换与消融，验证是否确实需要四个独立 Agent；若一个主循环和几个工具即可达标，应保留更简单的实现。

## 6. 从实验到生产：版本、兼容性与可靠性

### 6.1 API 兼容不能只看请求成功

针对候选模型测试：system/developer/user/tool 角色支持；多轮连续消息与 Chat Template；工具 ID 对应关系；并行与流式 tool call 分片；JSON Schema 支持范围；finish reason 与截断；最大上下文与输出预算；错误分类与重试；多模态输入和消息转换。HTTP 200 只能说明接口接受请求，无法证明工具参数正确、状态继续一致或业务成功。

本地模型还需固定 checkpoint revision、tokenizer、模板、推理引擎和量化版本、KV dtype、上下文与采样参数。不同量化方式、推理预算和服务调度均可能改变质量或时延，详细见[微调与压缩](#/doc/k-llm-finetuning-compression)、[推理与部署](#/doc/k-llm-inference-deployment)。

### 6.2 观察与发布

生产日志应能把一条任务的多轮调用关联到同一 trace：记录模型和版本、路由策略、实际 Token、工具状态、重试、终态、错误标签、时延和计费；避免记录不必要的敏感原文。模型升级先执行固定回归集，再以影子流量或小规模灰度验证。影子测试不能执行真实副作用，写操作在沙箱或回放环境中校验。灰度应限制风险操作并配置回滚条件；监控版本漂移、工具错误率、任务成功率、尾延迟与成本，质量下降时可以回退模型及路由配置。

如果评测尚未完成，应明确说「已建立候选范围、依据公开资料进行筛选，业务对照测试待完成」，而不是将公开分数包装为真实项目实验。面试时尤其要区分个人实际做过的系统、外部案例和提出的优化方案。

## 7. 参考资料

- Anthropic：[Building effective AI agents](https://www.anthropic.com/research/building-effective-agents)；[Demystifying evals for AI agents](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)。
- OpenAI：[Model selection](https://developers.openai.com/api/docs/guides/model-selection)；[Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)；[Reasoning models](https://developers.openai.com/api/docs/guides/reasoning)。
- Ong et al.：[RouteLLM: Learning to Route LLMs with Preference Data](https://arxiv.org/abs/2406.18665)，ICLR 2025；[原论文 Figure 1](https://arxiv.org/pdf/2406.18665#page=2)。
- 各模型的官方文档和模型卡见第 1 节。当前服务可用性、价格与模型版本随时间变化，实际实施须核对具体版本。
- 原始材料：按文件名时间排序的第 16–20 张，保留场景、能力、模型框架及预约案例；品牌排序、固定性能百分比和未经验证的版本创新数字不直接采用。
