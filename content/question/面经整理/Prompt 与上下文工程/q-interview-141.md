{"id":"q-interview-141","title":"Temperature、Top-P、Top-K 和重复惩罚如何影响模型输出？如何调参？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-01","summary":"第八批面经整理：Temperature、Top-P、Top-K 和重复惩罚如何影响模型输出？如何调参？","tags":["上下文管理","提示词"],"related":["prompt-sampling-reliability"],"stage":"实现机制","status":"initial","source":"本地原稿 Q003；K005；用户提供的第八批面经审核稿；用户提供的 llm-sampling-parameters.zip","factStatus":"通用原理；项目实践为验证方案","updatedAt":"2026-12-04T07:20:02.808Z"}

## 参考回答

模型每步输出 logits，经过温度缩放和 softmax 得到候选 token 的概率，再按采样策略选择下一个 token。Temperature 调整分布尖锐程度，Top-K 限制候选数量，Top-P 保留累计概率达到阈值的一组候选。频率惩罚、存在惩罚和重复惩罚则改变历史 token 再次出现的倾向。

我不会用一套参数覆盖所有任务。字段抽取、工具调用和候选决策重视稳定性，通常从模型推荐配置或较低随机性的设置开始，并结合结构化输出和业务校验。开放式调查、创意生成或多路径搜索可能需要更大的多样性，但仍受任务预算和验收控制。思考模型的推荐温度不一定低，不能套用通用经验。

工程上按模型版本和任务类型配置参数，适配层检查支持范围，Run 冻结实际生效配置。用固定任务集比较准确率、工具调用成功率、重复调用率、Token、延迟和多次运行波动。温度为零也不保证跨环境绝对确定，更不能保证正确性。

## 深入理解：从 logits 到采样
假设三个候选 token 的 logits 为 [2, 1, 0]。对温度 T>0：

$$p_i = \frac{e^{z_i/T}}{\sum_j e^{z_j/T}}$$

| 温度 | A | B | C |
|---|---:|---:|---:|
| 0.5 | 86.7% | 11.7% | 1.6% |
| 1.0 | 66.5% | 24.5% | 9.0% |
| 2.0 | 50.6% | 30.7% | 18.6% |

![温度改变候选 token 概率](/media/batch08-sampling-temperature.svg)

温度趋近 0 时分布趋向最大 logit；工程接口通常以 `temperature=0` 表示 greedy 路径，不是直接在公式中除以零。

若当前排序概率为 [0.45,0.30,0.15,0.07,0.03]，Top-K=2 保留前两项；Top-P=0.8 时前两项累积 0.75 不够，需要第三项，保留三项并归一化为 [0.5,0.333,0.167]。Top-K 与 Top-P 一起启用时具体过滤顺序及细节由实现决定。不是选概率大于 p 的 token。

| 参数 | 常见意义 | 风险 |
|---|---|---|
| presence_penalty | 曾出现过则扣分（加性 logit 惩罚） | 不利于重复必要专名 |
| frequency_penalty | 按出现次数扣分 | 可能压制必要的重复字段 |
| repetition_penalty | 常见实现按正负 logit 进行乘除式调整 | 不同后端与作用范围有差异 |
| seed | 约束采样随机源 | 不等于跨硬件、版本完全复现 |
| max_tokens | 最大输出预算 | 太小可能截断 JSON、工具参数或推理 |

例如常见的频率/存在惩罚表示为 $z_i'=z_i-\alpha c_i-\beta\mathbf1[c_i>0]$。具体历史统计范围及处理顺序以模型后端实现为准。不能把 repetition_penalty=1.1 理解为“温度降低 10%”。

### 3.1 如何在 Harness 中配置？
以下是任务级配置的设计示意，具体字段要映射到实际服务接口：

```json
{
  "profile_id": "report-extract-v2",
  "model_revision": "registered-model-revision",
  "sampling": {"temperature": 0.2, "top_p": 1.0, "max_tokens": 2048},
  "output_contract": "report-schema-v3",
  "policy": {"max_tool_rounds": 12}
}
```

配置示例不是 Qwen 的官方推荐值。适配器应区分“不支持”与“默认值”，不能静默把任意模型的 top_k/penalty/思考强度当作等价参数。运行前校验预算；保存有效模型版本、模板、实际参数和 seed。若后端返回截断，需要重新计划或有界修复，不能提交残缺结构。

