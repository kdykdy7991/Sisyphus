{"id":"q-inference-flash-vs-paged","title":"FlashAttention 和 PagedAttention 有什么区别？","type":"question","category":"模型推理与部署","date":"2026-12-06","summary":"按 Attention 的 IO、物理 KV block 和请求调度区分三类优化。","tags":["FlashAttention","PagedAttention","KV Cache"],"related":["llm-compression-and-inference-optimization","q-cache","q-interview-138"],"source":"大模型微调与推理优化专题包_20261206.zip · 模型微调与推理优化面试问答.md · Q6","stage":"技术对比"}

## 参考回答

FlashAttention 优化 Attention 计算过程中的显存读写，通过分块计算减少 HBM 与片上存储之间的数据传输；PagedAttention 优化 KV Cache 的分页存储与管理，降低显存碎片和预留浪费。前者关注计算 IO，后者关注缓存资源管理。

### 实现层理解

FlashAttention 通过 Tiling 等方式避免将大规模中间 Attention 矩阵反复写入 HBM，同时保持精确 Attention 计算。PagedAttention 将 KV Cache 切分为固定大小的 Block，通过逻辑 Block 到物理 Block 的映射管理请求缓存。两者解决的问题不同，可以在同一推理系统中协同使用。

### 深入追问
- FlashAttention 为什么称为 IO-Aware？
- PagedAttention 如何降低显存碎片？
- Continuous Batching 与 PagedAttention 是否是同一类技术？
- 为什么 PagedAttention 对高并发服务尤其重要？

- [FlashAttention 论文](https://proceedings.neurips.cc/paper_files/paper/2022/hash/67d57c32e20fd0a7a302cb81d36e40d5-Abstract-Conference.html) · [PagedAttention 论文](https://doi.org/10.1145/3600006.3613165)

### 关联专题资料

- [模型压缩与推理优化](#/doc/llm-compression-and-inference-optimization)
