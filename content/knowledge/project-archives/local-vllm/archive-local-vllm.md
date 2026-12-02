{"id":"archive-local-vllm","title":"本地模型部署与 vLLM 推理优化：实际运行配置","type":"knowledge","category":"项目档案","archiveProject":"local-vllm","date":"2026-12-02","summary":"并列两套生成配置与 Embedding 进程，区分脚本、日志和容量估算。","tags":["vLLM","NVFP4","FP8 KV","项目档案"],"related":["archive-local-vllm-measurement","archive-satellite-context","archive-rag-system","llm-inference-budget"],"source":"本地 qwen3.8 与 Vllm 目录启动脚本、运行日志；关联 Router 隔离实验","factStatus":"实现与验收边界见正文"}

## 服务分工和职责

本地部署包含生成推理与 Embedding 两类入口。生成进程提供 Chat Completions，供 Agent 等调用；Embedding 启动脚本通过 pooling runner 启动独立模型，本机日志保存实际 Embeddings 200 响应。用户确认全面负责本项目。RAG 仓库支持独立配置 Embedding provider，档案未将本地 Embedding 有运行记录直接视为当前 RAG 生产环境使用该实例。

## 两组生成记录和一个 Embedding 服务

| 记录 | 模型与引擎 | 脚本关键项 | 历史运行证据 |
| --- | --- | --- | --- |
| 2026-11-26 Qwen3.8 | Qwen3.8-27B-NVFP4，vLLM 0.27.1，TP 1 | 上下文上限 262,144，调度序列 4，批 Token 8192，显存比例 0.8，FP8 KV，分块 Prefill、前缀缓存、MTP 2 | 最近启动日志记录模型加载 22.13 GiB、可用 KV 12.87 GiB、369,384 Token、按最大请求长度估算 1.41 倍 |
| 2026-08-12 Qwen3.6 | Qwen3.6-35B-A3B-NVFP4，vLLM 0.25.1，TP 1 | 180,000、4、8192、0.65、ModelOpt、FP8 KV，脚本显式 eager | 日志记录模型加载 20.4 GiB、可用 KV 8.28 GiB、837,303 Token、长请求容量估算 4.65 倍 |
| 2026-11-04 Embedding | Qwen3-Embedding-0.6B，vLLM 0.25.1 | pooling、FP16、最长 1024、显存比例 0.1 | 日志有启动完成及 Embeddings HTTP 200；加载报告约 1.12 GiB |

Qwen3.8 的采样实验记录使用一张 RTX PRO 5000 Blackwell，48,935 MiB；本轮本机 GPU 查询也见同型号与容量。两组启动记录的模型架构、后端、引擎版本和运行条件都不同，不能把 KV Token 数差异归因于单一开关。PID 文件与日志只能辅助识别实例，旧 PID 不能当作服务在线证明。

## 这些参数解决什么问题

最大模型长度控制单请求允许的上下文，序列配置上限控制调度约束，批 Token 预算影响同轮工作量。369,384 个缓存 Token 和 262,144 的请求上限意味着启动报告只估算约 1.41 个满长度请求的容量；序列上限 4 并不保证四个任务都能同时跑满窗口。实际并发还受输入输出分布、共享前缀、模型混合层和到达速率影响。

NVFP4 是这里所用模型权重表示，FP8 KV 则面向运行时缓存，两者分开计。工具调用与推理解析器也是协议适配：Qwen3.8 脚本用 `qwen3_xml` 与 `qwen3`，旧生成脚本的工具解析器为 `qwen3_coder`。能正常返回 Chat Completion 不足以验证结构化工具事件完整，应查实际调用记录。函数开启的证据与收益对照见[推理优化的测量口径](#/doc/archive-local-vllm-measurement)。

## 来源

- 源目录 `qwen3.8/start_Vllm.sh`、`qwen3.8/stop_Vllm.sh` 和 `qwen3.8/vllm.log` 的 2026-11-26 启动段。
- 源目录 `Vllm/start_Vllm.sh`、`Vllm/vllm.log` 2026-08-12 启动段及 `Vllm/start_qwen3_embedding.sh`、`Vllm/logs/qwen3-embedding.log` 2026-11-04 启动与请求记录。
- 两个目录没有 Git 工作树。脚本本身不能还原所有历史启动配置，实际采用项以对应日志为交叉证据。原日志、监听地址、密钥和 PID 未复制入库。
