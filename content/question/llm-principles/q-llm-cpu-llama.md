{"id":"q-llm-cpu-llama","title":"CPU 能运行 7B 模型吗？为什么 llama.cpp 在一些 CPU 场景更快？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-cpu-llama.md","summary":"区分内存容量与带宽瓶颈、框架特性及对照验证。","tags":["大语言模型"],"stage":"技术选型","status":"initial"}

## 考察点

区分内存容量与带宽瓶颈、框架特性及对照验证。

## 参考回答

能不能装下和跑得快不快是两个问题。CPU-only 需要系统 RAM 容纳权重、KV 和工作区，7B 4-bit 权重文件可能约 4–5 GB，但还要看上下文、实际模型和系统余量。llama.cpp 对 GGUF 量化布局、SIMD、多线程及 CPU/GPU offload 有专门支持，在某些负载下表现很好，但不能说它一定快于 ONNX Runtime。

## 深入实现

低 batch decode 通常反复读取大部分稠密权重。若每步读 4.5 GB、有效带宽 50 GB/s，忽略其他开销粗略上界约 11.1 token/s。实际受量化内核、KV、线程、NUMA 和 page fault 等影响。ORT 同样有图融合、量化和 EP；GenAI 支持生成循环与 KV，需实测比较。

## 追问

**如何公平比较两个框架？**

相同模型和可比的量化精度、线程、硬件、输入/输出 token 长度、预热方式，分别报告 prompt 和 decode 速度、峰值内存及业务质量。

**为什么内存大不一定快？**

内存容量决定能否装下，带宽、延迟、计算与 kernel 决定读取处理速度。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 4.3, 8 节）。
