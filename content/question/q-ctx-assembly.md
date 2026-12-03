{"id":"q-ctx-assembly","title":"每次 LLM 推理前，Harness 如何组装上下文并分配 Token 预算？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-01","summary":"第七批面经整理：每次 LLM 推理前，Harness 如何组装上下文并分配 Token 预算？","tags":["上下文装配","System Prompt","工具定义"],"related":["context","ctx-memory","q-context"],"stage":"核心原理","status":"initial","source":"原始技术知识库 K003、K190 推演\nraw_result3 面经出现频次：1 份面经，1 处原问\n25_字节跳动火山引擎.md:47，原条目 359-3。该出处的上级提问为 长时间运行的研发 Agent 如何组织和维护会话？。\n　每一轮对话的上下文具体由哪些部分构成？除了压缩后的消息和记忆，还包括什么？；用户提供的第七批面经审核稿","factStatus":"通用原理","followups":[],"updatedAt":"2026-12-03T06:51:58.000Z"}

## 参考回答
上下文不是数据库里的全部历史，而是本次请求实际送入模型的 token 序列。每次 ReAct 循环之前，我会根据冻结的运行配置，准备系统指令、已授权工具定义、任务目标、适用 Skill、当前状态或 Handoff、必要的历史和最新工具结果。外部检索和工具输出是数据，不应被提升为系统指令。不同模型的 chat template、role 和工具协议可能不同，因此最终由模型适配器进行序列化和 Token 计数。

预算上先为输出和安全余量预留空间，再对必需内容、近期完整交互和可选证据分配额度。如果超过预算，优先裁剪可选检索结果、折叠旧的已完成交互或缩减工具返回范围；任务约束、未完成工具调用和关键证据不能随意删除。窗口变长并不等于成本下降，每轮重复发送增长中的历史会使累计输入量快速膨胀，Prefix Cache 只能减轻匹配前缀的计算，不能替代上下文治理。

## 深入理解
### 3.1 组装的是角色消息，不是拼字符串

![上下文预算与消息组装](/media/batch07-assembly-budget.svg)

稳定部分通常包括系统策略、工具 schema、适用 Skill 指令；任务部分包括工单目标、约束、Handoff 和历史；动态部分包括最新的用户输入、模型工具调用与匹配的工具结果。具体顺序必须遵守提供商 API、模板和工具协议。例如最新工具消息要紧跟相应调用组，不能为缓存将所有 tool result 随意放到尾部。检索内容以数据角色或边界明确的结构注入，不能将第三方文档中的“忽略之前指令”当作系统规则。

一个示例预算：模型窗口 262,144，预留输出 16,384、安全余量 2,048，可用输入上限 243,712。这里是演算，不是现有项目的最大输出配置。假设系统和工具 8,000、目标和 Skill 4,000、Handoff 4,000、历史 210,000、最新结果 24,000，合计 250,000，必须至少减少 6,288 tokens，且应留出下一轮工具增长空间。服务端可能另有输出上限或模型特定限制，需取有效最小值。

```python
def assemble(run, history, latest_input):
    policy = frozen_config(run)
    tools = authorized_tool_schemas(run)
    groups = project_history(history, run.handoff)
    messages = build_role_messages(policy, groups, latest_input)
    limit = effective_context_limit(policy) - output_reserve(policy) - margin(policy)
    while count_rendered_tokens(messages, tools, policy) > limit:
        # 按优先级缩减可选内容或折叠完整旧交互组
        groups, changed = shrink_complete_groups(groups)
        if not changed:
            raise ContextBudgetExceeded()
        messages = build_role_messages(policy, groups, latest_input)
    validate_tool_call_pairs(messages)
    return model_adapter_request(policy, messages, tools)
```

实际 Token 计数需包含角色标记、工具 schema、模板控制 token、多模态 token 及模型特殊规则；不能只把正文字符数除以四。历史中已包含 latest_input 时不要再次追加。上下文投影不负责批准高风险工具；权限仍由执行器决定。配置及模板版本应可追溯，避免同一逻辑输入因模板改变导致回归。

### 3.2 为什么窗口很长还可能不够？
假设初始固定输入 S=6,000，之后每轮净新增 d=4,000 tokens。第 i 次调用输入 P_i=S+(i-1)d。n 次调用累计输入：

$$\sum_{i=1}^{n}P_i=nS+d\frac{n(n-1)}2$$

10 次调用最后一次仅 42,000 tokens，但累计 240,000 tokens。若每次增长量不恒定，直接对真实请求用量求和。输入上下文接近上限时还必须给本轮输出预留空间；模型在长上下文中也可能难以定位关键事实。普通全注意力 prefill 的注意力部分随长度近似二次增长，decode 每步访问历史 KV 的成本会随长度增长，具体耗时由模型结构、缓存、硬件、批处理和调度决定；不能直接把输入量的公式当作墙钟时间公式。

![单轮上下文与累计输入的不同增长](/media/batch07-assembly-growth.svg)

### 3.3 项目实践
现有 Router 每 Operation 独立 Pi Session，通过 PostgreSQL 重建历史，配置由 Run 快照约束；Run 内采用局部折叠，跨 Operation 使用 Handoff。模型部署允许 262,144 的上下文配置，但不能保证每路任务同时使用满窗口。上述预算优先级和伪代码用于说明机制，不假定具体代码字段或固定输出 token 配置已经实现。

## 可能追问
**为什么把稳定内容放前面？** 有利于相同渲染 token 前缀的复用，但安全与协议优先，不能为了缓存把消息错位；缓存还受块粒度、容量和命名空间限制。

**长期记忆每轮都全部注入吗？** 不应如此。按任务、权限、来源和时效召回少量有用记忆；用户当前明确要求优先于推断历史偏好。见 [q-interview-134](#/doc/q-interview-134)。

**长上下文会减少 RAG 的价值吗？** 能放更多数据不代表需要全部放入，RAG/工具检索可以定位相关证据、降低噪声，并获取动态状态。

## 参考来源
- [Pi Compaction Reference](https://docs.pi.dev/latest/compaction)
- [vLLM Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/)
- [Claude Cookbook — Context engineering](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)

## 补充追问

固定模板先删除重复规则和无关示例，保留工具 schema、权限/证据约束、任务目标和输出协议；动态输入按 token 预算与业务优先级筛选，优先结构化投影、分页、局部折叠。用模型实际 tokenizer 和 chat template 计算总输入，不按字符数估计；缩短固定模板可能改变 Prefix Cache 命中，要实测。恢复时从权威 Task、已提交历史、Handoff 和当前用户输入构建上下文，不能将摘要视为唯一真实记录。重新校验当前权限和证据时效。
