{"id":"q-prompt-compression-cache","type":"question","date":"2026-12-04","category":"Prompt 与上下文工程","stage":"工程实践","status":"initial","summary":"区分静态提示词精简、动态上下文裁剪、历史折叠和前缀缓存复用，说明改写代价与评测方法。","tags":["Prompt","上下文压缩","Prefix Cache","ReFold"],"related":["q-context","q-ctx-prefix-fold","q-ctx-eval","q-cache"],"source":"用户提供的 prompt-compression-cache.zip","title":"如何压缩与裁剪提示词，并提高 Prefix Cache 的复用效率？","updatedAt":"2026-12-04T07:20:02.808Z","factStatus":"通用机制；图中数字用于教学，项目收益以独立评测记录为准"}

## 参考回答

我会将提示词压缩与裁剪分为四个层面：**静态提示词精简、动态上下文筛选、历史上下文压缩，以及面向 Prefix Cache 的上下文组织优化。**

首先，对于 System Prompt 等静态提示词，我会删除重复指令、无效描述和不必要的背景信息，将通用执行规则与领域知识分离，通过 Skills 按需加载领域知识，而不是在每次模型调用时都注入所有内容。

其次，对于动态上下文，我会根据当前任务筛选相关信息。例如，RAG 只引入与问题相关的知识片段，工具调用只返回必要字段，避免将大量无关的业务数据和日志直接放入上下文。

对于长任务产生的大量历史消息和工具调用结果，则采用上下文压缩机制。在保留任务目标、关键决策、重要证据和近期执行轨迹的前提下，对较早的历史内容进行摘要或局部折叠，同时保留原始历史，支持后续按需回读。

最后，在上下文组织方面，我会尽量保持静态内容和历史前缀稳定，将动态变化的内容放在后面，并避免频繁修改已经进入缓存的历史内容，从而提高 Prefix Cache 的命中率，减少重复 Prefill 计算。

在我的 Agent 平台项目中，还针对长工具调用轨迹设计了渐进式局部折叠机制，通过分块压缩降低历史前缀的改写频率，在控制上下文增长的同时，尽量减少压缩对 Prefix Cache 的影响。

这些优化不能单纯以 Token 减少量作为评价标准，还需要结合任务完成率、证据保留情况、缓存命中率、推理延迟和实际资源消耗进行综合评估。

## 2. 深入理解

### 2.1 提示词压缩、上下文裁剪和缓存复用有什么区别？

这三种技术虽然都能优化推理开销，但优化的对象不同。

| 技术 | 核心机制 | 减少输入 Token | 减少重复计算 |
|---|---|---|---|
| Prompt Pruning（提示词裁剪） | 删除冗余指令和无关信息 | 是 | 间接 |
| Context Compression（上下文压缩） | 使用更短的内容表达历史信息 | 是 | 间接 |
| Prefix Caching（前缀缓存） | 复用相同前缀已经计算的 KV | 否 | 是 |

![提示词裁剪、上下文压缩与 Prefix Cache](/media/q-import-d179576ab0e7fb9fde9a53b3.svg)

特别注意：**Prefix Cache 不会缩短模型的逻辑上下文，也不是上下文压缩技术。** 它减少的是重复计算量，而不是模型需要理解的信息量。

### 2.2 如何精简静态提示词？

静态提示词精简的核心原则是：**只提供模型无法可靠推断、但完成任务又必须知道的信息。**

以 Coding Agent 的 `AGENTS.md` 为例。

优化前：

```markdown
你是一名优秀的 Python 工程师。
请编写高质量、可维护的代码。
遵循良好的软件工程实践。
注意代码的可读性。
使用清晰的变量命名。
编写代码后进行测试。
确保代码没有错误。
使用 uv 管理 Python 依赖。
不要直接修改数据库迁移文件。
```

优化后：

```markdown
## 项目约束

- 使用 uv 管理 Python 依赖，不使用 pip。
- 已发布的数据库迁移文件禁止修改。
- 提交前执行 uv run pytest。
```

优化后的提示词主要保留了项目特有的工程约束，以及可执行的验收要求。

