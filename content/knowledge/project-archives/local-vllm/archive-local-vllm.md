{"id":"archive-local-vllm","title":"本地模型与 vLLM：部署参数、显存账与缓存实测","type":"knowledge","category":"项目档案","archiveProject":"local-vllm","date":"2026-12-02","summary":"把三份启动记录拆成参数语义、显存与 KV 容量、投机解码和缓存命中口径，并说明哪些收益尚未验证。","tags":["vLLM","NVFP4","FP8 KV","Prefix Cache","MTP"],"related":["archive-satellite-agent","archive-satellite-context","archive-receiver-evaluation","archive-rag-system","llm-inference-budget","cache"],"source":"本地 qwen3.8/Vllm 启动脚本与日志，Router 与接收机实验归档，2026-12-02 运行观察","factStatus":"实现与验收边界见正文"}

## 三类负载，两个服务，一张卡

用户确认全面负责本地模型部署。本机同时存在三类推理负载：

- **生成服务**：Qwen3.8-27B-NVFP4，服务于 Agent 分析与工具调用，端口 8000。
- **向量服务**：Qwen3-Embedding-0.6B，pooling runner，端口 8004，供 RAG 检索使用。
- **接收机候选打分**：训练版 Kev 的本地服务在 18008，走另一套加载路径，不属于 vLLM 部署。

![三类客户端分别访问生成与向量服务；生成服务的四个上限各管不同维度，显存由权重、KV 与运行时余量组成](/media/archive-vllm-serving-stack.svg)

三者共享同一张 RTX PRO 5000 Blackwell（48,935 MiB），但不同时满载：生成服务按 0.8 的显存比例预占，向量服务按 0.1，训练版 Kev 只在评测时启动。这个排布决定了“能不能同时跑”，也决定了任何单服务性能数字都必须注明其他服务是否在跑。

## 三份可以交叉核对的启动记录

| 启动记录 | 模型与引擎 | 主要设置 | 启动报告 |
| --- | --- | --- | --- |
| 2026-11-26 | Qwen3.8-27B-NVFP4，vLLM 0.27.1，TP 1 | 单请求上限 262,144、序列上限 4、批 Token 8192、显存比例 0.8、FP8 KV、chunked prefill、Prefix Cache、MTP 2 | 权重 22.13 GiB，KV 可用 12.87 GiB，369,384 缓存 Token，按最大请求估算 1.41 倍 |
| 2026-08-12 | Qwen3.6-35B-A3B-NVFP4，vLLM 0.25.1，TP 1 | 上限 180,000、4、8192、0.65、ModelOpt、FP8 KV、eager、flashinfer、marlin | 权重 20.4 GiB，KV 可用 8.28 GiB，837,303 缓存 Token，按最大请求估算 4.65 倍 |
| 2026-11-04 | Qwen3-Embedding-0.6B，vLLM 0.25.1 | pooling、FP16、最长 1024、显存比例 0.1 | 加载约 1.12 GiB，启动完成；日志有 Embeddings 200 |

两份生成服务的对比更像**历史配置演进**：模型不同、引擎版本不同、量化后端不同、使用条件不同。把它们相减得到“优化了多少”，是把四个变量混成一个。

PID 文件只说明脚本写过这个号。要证明某次启动，需要日志里的参数段、权重加载与 KV 初始化；要证明服务在线，需要后续的请求日志。2026-11-26 那次启动的进程号在 12-02 的日志里仍有请求与指标输出，说明它确实连续服务过；但这仍不等于有 SLA 或容量承诺。

## 四个上限，四种不同的资源

初学者最容易把 `max-model-len`、`max-num-seqs`、`max-num-batched-tokens` 当成同一类“并发数”。它们约束的是不同东西：

| 参数 | 约束对象 | 调大的后果 |
| --- | --- | --- |
| `--max-model-len 262144` | 单个请求的输入 + 输出总长 | 单请求可更长，但 KV 预留更大，能同时放的序列更少 |
| `--max-num-seqs 4` | 调度器同时处理的序列数 | 短请求并发更高，但长请求仍受 KV 限制 |
| `--max-num-batched-tokens 8192` | 一步调度里 Prefill 与 Decode 的工作量 | 吞吐提高、首 Token 延迟可能变差 |
| `--gpu-memory-utilization 0.8` | 进程可占的显存比例 | KV 空间变大，但留给其他进程的余量变小 |

日志把关系写得很直白：

```text
GPU KV cache size: 369,384 tokens
Maximum concurrency for 262,144 tokens per request: 1.41x
```

