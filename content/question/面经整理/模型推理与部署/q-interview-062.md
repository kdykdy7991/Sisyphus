{"id":"q-interview-062","title":"如何在不影响现有业务的情况下升级和替换模型？","type":"question","category":"模型推理与部署","date":"2026-12-01","summary":"第十一批面经整理：如何在不影响现有业务的情况下升级和替换模型？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第十一批面经审核稿","followups":["q-interview-058"]}

## 参考回答
我会把模型版本作为独立发布单元，绑定 checkpoint、tokenizer、chat template、tool parser、采样默认值和能力配置。先用历史业务样本进行离线对照，再 shadow（影子运行）比较新旧模型的任务质量和延迟；灰度只对新 Run 分流，在途 Run 保留原快照，避免一次调查中途无意更换模型。出现质量、错误率或 SLA 回归时停止放量并回滚新请求。旧模型退役前要处理已固定到该版本的任务。若涉及风控等判别式模型，还要重新校准概率和决策阈值，不能直接沿用旧模型置信度。

## 深入理解
### 3.1 发布对象与路由
```json
{"revision":"model-r2","checkpoint":"sha256:...","tokenizer_rev":"tok2",
 "template_rev":"chat2","tool_parser":"parser2","policy_rev":"p5",
 "capabilities":{"tools":true,"structured_output":true},"status":"canary"}
```
Runtime 在 Run 创建时按 API Key、任务和路由规则选 Revision 并持久化。客户端面向逻辑模型名，服务端将它解析成明确版本。灰度规则可按稳定 hash(task_id) 分桶或按租户名单；在相同 Run 中不能每轮随机切换。切换模型要重新按目标 tokenizer/template 计算 token 预算，检查消息和 tool call/result 协议，不能复用旧模型 KV。

![模型版本发布及在途隔离](/media/batch11-model-rollout.svg)

### 3.2 分阶段验收
| 阶段 | 做法 | 阻止上线的情况 |
|---|---|---|
| 离线 | 固定业务集、模型版本和预算；检查 JSON、工具参数、任务准确率、证据 | 关键安全样本失败或质量下限不满足 |
| Shadow | 复制只读输入；工具写操作用 mock 或只读取已记录证据 | 真实副作用、数据出端不合规、性能超限 |
| Canary | 新 Run 小比例真实流量，比较分组、超时、错误、任务成本 | 质量、P95/P99、拒判异常或工具成功率下降 |
| 扩大/回滚 | 保持 Revision 可追踪；逐步升流量，异常回切 | 旧版本仍在途时不能贸然删除 |

例如假设老版本 1000 题正确 900、新版 910，并不直接推出新版更好：应查看配对差异、错误类型、风险分层、统计不确定性及成本。对于 100 道高风险样本，只要出现禁止执行的动作建议，就可触发硬性安全门槛。门槛要按业务代价事先约定。Jev-like 若改变 checkpoint、输入字段或候选分布，需要独立校准集重新拟合温度，并报告 Coverage–Risk、ECE/Brier、错误动作等，不在测试集上反复调阈值。

### 3.3 旧模型突然不可用怎么办
冻结 Run 不代表旧模型必然永远可用。优先在同版本副本恢复；否则根据显式迁移规则，将已提交历史、安全边界、证据及未完成任务重建为新模型输入，创建新 Revision/执行代次并记录迁移原因。对已经提交外部副作用的动作先查业务状态，不能让新模型从头重复执行；无兼容方案则暂停或失败并返回已有进度。

## 项目实践
平台已有 Run 冻结、API Key 模型配置、Operation 独立执行历史。灰度、shadow 自动分流和回滚控制器属于扩展方案。单 GPU 若无法同时加载两个 checkpoint，可在独立测试环境完成离线验证，再排空旧 Run、维护窗口切换并预留回退，不能承诺零停机。全内网策略不允许因为本地模型不可用就自动把输入发到外部服务。

## 可能追问
- 相同 API Schema 就是兼容吗？不是；工具语义、上下文容量、模板、采样行为均可能不同。
- 回滚能撤销已产生的外部写操作吗？不能，需业务补偿和审计。
- 如何验证新模型收益？同样任务分布和 SLO，对照任务成功率、成本、风险和延迟，分开报告冷暖负载。

## 参考来源
- [vLLM Engine Arguments](https://docs.vllm.ai/en/latest/configuration/engine_args/)
- [On Calibration of Modern Neural Networks](https://arxiv.org/abs/1706.04599)
