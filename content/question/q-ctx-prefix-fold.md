{"id":"q-ctx-prefix-fold","title":"上下文压缩如何影响 Prefix Cache，应该怎样权衡？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-01","summary":"第七批面经整理：上下文压缩如何影响 Prefix Cache，应该怎样权衡？","tags":["Prefix Cache","Folding","技术权衡"],"related":["cache","ctx-compaction","q-context"],"stage":"技术选型","status":"initial","source":"阶段二 POC 文章 D-INFER-02、既有题 Q120；用户提供的第七批面经审核稿","factStatus":"既有资料项目口径/待核实","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
Prefix Cache 缓存的是已计算过的前缀 KV 等模型状态，使后续请求在前缀 token 一致且缓存仍有效时复用计算。vLLM 的自动前缀缓存按块管理，块的身份不仅依赖当前块 token，还依赖之前的前缀哈希。因此，只要前面某个 token 改变，即使后面的文本完全相同，也通常不能复用对应的后续块。

Folding 的确可能破坏 Prefix Cache。局部折叠相比频繁改写全量历史，优势在于可以控制改写频率和位置，尽量保持稳定的系统、工具和未修改历史前缀，但如果折叠发生在很早的位置，后面大量缓存仍会失效。因此我不会只用命中率评价它，而是比较累计输入 Token、实际未缓存 token、压缩额外调用、TTFT、端到端延迟和任务质量。减少上下文本身也可能降低 decode 阶段访问 KV 的开销，即使某次缓存命中下降，整体仍可能受益；反过来也可能得不偿失。

## 深入理解：为什么中间改一个块影响后续？

![连续前缀匹配与中间改写的影响](/media/batch07-prefix-blocks.svg)

用简化的块哈希关系表示（实际实现还有模型、LoRA、多模态、cache salt 等身份因素）：

```text
h0 = hash(namespace, tokens(B0))
h1 = hash(h0, tokens(B1))
h2 = hash(h1, tokens(B2))
```

原请求 `[S, A, B, C]`，新请求追加 D 时前面 S/A/B/C 都可能命中。若把 B 替换为摘要 b，则 B 的 hash 变化，C 依赖的父 hash 也随之变化，虽然 C 文本相同，也不能直接使用旧位置的 KV。注意力计算依赖前面内容与位置，不能把任意相同文本对应的旧 KV 拼接到新前缀。实际还受完整块粒度、不同 KV cache group、缓存容量、驱逐、模板序列化和请求路由影响。

### 3.1 数字例子：命中率与未缓存量
假设同一任务下一次请求未压缩时共 20k token，其中 16k 命中，需新算约 4k；压缩后输入 10k，但因为前部历史改写仅 2k 命中，新算约 8k，虽然输入减少一半，当前 prefill 的未缓存量反而翻倍。如果折叠后仅追加内容，且缓存没有被驱逐，后续可能继续复用新的短前缀。这个例子不代表实际耗时等比例变化，因为新 token 仍需关注缓存前缀，计算也受硬件和批处理影响。

![同样的输入缩减可能带来更多未缓存 token](/media/batch07-prefix-tradeoff.svg)

### 3.2 如何控制改写？
- 稳定系统指令、已授权工具 schema、模板和 Skill 的序列化，避免无意义的顺序变化和前置动态时间戳；必要的真实任务变化不能为缓存而省略。
- 避免每轮反复摘要同一块；在软阈值触发后折叠到更低目标长度，保留最近完整交互组。
- 候选选择综合预计节省、改写位置、任务相关性、回读需求和安全边界。不能为了命中而保留不安全或无价值数据。
- 通过实际请求记录对比固定轨迹的冷/热缓存，分别观察短期重算成本与后续多轮累计收益。不同任务和租户不能仅凭 cache hit 设计越权共享。

### 3.3 如何计算命中率？
若每次请求的 prompt_tokens 为 P_i、cached_tokens 为 C_i，整体 token 加权命中率为 sum(C_i)/sum(P_i)，不等同于各请求命中比例的简单平均。未缓存 token 近似为 sum(P_i-C_i)。压缩调用也应单独记录缓存与成本；cache hit 不能代替端到端耗时。服务指标与 API 返回字段需按实际版本核对，不把缓存块次数直接当 token 数。

项目既有观测：两次请求各 6,705 prompt tokens，总计 13,410，命中 4,800，总体为 35.79%。这是特定请求的观测，不代表压缩带来的提升，也不是业务总体命中率。若仅第二次命中 4,800，则第二次单次命中率约 71.59%；只有原始请求记录确认分布时才这样解释。

## 可能追问
**Prefix Cache 会减少模型看到的 token 吗？** 不会，它避免重复计算已缓存的前缀；逻辑上下文仍包含相应 token。上下文压缩改变实际输入，两者是不同层次。

**压缩一定会改善 decode 吗？** 对普通全注意力模型，较短上下文通常减少 KV 访问，但具体延迟取决于模型结构、调度、输出长度等，不保证整体提速。

**为什么不把全部历史都保持不变？** 可提高前缀稳定性，但会占用上下文窗口、KV 显存和注意力资源。应在任务质量不下降的前提下测全任务成本，而不是只追求缓存命中率。

## 参考来源
- [vLLM Automatic Prefix Caching — feature](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/)
- [vLLM Automatic Prefix Caching — design](https://docs.vllm.ai/en/stable/design/prefix_caching/)

## 补充追问

工具定义也是模型输入的一部分，通常由 chat template 序列化到上下文前部。工具名、顺序、描述或 schema 变化可能使该处之后的前缀块失效；即使仅增加一个工具也不能保证旧缓存保留。固定常用工具顺序、按 Run 冻结定义，动态候选应评估工具召回率、实际 cached tokens、TTFT 及任务总成本。定义膨胀与工具结果膨胀分别治理，新题 [q-agent-tool-granularity](#/doc/q-agent-tool-granularity) 展开预算计算。
