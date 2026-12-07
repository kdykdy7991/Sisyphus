{"id":"q-llm-prefill-decode","title":"大模型是如何逐个生成 Token 的？Prefill 和 Decode 有什么区别？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-prefill-decode.md","summary":"理解自回归依赖、首 token 产生和两阶段性能特点。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

理解自回归依赖、首 token 产生和两阶段性能特点。

## 参考回答

大模型生成是一个自回归循环。我会把它分成两个阶段：Prefill 先处理输入 prompt，计算每层的 K/V 并缓存，最后一个位置的 logits 可以采样出首个输出 token；Decode 再把刚生成的 token 送进模型，复用历史 K/V，计算下一 token。单请求的普通 decode 存在串行依赖，但 prefill 的多个输入位置和不同请求之间可以并行。

## 深入实现

举例 prompt 有 p1、p2、p3 三个 token，prefill 产生 y1，KV 中只有 p1–p3；第一次 decode 输入 y1，写入它的 KV 并输出 y2。实际引擎在每一轮根据 token budget 调度多个序列，可混合处理 prompt 和生成 token。Prefill 的矩阵计算往往算术强度高，decode 在低 batch 时往往受权重/KV 带宽限制，但这不是绝对规律。

## 追问

**首 token 一定由 Decode 产生吗？**

逻辑上 prompt 最后一位置的 logits 就能产生首 token；引擎可能使用不同阶段命名，但无须再次把整个 prompt 输入。

**流式输出为何仍然可能卡顿？**

排队、长 prefill 干扰、调度抢占、网络缓冲及解析都可能增加 ITL；流式输出改善感知延迟，不代表总耗时变短。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 1 节）。
