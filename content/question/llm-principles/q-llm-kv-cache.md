{"id":"q-llm-kv-cache","title":"KV Cache 为什么能加速推理？为什么不缓存 Q？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-kv-cache.md","summary":"理解因果注意力的可复用状态与计算复杂度。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

理解因果注意力的可复用状态与计算复杂度。

## 参考回答

KV Cache 缓存的是每一层历史 token 的 key 和 value。因为因果注意力下历史位置不会受未来 token 影响，后续生成只需要计算新 token 的 Q/K/V，再用新 Q 和历史 K/V 计算注意力。过去的 Q 是为了过去那个位置的输出，不参与新位置的查询，因此通常不需要持久缓存。

## 深入实现

单层 K/V 的概念形状为 [B,Hkv,L,D]，单步 Q 为 [B,Hq,1,D]；每一步追加新 K/V。无缓存需要反复运行历史前缀的完整前向，有缓存只计算新 token 的前向及其对历史的注意力。dense attention 的单步读取和计算仍随 L 增长。缓存不是最终输出，也不是预先计算所有注意力权重。

## 追问

**为什么长上下文有缓存还是慢？**

decode 仍要访问大量历史 KV，权重和 KV 带宽、注意力计算以及显存容量仍是瓶颈。

**历史消息被修改后还能复用吗？**

只可安全复用修改之前的相同计算前缀；位置、模型、adapter 等必须兼容。修改点之后的 KV 一般失效。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 3 节）。