2026 年的论文《Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?》也研究了类似问题。在其评测设置下，仓库级上下文文件没有普遍提高任务成功率，还使推理成本平均增加超过 20%。这说明额外的上下文并不必然带来额外收益。[论文](https://arxiv.org/abs/2602.11988)

不过，这并不意味着通用指导都可以删除。如果某项要求对于业务安全或者输出质量非常重要，即使模型理论上知道，也有必要明确声明，并通过程序进行约束。

### 2.3 如何减少动态上下文中的无效 Token？

在实际 Agent 系统中，System Prompt 往往不是上下文膨胀的主要来源。大量工具返回结果、历史消息、检索文档才可能是更值得优化的对象。

例如，Agent 查询设备运行状态，工具返回以下内容：

```json
{
  "request_id": "req_001",
  "status_code": 200,
  "server": "monitor-server-01",
  "device_id": "D001",
  "voltage": 12.1,
  "temperature": 36.5,
  "network_status": "offline",
  "firmware_version": "2.1.3",
  "created_at": "2026-12-01",
  "updated_at": "2026-12-02"
}
```

如果当前任务只是调查网络异常，可以在满足调查需要的前提下，仅向模型提供：

```json
{
  "device_id": "D001",
  "voltage": 12.1,
  "network_status": "offline"
}
```

完整响应仍然可以保存在执行轨迹中，供后续按需回读。

工程上常见的优化方式包括：

| 上下文来源 | 优化方式 |
|---|---|
| System Prompt | 去重、精简、分离领域规则 |
| Skills | 根据任务按需加载 |
| MCP Tools | 只暴露当前任务需要的工具 |
| RAG | 相关性筛选、重排序、片段裁剪 |
| Tool Results | 字段投影、分页、日志过滤 |
| History | 摘要、局部折叠、历史回读 |
| Memory | 按相关性检索，而不是全部注入 |

![动态上下文筛选](/media/q-import-adafd45d6cf94263ac78b7e8.svg)

*上下文优化的目标不是信息越少越好，而是保留对任务真正有价值的信息。*

另外，原图中提到使用 JSON 等结构化语言来减少 Token，这个观点需要补充。

JSON 的主要优势是**结构明确、易于解析、字段含义清晰**，但 JSON 并不一定比自然语言更节省 Token。重复的字段名、引号和嵌套结构也可能产生额外消耗。

例如，大量同构记录可以采用 CSV 或紧凑表格表达，但最终应通过实际模型的 Tokenizer 测量，而不是凭字符长度判断。

### 2.4 长任务中的历史上下文如何压缩？

假设 Agent 已经执行了 100 次工具调用，其中包含大量日志、设备指标和中间分析结果。

如果每次推理都携带完整历史，上下文就会持续增长。

一种常见方案是 Compaction，即将较早的历史压缩为摘要，同时保留最近的原始消息。

![历史上下文压缩](/media/q-import-55f388453c7b0be3b391f8ca.svg)

上下文压缩不应该只追求缩短文本，还应该重点保留：

- 当前任务目标与约束；
- 已经获得的重要证据；
- 已确认的结论与关键决策；
- 已经执行过的操作；
- 尚未完成的调查事项；
- 原始数据的引用位置。

如果压缩后丢失这些信息，Agent 可能出现重复调查、错误调用工具、遗忘约束甚至提前结束任务等问题。

因此，摘要压缩本质上是一种有损的信息压缩，需要通过评测验证它对任务完成质量的影响。

---

## 3. 重点追问：如何从工程角度提高 KV Cache 的复用效率？

这是原图中第二个问题，也是面试时更值得深入展开的部分。

### 3.1 复用策略

首先需要区分普通的 KV Cache 和跨请求的 Prefix Cache。

普通 KV Cache 主要用于自回归生成过程中，避免每生成一个新 Token 都重新计算历史 Token 的 Key 和 Value。

而 Prefix Cache 允许不同推理请求复用相同输入前缀已经计算出的 KV Cache，减少重复的 Prefill 开销。

从 Agent 工程角度，我主要通过保持 System Prompt、工具定义和历史消息前缀稳定，将动态信息尽量放在后面，避免每轮重新组织整个上下文。

对于上下文压缩，也需要关注压缩发生的位置和频率。如果频繁修改历史前缀，即使压缩减少了 Token，也可能导致后续缓存失效。因此，我会结合分块压缩、稳定的上下文组织方式和实际缓存命中率，在上下文长度与缓存复用之间进行权衡。

最终通过推理引擎提供的缓存命中指标、Prefill 耗时和 TTFT 等指标验证优化效果。

### 3.2 KV Cache 与 Prefix Cache 的区别

![KV Cache 与 Prefix Cache 的区别](/media/q-import-bd0416c4a3fcc8cf56614446.svg)

| | KV Cache | Prefix Cache |
|---|---|---|
| 复用范围 | 单次生成过程 | 不同推理请求之间 |
| 主要优化阶段 | Decode | Prefill |
| 解决的问题 | 避免重复计算历史 KV | 避免重复计算相同输入前缀 |
| Agent 工程能否优化 | 主要由推理引擎管理 | 可以通过上下文组织显著影响 |

Prefix Cache 通常不能减少输出 Token 数量，也不能直接消除 Decode 阶段的生成开销。[vLLM — Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/)

### 3.3 为什么修改前缀中间的内容会导致后面的缓存失效？

这需要理解 Transformer 中的因果注意力机制。

假设两次推理的输入分别为：

![前缀变化与缓存失效](/media/q-import-efca11e3c9692758b6677730.svg)

*图中按 Token 示意；实际 vLLM 还受缓存块边界与缓存驻留情况影响。*

虽然 D、E、F 在两次请求中完全相同，但它们之前的上下文已经发生变化。

在多层 Transformer 中，后续 Token 的隐藏状态受到前序上下文影响，因此不能仅凭 Token 本身相同，就直接复用其完整 KV。

vLLM 的 Prefix Cache 使用类似链式哈希的机制识别缓存块。一个块的标识不仅取决于当前块中的 Token，还取决于此前的前缀标识。[vLLM — Prefix Caching Design](https://docs.vllm.ai/en/stable/design/prefix_caching/)

可以简化理解为：

```python
hash_1 = hash(block_1)

hash_2 = hash(hash_1, block_2)

hash_3 = hash(hash_2, block_3)
```

如果 `block_1` 发生改变，即使 `block_2` 和 `block_3` 的 Token 内容保持不变，它们对应的哈希也会发生变化。

这就是为什么在工程上需要尽量保持历史前缀稳定。

### 3.4 如何组织上下文才能提高缓存命中率？

以一个连续执行工具调用的 Agent 为例。

![稳定前缀与追加历史](/media/q-import-1e433a4ab383c8f18f06144f.svg)

常见的工程措施如下：

| 优化措施 | 原因 |
|---|---|
| 保持 System Prompt 稳定 | 避免最前面的 Token 发生变化 |
| 保持工具定义与顺序稳定 | 避免工具 Schema 破坏公共前缀 |
| 动态时间戳尽量后置 | 防止每轮时间变化导致缓存失效 |
| 历史消息尽量追加而不是重写 | 保留已有前缀 |
| 保持序列化方式稳定 | 避免字段顺序、空格等改变最终 Token 序列 |
| 控制历史压缩的频率 | 减少频繁改写缓存前缀 |
| 保证缓存容量及合理调度 | 避免缓存块因显存压力被淘汰 |

这里所谓的前缀，指的是**经过 Chat Template 和 Tokenizer 处理之后的实际 Token 序列**，而不是简单比较 Python 中的 `messages` 对象是否相同。

---

## 4. 项目实践：如何兼顾上下文压缩与 Prefix Cache？

这部分可以直接结合你的 Agent Harness 项目，而且是一个很有价值的技术权衡。

### 4.1 传统全局摘要压缩存在什么问题？

传统 Compaction 通常会将一段较长的历史替换为一个新的摘要。

如果每次压缩都重新生成这个摘要，那么摘要之后的历史缓存就可能无法继续复用。

![滚动全局摘要与渐进式局部折叠](/media/q-import-5914f12af671858b301b30d0.svg)

### 4.2 我的项目是如何处理的？

在我的 Agent 平台中，上下文管理主要分为两个层面：

**ReFold：单次 Operation 内的渐进式局部折叠。**

以完整执行 Step 为单位，对较早的工具调用轨迹进行局部压缩，保留近期执行轨迹和必要证据。已经形成的折叠块尽量保持稳定，避免频繁重新生成整个历史摘要。

**Handoff：跨 Operation 的上下文继承。**

当一次 Operation 完成后，将关键结论、证据引用、任务约束和未完成事项组织成交接上下文，供后续 Operation 使用，而不是直接继承全部工具执行轨迹。

同时保留完整执行历史，支持模型在需要核实具体证据时按需回读原文。

| 机制 | 作用范围 | 主要目标 |
|---|---|---|
| ReFold | Operation 内 | 控制长工具轨迹的上下文增长 |
| Handoff | Operation 之间 | 降低跨轮次历史继承成本 |
| 历史回读 | 按需执行 | 弥补摘要和折叠造成的信息损失 |
| Prefix Cache | 推理请求之间 | 减少相同前缀的重复计算 |

这几种机制共同构成了上下文管理方案，但职责并不相同。

特别需要说明的是，ReFold 并不能让被修改位置之后的 KV Cache 继续有效，而是通过降低历史改写频率、稳定较早的折叠块，尽量扩大可复用的前缀。

### 4.3 如何验证优化是否有效？

不能只看压缩后的上下文长度，而应该建立对照实验。

| 实验组 | 上下文管理方案 |
|---|---|
| Baseline | 保留完整执行历史 |
| Compaction | 滚动全局摘要 |
| ReFold | 渐进式局部折叠 |

在相同模型、任务集和工具配置下，重点比较以下指标：

| 指标 | 评价目的 |
|---|---|
| Cumulative Input Tokens | 整个任务累计输入开销 |
| Peak Context Length | 最大上下文占用 |
| Cached Tokens | 实际复用的前缀 Token 数 |
| Prefix Cache Hit Rate | 前缀复用效率 |
| TTFT | 首 Token 延迟 |
| End-to-End Latency | 整体任务耗时 |
| Task Completion Rate | 任务是否完整执行 |
| Evidence Retention | 关键证据是否得到保留 |

其中，尤其需要区分**单次上下文长度**和**整个 Agent 任务的累计 Token 消耗**。

例如，一个 Agent 进行了五轮模型调用：

![累计输入 Token 对比（示意数据）](/media/q-import-c772480e05a8abdbfa92cdfa.svg)

**完整历史累计输入：30,000**

**压缩历史累计输入：18,000**

*该示例累计输入减少 40%，未计入压缩模型本身的额外开销，不代表项目实测结果。*

在实际评测中，还需要把生成摘要所消耗的 Token、额外推理延迟和缓存失效后的重新计算开销统计进去，才能判断压缩是否带来了真正的净收益。

---

## 5. 可能追问

### Q1：为什么不每一轮都进行上下文压缩？

频繁压缩存在三个主要问题。

一是压缩本身可能需要额外的模型调用，产生 Token 消耗和推理延迟；二是反复摘要可能造成信息逐渐丢失；三是频繁修改历史消息可能破坏 Prefix Cache 的复用。

因此，通常根据上下文长度、历史增长速度、执行阶段和信息重要性决定压缩时机，而不是每一轮都进行压缩。

### Q2：Prefix Cache 命中率是不是越高越好？

不一定。

假设两个方案的单次请求如下：

| | 方案 A | 方案 B |
|---|---:|---:|
| 输入 Token | 10,000 | 4,000 |
| 缓存命中 Token | 8,000 | 2,000 |
| 缓存命中率 | 80% | 50% |
| 未命中 Token | 2,000 | 2,000 |

虽然方案 A 的缓存命中率更高，但两个方案未命中的 Token 数量相同。

而方案 A 的逻辑上下文更长，还可能带来更高的注意力计算和 KV Cache 显存占用。

两者实际 Prefill 耗时也不一定相同，因为未命中 Token 仍然需要关注已有前缀。

因此，不能为了提高缓存命中率而保留大量无效历史，最终应该关注任务质量和整体推理成本。

### Q3：开启了 vLLM 的 Prefix Cache，为什么还是没有命中？

常见原因包括：

- System Prompt 或工具定义发生变化；
- Chat Template 或 Tokenizer 处理后的前缀不一致；
- 历史消息被重新摘要或重新排序；
- 共享前缀不足以构成可复用的完整缓存块；
- 显存压力导致缓存块被淘汰；
- 请求被分配到不同且不共享缓存的推理实例；
- 模型、LoRA 或缓存隔离配置不兼容。

排查时应该先构造两次具有明确相同前缀的请求，观察推理引擎的 Cached Tokens，再逐步引入真实 Agent 上下文，定位导致前缀变化的具体环节。

### Q4：LLMLingua 这种 Prompt 压缩技术和普通摘要有什么区别？

普通摘要通常通过语义重述，将长文本转换为较短的自然语言描述。

LLMLingua 一类方法则通过学习或估计不同 Token 的重要性，对输入进行细粒度裁剪，尽量使用更少的 Token 保留任务相关信息。

| | 普通摘要 | LLMLingua 类方法 |
|---|---|---|
| 压缩粒度 | 段落、消息、语义 | Token 或片段 |
| 输出形式 | 相对完整的自然语言 | 可能是非流畅的紧凑文本 |
| 主要优势 | 可读性、语义组织 | 更细粒度的压缩 |
| 主要风险 | 摘要遗漏、事实偏差 | 删除关键 Token |
| 典型场景 | 长会话、历史执行记录 | 长文档、检索上下文压缩 |

在需要保留证据引用、工具参数和严格业务约束的 Agent 场景中，不能只根据压缩率决定技术选型，还要验证信息保真程度。

---

## 6. 参考来源

- [vLLM — Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/)
- [vLLM — Prefix Caching Design](https://docs.vllm.ai/en/stable/design/prefix_caching/)
- [Anthropic — Context Engineering: Memory, Compaction, and Tool Clearing](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)
- [Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?](https://arxiv.org/abs/2602.11988)
- [LLMLingua 开源项目](https://github.com/microsoft/LLMLingua)

## 证据边界

压缩前后的数字是教学示例。项目中渐进式局部折叠的实现与收益，应分别对照项目记录和评测结果。
