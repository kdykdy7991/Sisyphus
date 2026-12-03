{"id":"q-llm-inference-sizing","title":"如何估算一个 LLM 的显存需求、上下文容量与实际推理性能？","type":"question","category":"模型推理与部署","date":"2026-12-02","summary":"第十一批面经整理：如何估算一个 LLM 的显存需求、上下文容量与实际推理性能？","tags":[],"related":["llm-inference-budget","agent-service-operations"],"stage":"性能影响","status":"initial","source":"本地技术与面试问答原稿 Q082–Q084、Q096–Q098、Q152、Q202；K153、K154、K158–K160、K178–K182；用户提供的第十一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T07:45:01.000Z"}

## 参考回答
我把内存需求分为模型常驻权重、KV Cache、激活与临时 workspace、CUDA Graph 或引擎缓冲以及安全余量。权重粗估为参数量×位宽/8，普通 attention 的 KV Cache 由层数、KV heads、head dim、缓存长度和精度决定，并发独立序列需要累加。然后核查 checkpoint 的实际量化格式、架构、硬件支持和引擎分配策略。装得下只是第一步，必须在目标上下文长度和真实并发下测试是否 OOM、抢占、延迟和吞吐是否满足 SLA。CPU 推理则还要考虑系统 RAM、内存带宽、线程和后端支持。

## 深入理解
### 3.1 权重与 KV 的明确计算
以假设的普通 7B dense decoder 为例（不是任何指定 checkpoint）：32 attention 层、8 KV heads、head dim=128，所有 attention 为全长度 causal attention。每个参数 FP16 2 B 或 4bit 0.5 B，单位换算 1 GiB=2³⁰ B。

| 量化位宽 | 纯权重十进制 GB | 纯权重 GiB |
|---|---:|---:|
| FP16/BF16 | 14 | 13.04 |
| 8bit | 7 | 6.52 |
| 4bit | 3.5 | 3.26 |

实际含 scale、部分高精度层、对齐、加载与运行时 buffers，不能直接等同于磁盘文件大小。普通 attention KV：

$$M_{KV}=2 L H_{KV} d_h s \sum_{i=1}^{B}T_i$$

单个序列 FP16 每 token 128 KiB，FP8 64 KiB。T_i 为当前已缓存长度（输入加生成部分），并发独立序列累加，prefix sharing、块舍入及其他架构另算。

| 长度/序列数 | FP16 KV | FP8 KV |
|---|---:|---:|
| 8192 × 1 | 1 GiB | 0.5 GiB |
| 8192 × 4 | 4 GiB | 2 GiB |
| 32768 × 1 | 4 GiB | 2 GiB |
| 32768 × 4 | 16 GiB | 8 GiB |

![容量随上下文与并发增长](/media/batch11-kv-capacity.svg)

### 3.2 反推可容纳的总 token
假设一块 12 GiB 卡，可用于引擎 10.8 GiB（假设 90%），量化权重及其元数据占 4 GiB，其余运行开销预留 2 GiB，剩余 4.8 GiB 给 KV。按 FP16 128 KiB/token 粗略可容纳 39,321 个总缓存 token；若 4 条独立序列均分约 9830 token/条；FP8 理论可容纳约 78,643 总 token，但还需 scales 等。这不是引擎保证的容量，实际按块向下取整并留出运行余量。不能把模型宣称 128k 上下文误认为该 GPU 能同时跑 4 条 128k。

```python
from math import floor
GiB = 2**30
per_token = 2 * layers * kv_heads * head_dim * kv_bytes
usable = int(gpu_total_bytes * utilization) - actual_weight_bytes - runtime_reserve_bytes
if usable <= 0: raise ValueError('no KV budget')
# 理想无共享、普通全 attention；真实还要对齐 block
max_total_tokens = floor(usable / per_token)
```

### 3.3 真实模型为何不能直接套公式
GQA/MQA 减少 KV heads；滑动窗口 attention 可能只保留必要历史，MLA、混合 attention/状态空间架构、模型并行及 prefix sharing 改变实际内存结构。必须读取具体 checkpoint config（attention 层数、`num_key_value_heads`、head dim、attention 类型、dtype）与引擎 KV 配置/日志；MoE 计算使用激活专家但权重常驻仍需按实际加载总参数计算。不要用模型名字中的 27B 或理论 bit 数倒推精确显存。

![运行内存预算](/media/batch11-memory-budget.svg)

### 3.4 从能启动到能稳定服务
1. 检查可用 RAM/VRAM、驱动、checkpoint 格式和内核；留 OS 及其他进程余量。
2. 加载 checkpoint，记录空闲/启动峰值显存、引擎 KV blocks 与容量日志，分别测冷启动和暖机。
3. 单请求从短输入逐步增长到目标长度，限制输出、记录 TTFT、TPOT、peak memory。
4. 逐档加并发，模拟长短混合，测成功率、OOM、preemption、排队、P95/P99、吞吐；在达到 SLA 前停止继续施压。
5. 比较不同精度、缓存策略和 batch 参数，复跑业务质量集。CPU 推理同时测 RSS、带宽、线程配置、持续性能与系统可用 RAM。

## 项目实践
当前部署：RTX PRO 5000 Blackwell 48GB、vLLM + Qwen3.8-27B NVFP4、FP8 KV Cache、最大序列长度 262144、max-num-seqs=4、MTP2。27B 纯 4bit 理论约 13.5 GB（12.57 GiB），不是实测权重或总显存。262144 是配置的长度上限，不表示 4 路满长能同时驻留。需要用真实模型配置、日志和目标负载测定；7B 示例不是该项目模型的层数。

## 可能追问
- `gpu-memory-utilization=1.0` 是否最优？不是，通常需给驱动、其他进程和波动留余量；含义依版本而定，不能当安全保证。
- CPU offload 能解决所有 OOM 吗？可能减轻设备显存压力，但 PCIe/内存带宽、同步及延迟代价明显。
- 量化后文件小了就能运行？不能；还要计算缓存、临时峰值及运行内核是否支持。

## 参考来源
- [vLLM Engine Arguments](https://docs.vllm.ai/en/latest/configuration/engine_args/)
- [vLLM Quantized KV Cache](https://docs.vllm.ai/en/stable/features/quantization/quantized_kvcache/)
- [Hugging Face Cache Strategies](https://huggingface.co/docs/transformers/en/kv_cache)
