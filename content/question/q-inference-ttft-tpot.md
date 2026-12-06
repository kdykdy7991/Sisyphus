{"id":"q-inference-ttft-tpot","title":"TTFT 和 TPOT 分别反映什么？","type":"question","category":"模型推理与部署","date":"2026-12-06","summary":"区分首 token 延迟、后续 token 间隔和 TPOT 聚合口径。","tags":["TTFT","TPOT","ITL","性能评测"],"related":["llm-compression-and-inference-optimization","llm-inference-budget","q-llm-inference-sizing"],"source":"大模型微调与推理优化专题包_20261206.zip · 模型微调与推理优化面试问答.md · Q8","stage":"性能影响"}

## 参考回答

TTFT 是请求发出到收到第一个 Token 的时间，反映首 Token 等待体验；TPOT 是扣除首 Token 时间后，平均每个后续输出 Token 的耗时，主要反映 Decode 阶段速度。还要结合吞吐量、并发和端到端延迟一起评估。

### 实现层理解

Prefill 处理输入 Prompt 并生成首 Token，因此对 TTFT 影响明显；Decode 逐步生成后续 Token，因此 TPOT/ITL 更能反映生成阶段表现。不同基准工具对 ITL、TPOT 的聚合口径可能不同，比较时要确认公式、流式输出粒度和统计分位数。

### 深入追问
- Prefill 与 Decode 的计算特征有什么不同？
- ITL 与 TPOT 是否完全相同？
- 为什么要同时看 P50 和 P95？
- 并发提高时吞吐量和延迟通常如何变化？

当输出 token 数大于 1，且端到端计时在最后一个 token 到达时结束，单请求 TPOT 可按 $(T_{E2E}-TTFT)/(N_{output}-1)$ 估算。只输出一个 token 时没有后续间隔。跨请求比较时还要区分按请求汇总的 TPOT 与按间隔汇总的 ITL。

- [vLLM Metrics](https://docs.vllm.ai/en/stable/design/metrics/)

### 关联专题资料

- [模型压缩与推理优化](#/doc/llm-compression-and-inference-optimization)
