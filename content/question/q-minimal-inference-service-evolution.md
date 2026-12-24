{"id":"q-minimal-inference-service-evolution","title":"如果让你自己写一个最小推理服务，你先写哪一块？","type":"question","category":"模型推理与部署","date":"2026-12-24","summary":"整理从单请求自回归生成闭环出发、按计算优化/服务化/并发优化三方向渐进演化的工程排序，给出四阶段可切换的推理引擎演化探索器规格（基础推理三轮重算 12 Token、KV Cache 复用 5 Token、服务化客户端/API/队列/SSE、并发优化 Continuous Batching + GPU 物理 Block 池），以及「不优先 KV Cache」和「允许复用 Transformers generate()」两个常见追问。","tags":["推理服务","自回归生成","KV Cache","服务化","SSE","Continuous Batching","PagedAttention","Prefix Cache"],"related":["q-llm-kv-cache","q-llm-vllm-scheduler","q-kv-cache-memory-formula","q-paged-attention-block-mapping","q-continuous-batching-chunked-prefill","q-cache","q-llm-inference-sizing"],"stage":"性能影响","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；四阶段演化与「12 Token / 5 Token / 三轮前向」等数值均为教学示例，用于说明计算方式与系统结构的变化，不代表某一具体实现或性能测试结果；若允许复用 Hugging Face Transformers 的 generate()，起手顺序会相应变化。","updatedAt":"2026-12-24T09:51:11.000Z"}

## 考察意图

这是一道工程排序与架构演进题。面试官想看候选人是否懂得「先建立可验证的正确性基线，再逐步优化」：能否拆出单请求自回归生成闭环的最小必要组件（模型加载、Tokenizer、Forward、Sampling、终止条件），能否说出 KV Cache / 服务化 / 并发优化各自解决什么问题、依赖关系如何（没有正确的基础闭环就无法验证 KV Cache 是否等价），以及能否意识到「允许复用 Transformers generate()」会直接改变起手顺序。两个常见追问分别检验对「正确性基线」价值的理解，和站在已有成熟库肩上的工程务实度。

## 参考回答

我会优先实现单请求的自回归生成闭环，包括模型加载、Tokenizer、Forward、Token Sampling 和终止条件，先保证模型能够正确生成结果。

在此基础上，分三个方向逐步完善：

- 计算优化： 引入 KV Cache，避免重复计算历史 Token 的 K、V，实现高效的 Prefill 和 Decode。
- 服务化： 实现 HTTP API、流式输出、请求队列和请求取消等能力。
- 并发优化： 引入 PagedAttention、Continuous Batching、Prefix Cache、Chunked Prefill 等机制，提高显存利用率和整体吞吐量。

整体思路是先保证推理正确性，建立可验证的基线，再逐步解决计算效率、服务接入和并发性能问题。

### 推理引擎的渐进式演化

图 1：从单请求自回归生成到高并发推理引擎的技术演进。切换阶段查看实际计算方式和系统结构的变化。

| 演化探索器规格 | 默认值 | 说明 |
| --- | --- | --- |
| 阶段 1 基础推理 | 三轮自回归生成 | 每轮重新计算完整序列，累计处理 12 个 Token |
| 阶段 2 KV Cache | 相同输入 | 首次 Prefill + 后续增量 Decode，累计处理 5 个 Token；新增计算与历史缓存分色 |
| 阶段 3 服务化 | 引擎 + 外围 | 客户端、HTTP API、请求队列、SSE 流式返回数据流 |
| 阶段 4 并发优化 | 时间轴 + Block 池 | Continuous Batching 时间轴 + GPU 物理 Block 池动态分配与回收 |
| 切换方式 | 四阶段按钮 | 尽量保持已有元素的位置和颜色，平滑过渡展示新增能力 |

KV Cache 阶段（阶段 2）关键指标：三轮前向处理的 Token 数 5，历史 KV 复用「有」。首次 Prefill 建立 KV Cache，后续 Decode 只处理新增 Token，但仍需读取历史 K、V 参与 Attention。

### 常见追问

1. **为什么不优先实现 KV Cache？**

因为没有 KV Cache，模型依然可以正确完成自回归生成，只是每轮都需要重新计算完整序列。

先实现基础推理闭环，可以为后续引入 KV Cache 提供正确性验证和性能对比的基线。

2. **如果允许使用 Hugging Face Transformers 呢？**

