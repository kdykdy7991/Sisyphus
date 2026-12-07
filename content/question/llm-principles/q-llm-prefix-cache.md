{"id":"q-llm-prefix-cache","title":"Prefix Cache 和普通 KV Cache 有什么区别？Agent 如何提高前缀缓存命中率？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-prefix-cache.md","summary":"能解释跨请求复用条件、缓存失配及上下文压缩权衡。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

能解释跨请求复用条件、缓存失配及上下文压缩权衡。

## 参考回答

普通 KV Cache 主要避免一次生成中反复计算历史 token。Prefix Cache 则将已计算的完整前缀块跨请求复用，减少后续请求的 prefill 开销。Agent 的 system prompt、工具定义和历史消息经常重复，适合稳定前缀，但必须保证 token 序列及计算语义相同。

## 深入实现

缓存块身份可抽象为 hash(前一块哈希, 本块 token IDs, 额外计算身份)。若 [system][tools][history1][history2] 中修改 history1，history2 虽文本相同，前缀不同也不能复用。运行时还要检查 adapter、模型版本、multimodal 内容与租户隔离。缓存容量不足时空闲块可能被逐出。

## 追问

**Prefix Cache 可以提升 decode 速度吗？**

它直接省去重复 prefill；同等长度 decode 仍需访问历史 KV。物理共享可能间接改善容量或调度。

**上下文压缩会不会降低命中率？**

历史改写可能打破后续块命中，但较短上下文可能降低后续多轮开销；比较累计延迟、质量和任务成功率，不只优化命中率。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 3.4, 9.3 节）。
