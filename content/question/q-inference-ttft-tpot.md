{"id":"q-inference-ttft-tpot","title":"首 Token 延迟（TTFT）和后续每 Token 耗时（TPOT）分别反映什么？","type":"question","category":"模型推理与部署","date":"2026-12-06","summary":"区分首 token 延迟、后续 token 间隔和 TPOT 聚合口径。","tags":["TTFT","TPOT","ITL","性能评测"],"related":["backend-service","q-llm-inference-sizing"],"source":"大模型微调与推理优化专题包_20261206.zip · 模型微调与推理优化面试问答.md · Q8","stage":"性能影响","updatedAt":"2026-12-07T06:18:21.542Z"}

## 参考回答

首 Token 延迟（TTFT，Time to First Token）是从发出请求到收到第一个 Token 的时间。后续每 Token 平均耗时（TPOT，Time per Output Token）衡量首 Token 之后每个输出 Token 平均花多长时间，主要反映解码阶段的速度。还要结合吞吐量、并发和端到端延迟一起评估。

### 实现层理解

预填充（Prefill）处理输入提示词，对 TTFT 影响明显。解码（Decode）逐步生成输出，相邻输出 Token 的间隔（ITL，Inter-Token Latency）可用于观察生成过程中每一步的等待时间。不同基准工具对 ITL、TPOT 的聚合口径可能不同，比较时要确认公式、流式输出粒度和统计分位数。

### 深入追问
- Prefill 与 Decode 的计算特征有什么不同？
- ITL 与 TPOT 是否完全相同？
- 为什么要同时看 P50 和 P95？
- 并发提高时吞吐量和延迟通常如何变化？

当输出 token 数大于 1，且端到端计时在最后一个 token 到达时结束，单请求 TPOT 可按下式估算。

$$
\mathrm{TPOT}=\frac{T_{\mathrm{E2E}}-\mathrm{TTFT}}{N_{\mathrm{output}}-1}
$$

$T_{\mathrm{E2E}}$ 是端到端耗时，$N_{\mathrm{output}}$ 是输出 Token 数。只输出一个 Token 时没有后续间隔。跨请求比较时还要区分按请求汇总的 TPOT 与按间隔汇总的 ITL。

- [vLLM Metrics](https://docs.vllm.ai/en/stable/design/metrics/)

### 关联专题资料

- [大模型服务与推理指标](#/doc/backend-service)