如果可以复用 Transformers 的 generate() 能力，模型加载、自回归生成、KV Cache 和 Sampling 都已经具备，我会直接从 API、流式输出和请求管理入手，快速实现一个可用的推理服务。

## 深入理解

### 12 Token 与 5 Token 是怎么算出来的

用同一个输入把前两阶段的计算量算清，就能明白 KV Cache 省掉的究竟是什么。设 Prompt 为 3 个 Token，连续生成 3 个新 Token，共三次前向：

| 前向轮次 | 基础推理：重算完整序列 | KV Cache：只算新增 Token |
| --- | --- | --- |
| 第 1 轮（Prefill） | 输入 3 Token → 产出第 1 个 | 输入 3 Token 建立 KV Cache → 产出第 1 个 |
| 第 2 轮（Decode） | 输入 4 Token（3 历史 + 1 新增）→ 产出第 2 个 | 仅计算 1 个新增 Token，复用 3 个历史 KV → 产出第 2 个 |
| 第 3 轮（Decode） | 输入 5 Token（4 历史 + 1 新增）→ 产出第 3 个 | 仅计算 1 个新增 Token，复用 4 个历史 KV → 产出第 3 个 |
| 累计前向处理 Token 数 | $3+4+5=12$ | $3+1+1=5$ |

注意 KV Cache 并没有省掉「读取历史 K、V」：Decode 阶段仍要读取历史 K、V 参与 Attention，省掉的是对历史 Token 重新做投影计算（K、V 的生成），本质是用显存换计算。这也是为什么 KV Cache 的显存会随上下文与并发增长，见 [KV Cache 显存如何计算？公式与实例计算。](#/doc/q-kv-cache-memory-formula) 与 [KV Cache 为什么能加速推理？为什么不缓存 Q？](#/doc/q-llm-kv-cache)。

### 每一阶段的可验证基线

工程排序的关键不是「哪个技术更先进」，而是「每加一层都能独立验证且不破坏已有正确性」：

1. **基础推理闭环**：最小可验证单元是「同一 Prompt 在固定 Sampling 参数下能稳定产出合理文本」，同时记录每轮处理的 Token 数作为性能基线。
2. **KV Cache**：与阶段 1 在 Greedy 下逐 Token 对比输出应完全一致（仅计算路径不同），再对比累计处理 Token 数从 12 降到 5，验证加速且无正确性问题。
3. **服务化**：在引擎不变的前提下接入 HTTP API、SSE 流式、请求队列与取消，验证单请求与多请求接入的行为；此时瓶颈从「单次生成」转向「请求管理与流式体验」。
4. **并发优化**：PagedAttention 解决 KV 显存碎片与按需分配（见 [PagedAttention 解决什么问题？逻辑块与物理块如何映射？Block 大小如何选择？](#/doc/q-paged-attention-block-mapping)），Continuous Batching 在迭代边界回收与接纳请求（见 [连续批处理与静态批处理有什么区别？Chunked Prefill 会不会拖慢 Decode？](#/doc/q-continuous-batching-chunked-prefill)），Prefix Cache 共享公共前缀，Chunked Prefill 缓解长 Prefill 对 Decode 的阻塞；这些机制都建立在前面已验证的引擎与服务化之上，一起把显存利用率与整体吞吐量提上去，详见 [介绍一下 vLLM，它如何处理高并发和长上下文请求？](#/doc/q-llm-vllm-scheduler)。

### 复用成熟库会改变起手顺序

「允许使用 Transformers generate()」这道题的价值在于破除「必须从零写 Forward」的思维定式：generate() 已经内置模型加载、自回归循环、KV Cache 与 Sampling，正确性与计算优化这两层被直接跳过，工程重点前移到 API、流式输出、请求队列与取消，再视并发需求引入 vLLM 一类推理引擎。也就是先明确「哪些轮子可复用、哪些必须自建」，再按依赖顺序排优先级，而不是机械背诵四阶段顺序。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。工程演进顺序、三方向划分与两个常见追问答复均为通用技术口径。交互探索器中的「Prompt 3 Token + 生成 3 Token、三轮前向、基础推理累计 12 Token / KV Cache 累计 5 Token」、服务化与并发阶段的具体请求/Block 示意均为教学示例，用于说明计算方式与系统结构变化，不代表某一具体推理引擎的实现、参数或实测性能；真实系统的优化顺序还应结合团队资源、模型规模与业务负载决定。
