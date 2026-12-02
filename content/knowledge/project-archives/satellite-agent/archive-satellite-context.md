{"id":"archive-satellite-context","title":"ReFold 与 Handoff：协议演进、回读和真模型对照","type":"knowledge","category":"项目档案","archiveProject":"satellite-agent","date":"2026-12-02","summary":"保留隔离真模型实验的控制变量、反例、计量差异和迁移验证。","tags":["ReFold","Handoff","Token 计量"],"related":["archive-satellite-agent","archive-local-vllm-measurement","ctx-compaction","cache"],"source":"skdy-agent-acceptance；核对提交 9ad39c8 和 2026-11-24 至 11-26 的记录","factStatus":"实现与验收边界见正文"}

## 两层历史整理各管一段

ReFold 在单个 Operation 内处理过时的工具步骤，Handoff 在同一 Task 的多个 Operation 间传递已确认进展、证据引用和必要上下文。原始事件留存，模型看到的是受控投影。折叠依赖完整可回读步骤、稳定边界和合法的 STALE 信号，不能只按调用次数截消息。Restore 读取保留的历史而不是重新执行原工具。旧证据继续参与核验时可能不应折叠，也可能必须付出回读成本。

V1 与 V2 共享控制行解析、边界和回读实现。V2 调整给模型的输出协议，应用根据已冻结的协议生成该轮上下文，漏标记不等于工具调用失败。提交 `ae8f6b6` 和迁移 0041 改变了新请求的默认；历史 Operation 快照与 hash 保持原样。开发服务记录核对了 20 条旧 V1 快照，另有一次真实新请求确认使用 V2。该验证不等于生产部署结论。

## 真模型实验怎么隔离

2026-11-24 的专项评测使用独立测试 Router、Pi、临时 PostgreSQL 与出站观测代理，连接一套 vLLM 0.27.1 的 Qwen3.8-27B-NVFP4。工具是合成只读 lookup，按独立 Task 重复；同一场景轮换实验组顺序，跟踪缓存 salt，正式对照固定采样项和输出预算。共享 GPU 未独占，因此应区分逐请求用量、配对耗时和生产容量。通用缓存机制见[KV Cache 与 Prefix Cache](#/doc/cache)。

| 场景 | 已观察表现 | 解释边界 |
| --- | --- | --- |
| R1：10 个小页，3 对 | V1、V2 都没有实折，V2 总 Token 增 9.9%–12.3% | 小返回量时协议占比可能更高 |
| R4：30 个大页，3 对 | V2 实折 30、27、29 个 Step，含回读后总 Token 减 65.6%–67.7% | 未命中输入反而增加，耗时差 −1.6 到 +1.9 秒 |
| H1n：只需前序结论 | 报告列举一对首包和累计均下降，累计 141,254 → 63,410 | 前序信息不需要完整复查才容易摊销 |
| H2r：末轮复核原文 | 首个完整配对实际跨轮恢复，累计 520,958 → 174,871 | 需同时确认终稿、工具次数与回读交付 |

![R4 首对同时比较总 Token、未命中输入与任务用时：总量下降，未命中增加，耗时接近](/media/archive-refold-token-comparison.svg)

R4 首对总 Token 1,089,727 → 369,290，完工 68.0 → 66.4 秒。折叠时前缀改变，某请求缓存读取从 8,000 到 0，后续又建立新命中。不能用总 Token 降幅替代账单折扣、吞吐提升或质量结论。报告保留质量不等价和零折叠情形，协议发布验收与全量性能复跑也应分开。

## 来源

- `runtimes/pi/packages/server/src/orchestration/context-folding/`、`context-handoff.ts`、`runtimes/pi/packages/server/src/runtime/pi-runtime-adapter.ts`。
- `specs/005-context-management/evidence/context-management-performance-review.md` 及同目录 `performance/operations.csv`、`refold-protocol-version-review.md`。性能和版本验收归档于 `19895d5`；未在整理时再执行真模型负载。
