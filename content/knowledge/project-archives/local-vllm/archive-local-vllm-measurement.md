{"id":"archive-local-vllm-measurement","title":"推理优化的证据：前缀缓存、MTP 和任务总成本","type":"knowledge","category":"项目档案","archiveProject":"local-vllm","date":"2026-12-02","summary":"用真实日志和隔离重放区分开启配置、命中证据与可归因收益。","tags":["Prefix Cache","MTP","性能验收"],"related":["archive-local-vllm","archive-satellite-context","cache","llm-inference-budget"],"source":"本地 qwen3.8 与 Vllm 目录启动脚本、运行日志；关联 Router 隔离实验","factStatus":"实现与验收边界见正文"}

## 配置能说明开启了什么

Qwen3.8 启动参数同时开启分块 Prefill、前缀缓存和 MTP 2，并记录 Prompt Token 明细。日志出现 MTP 的草稿与接受 Token，证明该服务曾运行投机路径；短统计窗的接受率或吞吐不能当成线上长期指标或 MTP 相对收益。旧配置和新配置同时变更模型版本、引擎和多个参数，无法作为 MTP 或量化的单变量对照。

## 固定请求重放和自主任务分别测什么

Router 的 2026-11-24 隔离真模型评测使用上述 0.27.1 生成配置。同一独立 Task 使用一致 salt，跨 Task 区分。固定轨迹的 warm 组顺序复用 salt，cold 组每次使用新 salt，保持相同请求历史和协议。输出上限压到 1 以观察输入路径；重放耗时不是完整 Agent 运行时间。环境是共享推理服务，未清全局缓存也未独占 GPU。

R4 首次配对的一段轨迹中，两组每条序列输入均为 90,871 Token，报告记载 warm 每次缓存阅读 40,000（44.0%），cold 为 0。自主运行的第一次真实折叠把缓存读取由 8,000 变到 0，随后一请求回到 6,400，说明修改历史可能先使前缀失效，再积累新命中。不要把 44% 写成长期生产平均，也不要把首增量重放当作实际任务的端到端收益。

同一个 R4 对照里，总 Token 从 1,089,727 降为 369,290，未命中输入却由 139,687 升到 199,727，耗时由 68.0 变为 66.4 秒。折叠是否有优势要分别比较输入、缓存读取、输出、恢复调用、耗时与质量。配对样本、对照条件和其他无收益场景见[ReFold 与 Handoff 实验](#/doc/archive-satellite-context)。这些是同一个源实验，不作为两份独立收益证据重复计算。

## 未验证的结论

缺少当前同一模型、长度、并发、硬件的 MTP 开／关、FP8 KV 开／关、权重量化对完整任务质量的 A/B，缺少生产 P95、吞吐、长期成本和最大并发 SLA。新增对照时固定请求与采样，冷暖缓存分别采集，记录 TTFT、解码量、请求完成率、显存占用与业务结果；不要把共享 GPU 上单次日志速率外推为独占容量。

## 来源

`qwen3.8/start_Vllm.sh`、`qwen3.8/vllm.log`；项目 `skdy-agent-acceptance` 的 `specs/005-context-management/evidence/context-management-performance-review.md`，及同目录 `performance/runs.md`、`operations.csv`。采用保存的历史证据，本次未发起新负载。
