{"id":"q-receiver-action-boundary","title":"领域决策模型给出处置建议后，为什么还需要独立执行规则？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：领域决策模型给出处置建议后，为什么还需要独立执行规则？","tags":["Agent","工具调用"],"related":["k-jev-decision-model","q-threshold","q-interview-143","tool-retry-safety"],"stage":"架构质疑","status":"initial","source":"技术知识库 K239/K292/K294，设计推演；用户提供的第十批面经审核稿","factStatus":"设计推演","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
在接收机运维项目中，模型的目标是根据多源运行状态在候选处置策略中选择更合适的下一步，而不是直接执行设备操作。准确率高只意味着测试分布上的决策质量较好，不代表每次输出都正确，更不代表具备操作权限。

我会先由规则过滤不满足业务条件的候选策略，模型对可行候选进行打分；通过独立校准集调整置信度并设置拒判条件。模型给出建议后，再由执行层检查实时设备状态、操作权限、维护窗口、冲突操作及人工确认。即使模型高置信度推荐重启，如果设备不满足执行条件，也必须拒绝或转人工，而不能让概率覆盖硬约束。

## 深入理解
![候选过滤、模型推荐与执行门禁](/media/batch10-action-gates.svg)

### 3.1 各层分别解决什么问题
候选层：规则从 3～6 个候选中移除明确不可行策略，记录过滤理由；若无有效候选则拒判而不是强行选。模型层：根据决策时点可获得的设备、网络、电源、GNSS、PPP-RTK、告警及历史操作证据对候选判别。校准层：用独立校准集拟合温度 T（`p_i=softmax(z_i/T)`，z 是适用的候选 logits），在验证协议中明确候选掩码与归一化方式；不要把 logits 的最大值称为概率。执行层：检查当前事实，处理设备状态变化、并发操作、权限与审批。

| 情况 | 示例 | 行为 |
|---|---|---|
| 缺关键证据 | 电源状态未知 | 查询或输出未确认 |
| 低置信或灰区 | 两个候选分数接近 | 拒判/人工 |
| 高置信但规则不允许 | 当前策略禁止重启 | 拒绝执行 |
| 允许并获得确认 | 目标唯一、条件满足 | 执行层可受控执行 |

### 3.2 Coverage–Risk 如何用于决策
在独立测试集上，Coverage = 接受数 / 总数；Selective Risk = 接受样本错误数 / 接受数。示例：100 道题，接受 70 道且 3 道错误，Coverage=70%，Risk=4.29%；拒判 30 道不是自动计为错误或正确，需要单独报告总体指标。阈值越严格通常覆盖率降低，风险可能降低，但有限样本和分布漂移不保证单调。温度校准降低 NLL 或 ECE 不等于准确率提升，也不提供安全证明。

![示意 Coverage–Risk 曲线（非项目测量）](/media/batch10-action-risk.svg)

### 3.3 执行契约与证据绑定
```python
advice = model.rank(verified_candidates, snapshot)
if missing_critical_evidence(snapshot) or not calibrated_accept(advice):
    return request_human_review(advice)
# 推荐输出与执行凭据分离
return {"recommendation": advice.choice, "evidence_refs": snapshot.refs,
        "decision_time": snapshot.time, "confidence": advice.p}
# 若将来对接执行器：必须重新读取设备状态、校验资源权限、审批和幂等键
```
推荐记录带 decision_time、候选版本、证据来源和未确认字段。操作前重新查状态，避免 TOCTOU（检查与使用之间的时间差）和已经恢复的设备被重复重启。执行规则必须独立于模型输出；即使模型伪造字段也不能获得授权。

## 项目实践
领域模型面向约 800 台地面站接收机，采用候选判别、规则过滤、证据不足标注未确认的设计；目标是辅助处置推荐，不直接执行高风险动作。1,000 Questions 的 700/100/100/100 划分用于训练、验证、校准、测试；不要把未验收的准确率或拒判目标当成已验证结果。本题的风险曲线与数值为说明性示例。

## 可能追问
- **为什么不是直接用规则？** 规则适合明确约束，模型负责多维复杂状态中的策略选择，两者互补。
- **校准后能直接执行吗？** 不能，置信度不代表权限，也不覆盖分布外数据及实时状态变化。
- **拒判是否意味着任务失败？** 应根据业务成本评价；拒判能够避免错误高风险动作，但需提供人工接管与证据。

## 参考来源
- [On Calibration of Modern Neural Networks](https://arxiv.org/abs/1706.04599)
- [Selective Classification for Deep Neural Networks](https://arxiv.org/abs/1705.08500)
