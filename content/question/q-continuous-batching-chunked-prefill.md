{"id":"q-continuous-batching-chunked-prefill","title":"连续批处理与静态批处理有什么区别？Chunked Prefill 会不会拖慢 Decode？","type":"question","category":"模型推理与部署","date":"2026-12-24","summary":"整理静态批处理与连续批处理的调度单位差异、Chunked Prefill 拆分长 Prefill 与 Decode 交错调度的作用与代价，给出 A～E 五请求 / 3 槽位 / 静态 12 迭代 vs 连续 8 迭代（95.8% 槽位利用率）的交互演示规格、Chunked Prefill 调度示意配图，以及 Prefill/Decode 混合调度与 Chunk 大小两个常见追问。","tags":["连续批处理","静态批处理","Continuous Batching","Chunked Prefill","TTFT","TPOT","混合批处理"],"related":["q-llm-vllm-scheduler","q-paged-attention-block-mapping","q-kv-cache-memory-formula","q-cache","q-llm-inference-sizing","q-llm-flash-paged-attention","k-llm-inference-deployment"],"stage":"性能影响","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；A～E 五请求耗时（3/5/8/4/3 次迭代）、3 槽位与 12/8 迭代及 95.8% 槽位利用率均为教学示例，忽略 Prefill 与调度开销，槽位利用率不等于实际 GPU 利用率；Chunked Prefill 调度图为简化示意，不代表具体引擎实现。","updatedAt":"2026-12-24T09:44:07.000Z"}

## 考察意图

这是推理服务调度的高频题，同时考三层理解：第一层能否说清「调度单位」从整批降级到单步迭代，是连续批处理相对静态批处理的本质区别，而不只是「动态加请求」；第二层能否辩证回答 Chunked Prefill 会不会拖慢 Decode——既承认共享算力必然带来影响，又说明它把「长时间阻塞」换成「更均匀的小间隔」，关注 TPOT/ITL 而非单次绝对最快；第三层能否用计算密集（Prefill）与显存带宽密集（Decode）解释混合调度的收益，并把 Chunk 大小落到 TTFT、TPOT、吞吐的权衡上。

## 参考回答

静态批处理（Static Batching）以整个 Batch 为调度单位，一批请求开始执行后，通常需要等待这批请求全部完成，才能加入新的请求。由于不同请求的生成长度不同，容易造成计算资源浪费。

连续批处理（Continuous Batching）以模型推理迭代为调度单位，每次迭代结束后，都可以移除已完成的请求，并加入新的请求，提高 GPU 利用率和整体吞吐量。

Chunked Prefill 则是将较长的 Prefill 请求拆分成多个较小的 Chunk，与 Decode 请求交错调度，避免一次长 Prefill 长时间阻塞其他请求的 Decode。

Chunked Prefill 仍然可能拖慢单次 Decode，因为两者需要共享 GPU 计算资源。但相比一次性执行长 Prefill，它能够降低 Decode 被长时间阻塞的风险，使 Token 输出间隔更加稳定。

### 静态批处理与连续批处理对比

假设 A～E 请求均已到达，每次迭代处理一个生成 Token，忽略 Prefill 和调度开销。槽位利用率不等于实际 GPU 利用率。

| 交互规格 | 默认值 | 说明 |
| --- | --- | --- |
| 并发槽位 | 3 | 横向时间轴，每行一个槽位 |
| 请求与迭代数 | A=3、B=5、C=8、D=4、E=3 | 不同请求不同颜色，空闲槽位浅灰 |
| 静态批处理 | A、B、C 同时开始，等 C 完成后加入 D、E | 共 12 次迭代 |
| 连续批处理 | A 完成后立即加入 D，B 完成后立即加入 E | 共 8 次迭代，示例槽位利用率 95.8% |
| 模式切换 | 静态 / 连续 | 实时更新完成所需迭代次数与槽位利用率 |

### Chunked Prefill 的作用

![Chunked Prefill 调度示意：长 Prefill 阻塞 Decode 与拆分后交错调度的对比](/media/q-continuous-batching-chunked-prefill.svg)

图 2：Chunked Prefill 调度示意，实际推理引擎也可以将 Prefill Chunk 与 Decode Token 放入同一个 Batch 中计算。蓝色表示 Decode，橙色表示 Prefill，突出 Decode 等待间隔缩短。

### 常见追问

1. **为什么 Prefill 和 Decode 适合混合调度？**

Prefill 通常需要并行处理大量输入 Token，偏向计算密集型；Decode 每次只生成少量 Token，需要频繁读取模型权重和 KV Cache，通常偏向显存带宽密集型。

