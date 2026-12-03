{"id":"q-interview-091","title":"为什么 LLM 的 Prefill 通常比 Decode 具有更高的计算并行度？","type":"question","category":"模型推理与部署","date":"2026-12-01","summary":"第十一批面经整理：为什么 LLM 的 Prefill 通常比 Decode 具有更高的计算并行度？","tags":["模型推理与部署"],"related":[],"stage":"个人项目","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第十一批面经审核稿"}

## 参考回答
在 decoder-only LLM 中，Prefill 不是另一个 Encoder，而是将已知的整段输入 token 并行通过 decoder 层，计算每层 KV 并产生首个 token 所需 logits。Decode 时下一 token 依赖前一步输出，单序列只能按步执行，每一步仍要读取模型权重和历史 KV。Prefill 往往能利用大矩阵乘法，提高 GPU 算力利用率；小 batch Decode 往往更受显存带宽限制。但超长输入 prefill 本身也可能很慢，不能说任何场景都比 decode 快。

优化方法包括批处理增加权重复用、KV Cache、低精度计算、优化 attention kernel、CUDA Graph 和推测解码；它们针对不同瓶颈，需要通过实际 workload 测 TTFT、TPOT 与吞吐。

## 深入理解
### 3.1 两阶段的数据流
![Prefill 与 Decode 的时间维度](/media/batch11-prefill-decode.svg)
设输入长度 P，生成 G。常规 prefill 需要处理 P 个位置，dense attention 的相关计算随 P² 增长（实现可避免显式存储全部 attention 矩阵）。Decode 使用 KV Cache，单步 query 长度通常为 1，每次 attention 读约 P+t 个 KV 位置，序列内仍需要约 G 次逐步生成；首 token 常由 prefill 最后位置 logits 采样。训练有已知标签可同时计算多个位置，而推理没有未来输入。

### 3.2 为什么小 batch 解码常是带宽瓶颈
以一个密集线性层权重 W(d_in,d_out) 为例，batch 中有 B 个 token，粗略 FLOPs≈2B·d_in·d_out；权重读入约 s·d_in·d_out 字节，若权重在该批内复用且忽略其余流量，算术强度≈2B/s FLOP/byte。FP16 s=2，B=1 约 1 FLOP/byte；B=64 约 64 FLOP/byte。实际 attention、激活读写和缓存会改变数值。

Roofline 上界：有效 FLOP/s ≤ min(峰值算力, 带宽×算术强度)。因此低算术强度时仅提高 TFLOPS 不一定加快 decode，增加 batch 能提高权重使用效率但也会增加 KV 压力与排队。示意：每步需读 14 GB 权重、有效带宽 700 GB/s，仅权重读的理想下界约 20 ms/步，单序列最多约 50 token/s（不含 KV、计算、调度；不是设备实测）。MoE 激活参数、缓存驻留和内核融合会改变这个模型。

![Roofline 计算与访存限制](/media/batch11-roofline.svg)

### 3.3 推测解码为什么能减小串行开销
Draft model 或多 token 预测头提出若干候选，target model 并行验证一段候选；接受的连续前缀可一次推进多个 token，拒绝位置按具体算法处理。经典无损 speculative decoding 需要按目标分布校正采样；不能认为任意 MTP 实现都保证完全同分布。接受率低、draft 太慢或目标验证开销高时可能变慢。示意：普通每步 20ms；推测每轮 draft+verify 35ms，平均产出 2.5 个最终 token，则约 14ms/token；仅产出 1 个则 35ms/token。应对照实际接受率、TTFT、TPOT、质量与吞吐。

## 项目实践
现有 vLLM 使用 MTP2 配置。MTP2 的配置不是实测收益；需要对关闭/开启做同一模型、固定输入长度、输出长度、并发、缓存状态的对照。长上下文压力下，prefill 和 KV 读取开销均需要观测。

## 可能追问
- FlashAttention 与 KV Cache 有何不同？前者优化 attention 的 IO/计算方式，后者保存历史状态避免重算，两者可同时使用。
- decode batch 越大越好？吞吐可能增加但单用户延迟和 KV 占用可能恶化。
- prefill 已并行为什么 TTFT 仍长？输入长度、二次 attention 计算、排队与 tokenization 等均有影响。

## 参考来源
- [Transformer](https://arxiv.org/abs/1706.03762)
- [Speculative Decoding](https://arxiv.org/abs/2211.17192)
- [vLLM Optimization and Tuning](https://docs.vllm.ai/en/stable/configuration/optimization/)