### 3.2 调参实验
按模型推荐值建立基线，单因素测试温度或 Top-P（例如三档），先固定 Prompt、检索证据、输出预算、工具条件，再每题多次运行（例如 3～5 次用于初筛，重要评测扩大样本）。比较字段准确率、任务成功率、格式失败率、工具调用重复率、输出 token、P95 延迟；不要只挑最好的一次。重复惩罚对自然语言可能有帮助，对代码、JSON 或含大量重复术语的报告可能适得其反。

## 项目实践
在 vLLM 本地服务和 Agent 平台中，应区分服务启动的显存/并发参数与单请求生成参数。现有 Run 配置冻结可用于记录已生效的模型策略；上述具体任务 profile 和调参矩阵是建议设计，不代表已经实测最优配置。回答时以部署实际配置为准，不编造 Qwen 与 Phi-4 的时区遵从率。

## 可能追问
**Q：温度低就没有幻觉吗？** 不会。模型的最高概率预测可能就是错误的；事实必须靠证据和校验保证。

**Q：为什么不同时大幅调整温度和 Top-P？** 两者均影响随机性，联动会使实验归因困难；完成单因素实验后再验证组合。

**Q：为什么重复工具调用不能靠 repetition_penalty 解决？** 语义上重复的调用可能由不同 token 序列构成，重复惩罚也会影响正常输出；应由 Runtime 识别工具签名、执行结果和进展。

## 参考来源
- [vLLM SamplingParams](https://docs.vllm.ai/en/stable/api/vllm/sampling_params/)
- [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create/)

## 推理参数图解与边界

### 推理参数速查

| 参数 | 核心作用 | 如何理解 |
|---|---|---|
| Temperature | 调整概率分布 | 越低越倾向于高概率 Token |
| Top-p | 限制累计概率范围 | 从累计概率达到阈值的最小候选集合中采样 |
| Top-k | 限制候选数量 | 只考虑概率最高的 K 个 Token |
| Min-p | 过滤低概率候选 | 根据最高概率 Token 的概率设置相对阈值 |
| Presence Penalty | 存在惩罚 | 对已经出现过的 Token 施加固定惩罚 |
| Frequency Penalty | 频率惩罚 | Token 出现次数越多，惩罚越大 |
| Repetition Penalty | 重复惩罚 | 通过调整 Logits 抑制或鼓励重复生成 |
| Max Tokens | 最大生成长度 | 限制一次请求生成的 Token 数量 |
| Seed | 随机种子 | 有助于提高实验可复现性，但不保证完全一致 |

注意，Presence Penalty、Frequency Penalty 和 Repetition Penalty 并不是同一个参数的不同名称，其具体计算方式和适用范围也存在区别。

### 采样分布示意

![Temperature 与 Top-p 采样演示](/media/q-import-42fa270e9f34af10215bafa3.svg)

### 常见参数组合

| 参数组合 | 通常产生的效果 |
|---|---|
| 低 Temperature + 小 Top-p | 输出更加集中、保守 |
| 低 Temperature + 大 Top-p | 整体稳定，但保留更多候选可能性 |
| 高 Temperature + 小 Top-p | 在受限候选范围内增加随机性 |
| 高 Temperature + 大 Top-p | 输出更加多样，随机性较强 |

不需要背诵每个业务场景对应的固定参数，因为不同模型的最佳采样配置可能存在很大差异。

### Q3：三种重复惩罚参数有什么区别？

假设某个 Token 已经出现了三次：

![三种重复惩罚参数的区别](/media/q-import-b659355118337f59dd28604d.svg)

*假设惩罚系数为正，示意不同惩罚机制。*

Presence Penalty 关注是否出现过，Frequency Penalty 关注出现次数，Repetition Penalty 则采用不同的 Logits 调整方式。

在 Coding Agent 和告警研判场景中，不宜盲目提高重复惩罚，因为代码、设备编号、工具参数和专业术语本身就可能需要反复出现。

项目配置见[告警研判 Agent 如何选择推理采样参数](#/doc/q-alert-agent-sampling-config)。