混合调度有机会更充分地利用 GPU 的计算能力和显存带宽。

2. **Chunk 大小如何选择？**

Chunk 太大容易影响 Decode 的输出延迟，太小则可能增加调度开销、降低 Prefill 效率。因此需要结合吞吐量、TTFT（首 Token 延迟）和 TPOT（每输出 Token 的平均耗时）进行权衡。

## 深入理解

### 调度单位决定了槽位利用率

把交互示例的占用逐格算清，就能理解「95.8%」从何而来，而不是死记数字。五个请求总共需要 $3+5+8+4+3=23$ 个 Token 迭代槽位：

- **静态批处理**：第一批 A、B、C 必须等最慢的 C（8 次迭代）全部结束，A 在第 3 次、B 在第 5 次完成后槽位仍一直空着；第二批 D、E 再跑 4 次迭代，共 $8+4=12$ 次迭代，槽位利用率 $23/(12\times3)\approx63.9\%$。
- **连续批处理**：A 在第 3 次迭代末完成后，第 4 次迭代立刻补入 D；B 在第 5 次迭代末完成后，第 6 次迭代补入 E；全部完成只需 8 次迭代，槽位利用率 $23/(8\times3)\approx95.8\%$。

差别来自调度单位：静态批处理按「整批」同步推进，长尾请求拖住已完成的短请求；连续批处理在「每次迭代」边界回收空槽并接纳新请求。注意这是将 23 个 Token 迭代塞满 3 槽位的调度算例，槽位利用率不等于实际 GPU 利用率——GPU 是否算满还取决于 Prefill/Decode 的计算特性和 Kernel 实现。调度器在 KV 容量不足时还会出现等待、抢占或重算，详见 [介绍一下 vLLM，它如何处理高并发和长上下文请求？](#/doc/q-llm-vllm-scheduler)。

### Chunked Prefill 是「降低阻塞风险」而不是「零影响」

单次 Decode 与 Prefill Chunk 共享同一份 GPU 计算资源与显存带宽，所以 Chunked Prefill 并不会让 Decode 变快，甚至可能略微拉长单次迭代。它改善的是**等待间隔的分布**：把「一次长 Prefill 造成的一次长停顿」摊成「多个短 Chunk 造成的多次小延迟」，使 Token 输出间隔更平稳（TPOT/ITL 尾延迟更可控），代价是这条长 Prefill 请求自身的 TTFT 可能变长。

因此题目问「会不会拖慢 Decode」，准确回答是「会共享资源、可能略微拖慢单次 Decode，但能显著降低被长时间阻塞的风险、稳定输出间隔」，而不是简单的「会」或「不会」。Prefill 与 Decode 的计算/带宽特性及指标口径见 [大模型推理机制与部署优化](#/doc/k-llm-inference-deployment) 的 Prefill/Decode 对比与 TTFT/ITL/TPOT 定义一节，分页显存管理见 [PagedAttention 解决什么问题？逻辑块与物理块如何映射？Block 大小如何选择？](#/doc/q-paged-attention-block-mapping)。

### Chunk 大小的权衡与指标联动

Chunk 大小同时牵动三个指标：调大时 Prefill 的 Kernel 效率更高、TTFT 可能更短，但单个 Chunk 占用迭代时间长，正在 Decode 的请求卡顿更明显（TPOT/ITL 变差）；调小时 Decode 更平顺，但分块调度与 Kernel 启动开销上升、Prefill 总时长与吞吐可能下降。实际引擎通常在 token budget 内先安排活跃 Decode、再分配剩余预算给 Prefill Chunk，并结合 KV 容量、并发数和请求长度分布实测调参；不能脱离负载宣称某个固定 Chunk 大小最优。显存与并发容量预算见 [如何估算一个 LLM 的显存需求、上下文容量与实际推理性能？](#/doc/q-llm-inference-sizing)。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。三类调度机制、混合调度的计算/带宽解释与两个常见追问答复均为通用技术口径，与站内推理部署文档一致。交互示例中的「A～E 分别需要 3、5、8、4、3 次迭代、3 并发槽位、静态 12 次 / 连续 8 次迭代、95.8% 槽位利用率」为教学算例，已忽略 Prefill 与调度开销，槽位利用率不等于实际 GPU 利用率；Chunked Prefill 配图为简化调度示意，实际引擎（如 vLLM）可将 Prefill Chunk 与 Decode Token 放入同一 Batch 混合计算，具体调度策略与数值以对应引擎版本文档和实测为准。
