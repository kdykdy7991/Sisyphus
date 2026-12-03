{"id":"q-interview-054","title":"如何设计实时交易欺诈检测系统？Agent 应该承担什么职责？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第三批面经整理：如何设计实时交易欺诈检测系统？Agent 应该承担什么职责？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T06:51:58.000Z","source":"用户提供的第三批面经审核稿"}

## 参考回答
我会先确定该系统是交易授权前的实时风控，还是交易后的可疑事件调查。如果需要在严格时延内给出批准、二次验证或拒绝决策，我不会把开放式 LLM Agent 放在关键链路上。历史交易、商户信息和行为统计本质上是结构化分类问题，更适合规则和经过训练、校准的判别式模型。

系统由交易接入、实时特征计算、风险评分、确定性决策策略和审计反馈组成。低风险交易按策略通过，高风险按策略拒绝或触发验证，边界样本进入人工复核。Agent 更适合在非关键链路查询历史行为、关联实体、整理证据、生成调查摘要，帮助分析人员处理复杂案件。Agent 的建议不直接改变支付状态。

评估时关注召回率、误拒率、精确率、PR-AUC、业务损失及 P99 决策延迟；使用按时间划分的数据，避免未来信息泄漏。阈值由业务代价和风险政策决定，并持续监控漂移。

## 深入理解：完整设计
假设一条交易包含 transaction_id、customer_id、merchant_id、amount、event_time 等字段。特征服务利用此前已可用的信息生成客户历史统计、商户风险、交易行为偏离等特征。输入数据必须按业务授权最小化使用，敏感信息不直接暴露给开放式模型。

![实时风控与异步调查](/media/batch03-fraud.svg)

| 模块 | 实现重点 |
|---|---|
| 接入服务 | 认证、schema、交易 ID 去重、严格时限 |
| 特征服务 | 离线历史聚合 + 在线增量更新；训练与服务使用相同特征定义 |
| 规则/评分 | 硬性业务约束；LightGBM 或逻辑回归作为结构化基线，必要时比较其他模型 |
| 决策引擎 | 根据校准分数、业务政策和不确定性，返回批准/验证/复核/拒绝等枚举 |
| 异步调查 | 授权只读工具查询证据，Agent 整理可追溯报告 |
| 反馈 | 真实确认结果、申诉和人工审核；延迟标签进入训练与监控 |

LightGBM 是基于梯度提升决策树的模型，适合许多表格型分类任务；是否最佳需在同一真实任务集上对比。在线特征可用缓存或 KV 存储低延迟读取，流处理按事件时间维护聚合；迟到或重复事件需要处理，不能在统计中重复计数。

### 3.1 风险分数怎样变成操作？
模型输出风险概率或分数，策略引擎结合模型版本、特征可用性、业务规则做最终选择。下面仅为抽象伪代码，不是实际支付机构阈值：

```python
def decide(event, features, policy):
    if not features.sufficient:
        return policy.degraded_action(event)
    score = calibrated_model.predict(features)
    return policy.choose_action(score, event)
```

决策日志记录 transaction_id、特征版本/时间、模型版本、策略版本、分数、动作及原因码；相同交易重发应按协议返回已提交决策，而非重复执行支付状态变更。特征服务超时不让开放式 Agent 自行猜测，降级动作需由风险负责人提前定义。

### 3.2 为什么 accuracy 不够？
举例：10,000 笔交易中有 100 笔欺诈。模型若全部判断为正常，准确率仍有 99%，但欺诈召回率为 0。

![类别不平衡下准确率与召回率的反例](/media/batch03-fraud-confusion.svg)

| 指标 | 含义 |
|---|---|
| Recall = TP/(TP+FN) | 实际欺诈中抓住多少 |
| Precision = TP/(TP+FP) | 标记欺诈的交易中有多少是真的 |
| FPR = FP/(FP+TN) | 正常交易中误报比例 |
| PR-AUC | 多个阈值下精确率-召回率权衡的总体表现 |
| 校准 | 预测概率与实际发生频率是否匹配 |

需要按时间划分训练、验证、校准、测试数据；标签有延迟时考虑标签成熟窗口。历史特征必须仅使用决策时已知的信息，例如不能用交易发生后的调查结论作为在线特征。业务损失包含漏判损失、误拒交易损失、复核成本，阈值用验证/校准数据确定，不能在测试集反复调参。

## 验收与可能追问
**什么时候使用 Agent？** 需要动态查询多个证据源、无法穷举调查路径、人工需要解释时有价值；严格实时且只需分类时优先判别模型。与 Jev-like 的候选决策思想相通，但不是本人的支付项目。

**为什么不用 LLM 自报置信度？** 自报概率通常不能直接视为校准风险概率。应在历史数据上验证概率质量和拒判/人工复核策略。

**如何上线？** 时间切分离线评估，影子流量验证延迟和一致性，再按业务审批逐步上线；监控风险分布、标签延迟、分组误差、失败降级和模型漂移。

## 参考来源
- [AWS — Payments Fraud Prevention](https://docs.aws.amazon.com/solutions/payments-fraud-prevention-on-aws/)
- [Google ML Crash Course — Accuracy, recall, precision](https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall)
- [Google ML Crash Course — Thresholds](https://developers.google.com/machine-learning/crash-course/classification/thresholding)

## 补充追问

同步交易决策优先实时特征、规则、低延迟判别模型和校准后的风险阈值。RAG 可辅助检索反欺诈规则、历史案例和调查指南，适用于异步复核或受控低延迟检索，但不应让生成式回答替代实时决策。若把检索特征用于同步路径，需验证时点一致性、数据泄漏、召回覆盖、超时降级及风险指标。历史事件不得用未来才知道的信息作训练特征。
