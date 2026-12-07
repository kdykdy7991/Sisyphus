{"id":"q-llm-vllm-scheduler","title":"介绍一下 vLLM，它如何处理高并发和长上下文请求？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-vllm-scheduler.md","summary":"从引擎角色、分页缓存、迭代调度与异常机制说明。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

从引擎角色、分页缓存、迭代调度与异常机制说明。

## 参考回答

我主要从缓存管理和调度两个方面理解 vLLM。Paged KV Cache 按需分配物理块，避免为每条请求按最大长度预留；Continuous Batching 在迭代边界移除完成请求并接纳新请求，减少空闲。Chunked Prefill 把长 prompt 拆成小段，与 decode 请求交错执行，降低长 prefill 对流式输出的阻塞。

## 深入实现

API 层处理请求，scheduler 根据 token budget、序列限制和可用 KV blocks 选择本轮工作；cache manager 分配和回收 blocks，runner/worker 执行模型及采样，输出层负责停止和流式响应。资源不足会出现等待、抢占或重算等行为，具体版本策略不同。应结合 TTFT、ITL、吞吐和 preemption 调优。

## 追问

**max-num-seqs 和 max-num-batched-tokens 有什么区别？**

前者限制单迭代调度序列数，后者限制每迭代的 token 数。一个长 prefill 可能消耗许多 token budget，而单步 decode 通常每序列一个。

**为什么增加并发可能使每个请求更慢？**

整体权重复用提高吞吐，但每轮计算、KV 带宽竞争和排队增加，尤其尾延迟；要按 SLO 选择并发。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 6 节）。
