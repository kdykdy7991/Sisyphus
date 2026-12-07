{"id":"q-agent-run-cost","title":"如何计算 Agent 单任务成本，并实施运行时预算控制？","type":"question","category":"模型推理与部署","date":"2026-12-02","summary":"第十一批面经整理：如何计算 Agent 单任务成本，并实施运行时预算控制？","tags":[],"related":["agent-resource-governance-guide"],"stage":"工程实践","source":"本地面试问答与技术知识原稿 Q196；K202、K227–K232、K282；用户提供的第十一批面经审核稿","status":"initial","factStatus":"通用原理","updatedAt":"2026-12-03T07:45:01.000Z"}

## 参考回答
我会按 Task 归集、按 Operation 和模型调用细分成本，把未缓存输入、缓存输入、输出及供应商定义的其他计费项分开统计，并计入压缩、工具调用、重试和子 Agent 的成本。评价指标是满足质量要求的成功任务成本，而不是某一轮的 token 单价。

运行时在每次执行前检查剩余预算，给本次请求预留最大输出和可能的工具开销，收到实际 Usage 后结算并释放剩余预留；达到预算上限则停止继续探索，返回已有证据、部分结果或者交由用户处理。并发子任务必须共享同一预算账本，避免分别看似没有超限、合计却超限。

## 深入理解
### 3.1 成本拆账与手算
设模型第 i 次调用的未缓存输入 U_i、缓存读取 R_i、计费输出 O_i，价格单位为元/百万 token：

$$C_{task}=\sum_i(U_i p_u+R_i p_r+O_i p_o)/10^6+\sum_j C_{tool,j}+C_{infra}$$

供应商可能另外收取缓存写入、推理 token 或图像费用，须按其计费口径避免重复统计。本地运行没有供应商 token 账单，但有实际 GPU 时间、电力和摊销；不能同时把内部虚拟 token 价格和同一笔硬件摊销计为现金支出。

假设三次推理累计未缓存输入 30k、缓存读取 60k、输出 6k，示意单价分别为 2、0.2、8 元/百万 token，工具费用 0.03 元，则总计 0.06+0.012+0.048+0.03=0.15 元。若另一次失败尝试花费 0.05 元，任务最终成功成本为 0.20 元。整批任务成本/成功任务数还需包括最终失败任务的消耗。

![任务费用拆账](/media/batch11-cost-ledger.svg)

### 3.2 预算控制如何落地
```python
# 示意：所有子执行使用同一 task_budget，金额采用整数微元
reserve_id = ledger.reserve_atomic(task_id, operation_id,
    estimate_upper_bound(request, max_output_tokens, pricing_revision))
try:
    result = model.generate(request)
    ledger.settle_once(reserve_id, result.request_id, result.usage)
except UnknownUsage:
    ledger.mark_pending(reserve_id)  # 超时不代表未扣费
```
reserve 必须原子检查 `spent + reserved + requested <= hard_limit`。账本存 task_id、operation_id、attempt_id、provider_request_id、价格版本、实际 Usage、状态；settle 用唯一键防重复。预留仅覆盖可估算部分，供应商额外计费未知时要留安全余量，不能承诺绝对零超支。并发任务、压缩模型和重试同样走账本；不能允许模型修改预算。预算不足先取消尚未提交的动作，保留可交付结果，必要时请求提高预算。

### 3.3 成本与质量不能单独优化
将同一批任务按质量、延迟和成本作三维对照；只减少平均轮数可能造成过早终止。对 100 个任务（示例），方案 A 消耗 20 元、成功 80 个，成本 0.25 元/成功；B 消耗 16 元、成功 60 个，成本 0.267 元/成功。B 虽总成本更低，却未必更优。小模型分流必须把误路由、升级强模型和重复执行计入成本。若微调固定投入 F=6000 元，单任务可变成本从 0.30 降到 0.10 元，在质量一致且忽略其他成本时，盈亏平衡量 30000 次；实际还要计入数据标注、运维和版本重训。

## 项目实践
Router 已按 API Key 聚合 Task/Operation/Usage，并有模型、工具和轮次限制。上面原子预留账本属于进一步可实现的预算设计；不要将其说成已经上线。全内网 vLLM 的主要真实成本是算力资源占用；单任务累计 token 与 GPU 时间是资源归集的依据。

## 可能追问
- 如何避免压缩反而更贵？比较含摘要、回读和额外轮次的总任务成本，见 [q-ctx-eval](#/doc/q-ctx-eval)。
- 为什么超时后不能直接释放全部预留？请求可能已执行或计费，应对账、使用幂等结算和超时状态。
- 如何兼顾租户公平？任务预算与租户并发、请求速率、token 配额分别约束，禁止单个任务耗尽服务容量。

## 参考来源
- [vLLM Metrics](https://docs.vllm.ai/en/latest/design/metrics/)
- [vLLM Engine Arguments](https://docs.vllm.ai/en/latest/configuration/engine_args/)