369,384 ÷ 262,144 = 1.41。意思是：如果每个请求都塞满 262K，连两个都放不下。序列上限 4 只对短请求有意义。另一份 08-12 的记录是 837,303 ÷ 180,000 = 4.65，看着“更宽”，但那是不同的模型与不同的上限，不能说明那边优化得更好。

### 每 Token 的 KV 占用

由 12.87 GiB ÷ 369,384 Token 可以反推每 Token 约 36.5 KiB。08-12 那份是 8.28 GiB ÷ 837,303 ≈ 10.4 KiB。两者都开 FP8 KV，差距来自模型结构（层数、KV 头数、head_dim）而不是某个开关。

这个反推有用：它能解释“为什么加长上下文会把并发挤没”，也能在换模型时快速估算容量。但它依赖引擎的分块与对齐，不能当作精确值对外承诺。

### 显存账要区分“分配”与“占用”

11-26 的账是：权重 22.13 GiB + KV 12.87 GiB ≈ 35 GiB，剩下的约 12.8 GiB 是激活、CUDA Graph、通信缓冲与碎片。这是引擎自己报的可用量，不是 `nvidia-smi` 的进程占用。

同理，训练日志里的 17.88 GiB 是 PyTorch 峰值**分配**，整机占用还要加上上下文、CUDA 库与原服务残留。两个数字放在一张表里比较，会得出错误结论。

## 启动链路里那些容易忽略的细节

11-26 的日志显示，`torch.compile` 先直接加载 AOT 编译缓存（4.26 s 与 0.10 s），然后才算 KV、抓 CUDA Graph，`init engine` 共 14.81 s。这说明“启动快”很大程度依赖编译缓存命中；换模型、换驱动或清缓存后，冷启动会明显变长。

Embedding 服务的启动更轻：权重加载 0.88 s，路由注册 `/pooling`，然后开始服务。它的 200 响应只证明“这个端口在日志时段收到过请求”，不证明 RAG 生产环境指向它——部署清单仍需核对 `embedding.base_url`。

### 模型名、工具解析器与模板必须成套

`--served-model-name Qwen` 是调用方看到的名字，与磁盘上的模型目录无关。真正影响工具调用能否被解析的是三件套：

- `--enable-auto-tool-choice` 打开工具选择；
- `--tool-call-parser qwen3_xml`（11-26）或 `qwen3_coder`（08-12）决定如何从输出里抽结构化调用；
- `--reasoning-parser qwen3` 决定思考内容如何分离；08-12 还用 `default-chat-template-kwargs '{"enable_thinking": false}'` 默认关闭思考。

换权重、换模板却不换解析器，最常见的现象是“HTTP 200、文本看起来也对，但 Agent 收不到 tool_call”。验证要落到原始消息、结构化调用和返回事件三层，不能只看状态码。

## Prefix Cache：从“开了”到“这条命中”

`--enable-prefix-caching` 只是允许复用。是否命中取决于前缀是否逐 Token 相同、块是否对齐、缓存是否还在。

Router 的 11-24 隔离实验通过出站代理保存真实请求：固定轨迹重放、输出上限 1、warm 组复用 salt、cold 组每次换 salt。R4 首配对的一段轨迹里，两组每条序列输入都是 90,871 Token，warm 复用 40,000（44.0%），cold 为 0。

这个 44% 只覆盖指定请求集。重放的首增量不含完整多步 Agent 的排队与工具等待，不能当成“任务时延降低 44%”。

### 折叠会打断前缀

自主轨迹启用 ReFold 后，第一次实际折叠时缓存读取从 8,000 掉到 0，随后回到 6,400。原因很直接：卡片替换了历史消息，前缀变了，之前的 KV 前缀作废。

