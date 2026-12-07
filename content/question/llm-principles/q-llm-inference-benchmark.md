{"id":"q-llm-inference-benchmark","title":"如何评测大模型推理性能？TTFT、TPOT、ITL 和吞吐量分别是什么？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-inference-benchmark.md","summary":"明确测量边界、负载分布、尾延迟和业务 SLO。","tags":["大语言模型"],"stage":"实验评测","status":"initial"}

## 考察点

明确测量边界、负载分布、尾延迟和业务 SLO。

## 参考回答

我会同时看首 token 延迟、生成速度、整体吞吐和业务成功率。TTFT 是从请求开始到首 token 的时间，ITL 是相邻 token 的间隔，TPOT 是单请求首末间隔除以输出 token 数减一。吞吐是固定窗口内的请求或 token 处理量。不能只用一次回答的总秒数评判模型部署效果。

## 深入实现

若请求 0 秒发出、0.4 秒首 token、4.4 秒末 token、输出 101 tokens，则 TTFT 400ms、TPOT 40ms/token、首末间隔速率约25 token/s，E2E 约4.4s。并发测试另按实际窗口统计 throughput。固定模型、采样、量化、prompt/output 长度，分冷启动、冷前缀和热前缀，多次重复并报告尾延迟、错误与 preemption。

## 追问

**为什么高吞吐不一定是更好的服务？**

可能排队很久或大量请求超时，goodput 应只统计满足成功、质量和时延 SLO 的工作量。

**Agent 端到端延迟怎么拆？**

区分模型 prefill/decode、工具、检索、网络与 runtime 调度，统计多轮累计耗时，并验证工具调用和任务完成率。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 9 节）。
