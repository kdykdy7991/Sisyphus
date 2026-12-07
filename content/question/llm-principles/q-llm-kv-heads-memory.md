{"id":"q-llm-kv-heads-memory","title":"MHA、GQA、MQA 有什么区别？如何估算 KV Cache 显存？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-kv-heads-memory.md","summary":"从模型 config 推导真实缓存预算，避免用 Q heads 误算。","tags":["大语言模型"],"stage":"性能影响","status":"initial"}

## 考察点

从模型 config 推导真实缓存预算，避免用 Q heads 误算。

## 参考回答

MHA 每个 Q head 有独立 K/V head，MQA 让所有 Q heads 共享一套 K/V，GQA 则让一组 Q heads 共享。这样在保留多个 query heads 的同时减少缓存和带宽需求。我会直接读取模型配置中的层数、KV heads、head_dim、cache dtype，再乘有效上下文 token 数来估算。

## 深入实现

标准完整注意力公式是 2×层数×KV heads×head_dim×每元素字节数×所有活跃序列长度之和。32 层、8 KV heads、128 head_dim、BF16 时，每 token 是 131072 bytes=128 KiB。32K 单序列占 4 GiB，16 条各 32K 就是 64 GiB。若 MHA 32 KV heads，同条件要 16 GiB/序列。若 FP8 缓存，纯数据约减半；真实容量还需考虑 scale、block padding、分片和工作区。

## 追问

**权重量化会让 KV 变成 INT4 吗？**

不会自动变化，两者是独立的精度配置。

**为什么实际模型不能套统一公式？**

混合 attention/SSM、滑窗、MLA、不同层结构或 TP 下的 KV 复制都会改变计算，需要逐层核对。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 3.2–3.3 节）。
