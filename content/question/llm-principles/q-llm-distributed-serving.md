{"id":"q-llm-distributed-serving","title":"大模型多卡部署有哪些方式？为什么多卡不一定更快？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-distributed-serving.md","summary":"理解 TP/PP/DP/EP 以及 Prefill/Decode 分离的成本。","tags":["大语言模型"],"stage":"工程实践","status":"initial"}

## 考察点

理解 TP/PP/DP/EP 以及 Prefill/Decode 分离的成本。

## 参考回答

数据并行是多个模型副本分担不同请求，张量并行是把单层矩阵分片到多卡协作，流水线并行把不同层放在不同设备，专家并行针对 MoE 分布专家。是否多卡取决于单卡装载、目标吞吐、硬件互联和通信代价，不能把 GPU 数量直接等同于加速倍数。

## 深入实现

TP 可降低单卡权重占用但有每层集体通信，KV 可能分片或复制；PP 有 stage 间传输和气泡；DP 每副本要独立权重与 KV，路由会影响 prefix hit。P/D 分离可独立扩缩 prefill、decode worker，但要传输 KV。例如 4 GiB KV 经有效 20 GiB/s 链路至少约 0.2 秒，尚未计网络和排队。

## 追问

**什么情况下单卡更合适？**

模型和目标 KV 都可装下、请求少、互联慢且追求单用户低延迟时，单卡避免通信和复杂运维。

**多卡能提升上下文长度吗？**

可能，通过分片扩大有效容量，但取决于模型最大长度、KV 具体分片策略和引擎预算，不能简单相加显存。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 7.2 节）。
