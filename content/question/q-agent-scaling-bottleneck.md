{"id":"q-agent-scaling-bottleneck","title":"增加 Agent 实例后吞吐为什么没有提升？如何定位 P99 延迟？","type":"question","category":"模型推理与部署","date":"2026-12-02","summary":"第十一批面经整理：增加 Agent 实例后吞吐为什么没有提升？如何定位 P99 延迟？","tags":[],"related":["agent-service-operations"],"stage":"性能影响","status":"initial","source":"本地技术与面试问答原稿 Q146、Q154、Q156；K219、K222、K225–K232；用户提供的第十一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T07:45:01.000Z","followups":["q-interview-215"]}

## 参考回答
我先测完整任务链路，而不是直接扩 Worker。Agent 的耗时包含任务排队、每一轮模型排队、prefill/decode、工具执行、数据库提交和网络。Worker 数量增加只会提高提交能力，如果共享的模型服务、工具或数据库已经饱和，会把排队转移到下游，甚至因抢占、缓存竞争和限流导致 P99 上升。

我会从 Trace 分解慢任务的关键路径，同时看 vLLM 的请求队列、TTFT、TPOT、KV Cache 使用率、抢占和吞吐；再用固定请求分布做逐层压测，分别改变 Worker 数、推理并发和 token 预算。先确认瓶颈，再扩容或优化。对真实服务应控制到达率，使用背压和租户配额，不能只看 GPU 利用率。

## 深入理解
### 3.1 定义可测量的时间轴
![请求级与任务级延迟](/media/batch11-latency-trace.svg)
任务首事件（例如已入队）不等于 LLM TTFT（请求到首个生成 token），也不等于首个用户可见文本（可能先产生内部工具调用或推理）。从客户侧与服务端分别埋点：accepted、worker_start、model_sent、first_token、last_token、tool_start/end、commit、delivered。跨机器用同进程单调时钟计算 span duration，使用 trace_id 关联；不能直接减不同机器的墙钟。

P99 是 99% 样本不超过的耗时，不是最大耗时；小样本的 P99 很不稳定。不能把各阶段 P99 直接相加，也不能把并行工具耗时简单相加，应用同一慢请求的关键路径定位。按输入长度、输出长度、任务类别、缓存冷暖、租户拆分分布。

### 3.2 容量估算
假设模型每秒可提供 240 个有效生成 token（固定混合负载实测的示意值），平均每任务消耗 1200 输出 token，单看 decode 上限约 0.2 task/s，即 12 task/min；还要考虑 prefill 和工具的约束。若平均每任务占用 Worker 20 秒，4 个 Worker 的理想上限也为 0.2 task/s，增加到 8 个只提升 Worker 上限，模型仍限制吞吐。该算式不能替代实测，prefill/decode 共享资源，二者不独立。Little's Law：稳定系统中平均在途量 L=λW，例如 0.2 task/s、平均 30 秒，则平均在途 6 项，不是最大并发承诺。

![共享下游导致扩容失效](/media/batch11-scaling.svg)

### 3.3 排查树
| 现象 | 优先检查 | 实验及调整 |
|---|---|---|
| Worker 队列增长、GPU 有余量 | Worker、DB 锁、工具连接池 | 固定模型负载增 Worker，测领取等待、锁和空闲比例 |
| 模型队列增长、TTFT 增长 | token 预算、prefill、GPU 饱和 | 固定输出长度改变输入，测排队与 prefill；限制入队、调 batch |
| ITL 恶化、KV 紧张、抢占 | 活跃序列、长上下文、缓存块 | 限制同时活跃长请求，评估 KV 精度或压缩 |
| GPU 利用低仍慢 | CPU tokenizer、Python 调度、网络、工具 | mock 工具和模型、CPU profile；不要盲目扩 GPU |
| 少数请求拖长 | 超长输出、重复工具、外部重试 | 按 task trace 分类，限制轮次/超时/输出预算 |

压测先测单请求冷/暖性能，再用固定分布做闭环并发曲线和开放环到达率曲线。闭环会在慢时自动减小到达率，可能掩盖过载；开放环须记录排队、拒绝、超时和成功 goodput。每档重复并保留原始样本，P99 需足够样本。SLA 合格任务/秒（goodput）比盲目追 token/s 更有业务意义。压测系统本身不能成为瓶颈。

## 项目实践
现有单机 PostgreSQL 多 Worker 领取任务、vLLM 单卡服务，配置 max-num-seqs=4。Worker 数并不等于模型同时执行序列数；增加 Worker 只能提高异步工具利用率或填满模型队列。建议关联 Task/Operation/模型 request_id，并在负载对照中验证瓶颈。未给出的真实 TTFT/P99 数值不可凭估算冒充。

## 可能追问
- GPU 利用率 100% 就代表达到最大吞吐？不一定，要看 SM、显存带宽、实际 token/s、有效请求及失败率。
- 缓存命中为什么首 token 仍慢？排队、未命中后缀、长 prefix 的 attention 读取等，见 [q-cache](#/doc/q-cache)。
- 扩容后如何减少缓存损失？同会话亲和路由是选择之一，但需权衡负载均衡与热点，不能跨权限域共享敏感缓存。

## 参考来源
- [vLLM Metrics](https://docs.vllm.ai/en/latest/design/metrics/)
- [vLLM Optimization and Tuning](https://docs.vllm.ai/en/stable/configuration/optimization/)