这与“折叠省 Token”不矛盾，但必须一起报：省下的是输入 Token，付出的是缓存重建。两者相抵后是否划算，取决于计价与任务结构，详见[上下文实验](#/doc/archive-satellite-context)。

### 聚合法与单请求法的差别

12-02 的服务日志里，引擎累计 `Prefix cache hit rate: 90.7%`，同时只有 1 个请求在跑、KV 使用率 9.3%。这个 90.7% 是**引擎自启动以来的聚合命中率**，被大量短请求和重复系统提示词拉高；它不能回答“下一个 Agent 请求会不会命中”。

同理，接收机补测里“整组尝试”的延迟变化是 1.32 倍，“确认命中的配对”是 2.26 倍。只报后者，等于把“没命中的大多数”从分母里删掉。

## MTP 投机解码：有指标，但还不能说加速

11-26 的配置是 `--speculative-config '{"method":"mtp","num_speculative_tokens":2}'`。日志里的 `SpecDecoding metrics` 给出了可核对的量：

| 时段 | 平均接受长度 | 逐位接受率 | 平均 draft 接受率 | 接受/草拟 Token |
| --- | ---: | --- | ---: | --- |
| 12-02 11:21 | 2.18–2.60 | 0.695/0.486 至 0.850/0.750 | 59.1%–80.0% | 306/518 等 |
| 12-02 15:45 | 2.29–2.73 | 0.714/0.571 至 0.921/0.813 | 64.3%–86.7% | 348/450 等 |

配置 2 个 draft Token 时，一次验证最多前进 3 个位置（2 个 draft + 1 个 bonus），实测平均接受长度 2.2–2.7，说明多数时候能吃到 2 个以上。逐位接受率第一位高于第二位，符合“越往后越难”的直觉。

但这些数字**不能证明加速**：

- 没有同一请求、同一时段的 MTP 关闭对照。
- 接受率高只说明 draft 准，验证开销、KV 读写与调度是否被摊薄仍要看吞吐。
- 服务多数时间 `Running: 0–1 reqs`，未饱和时投机主要影响单请求延迟，不影响总吞吐。

要写“MTP 带来 X% 提升”，需要单变量开关、固定长度分布、报告 TTFT、每流输出速率、P95 与服务吞吐。

## 接收机补测：缓存真实性的另一组证据

接收机评测的轻量 HTTP 补测更接近接口比较：同卡、两端分进程独占、按长度分档抽 20 个样本、每种缓存条件三次。

| 项 | Qwen | Kev |
| --- | ---: | ---: |
| 无缓存均值 / P95 | 416.0 / 785.5 ms | 117.9 / 193.1 ms |
| 缓存尝试确认命中 | 15/60 | 60/60 |
| 命中来源 | 全部 ≥4K 档，每次复用 3,200 Token | 全档 |
| 确认命中的 P95 | 359.7 ms | 38.0 ms |
| 冷启动 | 约 80.1 s | 约 6.1 s |

三个方法学要点：

1. **“尝试”不等于“命中”。** Qwen 的 60 次尝试里 45 次没命中，若按尝试组算，延迟只从 416.0 降到 315.0（1.32 倍）；若只算命中配对，是 2.26 倍。前者才接近用户感受。
2. **块对齐由模型与模板决定。** 日志里的 1,600 Token 对齐块属于混合模型的配置，不能套到 Kev 或另一个 Qwen 版本。
3. **冷启动复用了本地权重与系统文件缓存**，不是“从零拉模型”。

归因也做了约束：补测用独占服务的 Prometheus 差值，只有相关请求计数恰好 +1 才归因单请求；Kev 报的是本地服务模型计时，没有拆 Prefill/Decode，因此只能比较端到端接口，不能横向相减内部分段。

## 如果要证明“某个优化有用”，需要什么

| 优化项 | 单变量做法 | 必须同时报告 |
| --- | --- | --- |
| 权重量化（NVFP4） | 同模型、同引擎，仅换量化 | 质量回归、显存、吞吐、TTFT |
| FP8 KV | 仅切 `kv-cache-dtype` | 长上下文质量、KV 容量、并发 |
| Prefix Cache | 同轨迹 warm/cold，固定 salt | 实际命中 Token、未命中 Token、任务时延 |
| MTP | 仅切 `speculative-config` | 接受长度、draft 开销、P95、吞吐 |
| chunked prefill | 仅切开关 | 长输入 TTFT、混合负载吞吐 |

现有证据支持：历史运行配置、显存与 KV 容量、接口可用性、缓存命中的真实性与量级、MTP 的运行指标。**不支持**：任一开关的独立收益、生产成本节省、生产 SLA。

## 资料定位

- `qwen3.8/start_Vllm.sh`、`stop_Vllm.sh`、`vllm.log`（11-26 启动段与 12-02 运行段）；`Vllm/start_Vllm.sh`、`vllm.log`（08-12 段）；`Vllm/start_qwen3_embedding.sh`、`logs/qwen3-embedding.log`。这些目录没有 Git 工作树，按日志日期区分。
- `skdy-agent-acceptance/specs/005-context-management/evidence/context-management-performance-review.md` 与 `performance/runs.md`、`operations.csv`。
- `jev_star/experiments/kev-zh-ops/strategy_eval_v1/performance_probe_report.md` 与同目录探测脚本。
- 通用显存预算见[推理显存预算](#/doc/llm-inference-budget)，缓存原理见[KV Cache 与 Prefix Cache](#/doc/cache)。未复制原日志中的地址、密钥、PID 与业务记录。
