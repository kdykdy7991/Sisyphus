{"id":"q-llm-inference-memory","title":"7B 大模型推理大概需要多少显存？怎样判断一张 24 GB 显卡能否部署？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-inference-memory.md","summary":"掌握权重、缓存、临时开销及容量约束。","tags":["大语言模型"],"stage":"性能影响","status":"initial"}

## 考察点

掌握权重、缓存、临时开销及容量约束。

## 参考回答

我不会只回答一个固定值。先看权重精度，再算最长上下文与并发需要的 KV Cache，最后给临时工作区、CUDA Graph 和框架留预算。7B BF16 纯权重是 14 GB，4-bit 的理论下界是 3.5 GB；实际量化文件有 scale 和混合精度层。24 GB 显卡短上下文单用户可能可以运行，但不代表多路长上下文能同时满载。

## 深入实现

以 32 层、8 KV heads、128 head_dim、BF16 KV 为例，单序列 32K 需要 4 GiB，加 13.04 GiB 权重和假定 3 GiB 其他开销约 20.04 GiB；16 条同长度需约 80.04 GiB。若可用预算 22 GiB、扣掉权重和余量后 5.96 GiB 留给 KV，理想容量约 48,824 tokens。分页尾部、工作区峰值等会影响结果，实际应核对引擎报告的 block/token capacity。

## 追问

**GPU 监控显示显存占满一定是 OOM 吗？**

不一定，vLLM 等会预分配 KV pool，关注实际 block 使用、抢占、排队和错误。

**OOM 如何处理？**

先区分启动时权重或图捕获失败，与运行时长 prompt/并发导致的峰值。可降长度、并发、token budget，或调整精度与并行，再压测质量。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 4, 6.5 节）。
