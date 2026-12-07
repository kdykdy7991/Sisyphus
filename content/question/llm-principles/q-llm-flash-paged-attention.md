{"id":"q-llm-flash-paged-attention","title":"FlashAttention 和 PagedAttention 有什么区别？两者能一起用吗？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-flash-paged-attention.md","summary":"区分算子 I/O 优化和服务级 KV 布局管理。","tags":["大语言模型"],"stage":"技术对比","status":"initial"}

## 考察点

区分算子 I/O 优化和服务级 KV 布局管理。

## 参考回答

FlashAttention 优化的是注意力计算本身：分块读写，利用在线 softmax，避免在 HBM 中显式保存完整注意力矩阵。PagedAttention 解决的是推理中大量请求的 KV Cache 动态分配和访问，把逻辑连续的序列映射到非连续物理块。两者优化层次不同，可以在支持 paged KV 的 attention backend 中结合。

## 深入实现

FlashAttention 通过维护每行最大值、指数和与加权输出，在处理新 score tile 时对旧统计量重新缩放，得到数学等价的 dense attention；不是降低 dense attention 的 O(N²) FLOPs。PagedAttention 的 block table 例如把 A 的逻辑 0、1、2 映射到 P7、P1、P5，kernel 按映射读取，尾块仍有少量浪费。新版本 vLLM 的多种后端可直接支持 paged cache，不能把早期单独 kernel 当成唯一实现。

## 追问

**PagedAttention 为什么能提高吞吐？**

减少过度预留与内存碎片，提高有效 KV 容量，从而允许更多活跃请求；不是一定缩短单步 attention 耗时。

**FlashAttention 是否改变模型精度？**

数学上是 exact attention，而非近似；不同浮点顺序可能出现数值舍入差异，需验证业务效果。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 5.2, 6.2 节）。
