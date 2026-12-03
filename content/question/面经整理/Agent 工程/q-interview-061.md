{"id":"q-interview-061","title":"如何保证 LLM 输出的格式稳定性、结果一致性和业务可靠性？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第三批面经整理：如何保证 LLM 输出的格式稳定性、结果一致性和业务可靠性？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T05:20:33.000Z","source":"用户提供的第三批面经审核稿"}

## 参考回答
我会区分三个层面：输出格式是否符合协议、语义结果是否正确、同一输入多次运行是否稳定。JSON 格式正确不代表字段合法，更不代表结论正确。

格式上优先使用模型服务支持的 JSON Schema 约束解码或结构化输出，再由应用侧执行 schema 和业务规则校验，对不支持结构约束的模型采用有限重试和错误返回。语义上要求输出明确的证据引用、允许的枚举和可核实的业务对象，使用工具结果进行交叉校验。决策方面如果只是低风险自然语言表达，不必要求文本完全相同；如果结果涉及交易拒绝、设备处置等操作，应将最终执行决策放在确定性策略或经过验证的判别模型中，证据不足时拒判或人工复核。

降低 temperature、固定模型版本和推理参数可以降低部分随机性，但不能保证跨硬件、服务版本或并发条件下完全复现。最终要用重复运行实验衡量格式合规率、决策一致率和真实准确率，不能只看某一次演示结果。

## 深入理解：三层验证如何落地？
以故障研判报告为例，要求输出 disposition、cause、evidence_ids 三个字段；disposition 只能取 confirmed、suspected、unknown。为了防止模型生成不存在的证据，Runtime 收集每次工具调用的可信结果，并给证据分配 ID。

```json
{
  "disposition": "suspected",
  "cause": "网络中断",
  "evidence_ids": ["ev-17", "ev-19"]
}
```

### 3.1 Schema 约束和后置校验不是一回事
如果只是 JSON mode，通常只能约束 JSON 语法；schema constrained decoding 会在生成过程中限制合法 token（具体实现依服务而异），使完成且正常的输出更符合指定结构。后置校验则在生成结束后由程序拒绝无效结果。两者可以同时使用。

```python
def accept_report(raw, run):
    report = parse_and_validate_schema(raw)
    if not set(report.evidence_ids) <= run.authorized_evidence_ids:
        raise InvalidEvidence()
    if report.disposition == 'confirmed' and not evidence_meets_policy(report):
        raise InsufficientEvidence()
    return report
```

这里的 `evidence_meets_policy` 不是让另一个 LLM 任意评判，而应尽量明确成证据来源、时间、对象一致性及业务规则；无法完全形式化的语义支持关系仍需专家审核或经验证的评估器。结构约束还需处理模型拒绝、截断、服务错误和不支持的 schema 子集，不能把没有完整输出的请求当成功。

![模型输出验收机制](/media/batch03-output-validation.svg)

### 3.2 为什么 temperature=0 仍可能变化？
LLM 自回归生成：根据已输入 token 计算 logits，选择下一 token 后继续计算。temperature 改变采样分布；贪心解码通常选择最高分 token，固定其他配置时可减少采样随机性。但不同批处理、计算内核和浮点运算路径可能使接近的 logits 顺序变化，模型版本或检索结果变化也会改变输入。固定 seed 只有在相应服务支持且满足其条件时有帮助，不是全系统确定性承诺。

要区分“相同用户文字”和“实际模型输入相同”：系统提示、历史、工具结果、模型版本及采样参数都需要纳入比较。先冻结测试输入与外部证据，再测试纯推理稳定性；另设端到端测试检查动态环境下的稳定性。

### 3.3 一致性和正确性如何测？
假设 100 道测试题，每道固定证据重复运行 5 次。格式合规率 = 合规输出数 / 500。完全一致题率 = 五次决策标签全相同的题数 / 100。也可计算同题所有运行对的标签一致率（每题 10 对）。准确率应对照真实标签；例如五次都选错，完全一致题率仍是 100%，准确率却为 0%。

对于拒判任务额外测 Coverage（接受决策的比例）和 Risk（被接受决策中的错误比例）；用固定的验证/校准集选择阈值，测试集只用于最终评估。若概率输出需要用于决策，可用 ECE、Brier Score、NLL 等评估校准。不要拿 LLM 自己生成的置信数字直接当校准概率。

![重复推理的标签一致性与真实正确率对照](/media/batch03-output-consistency.svg)

### 3.4 如何处理不稳定输出？
| 问题 | 推荐措施 |
|---|---|
| 格式不合法 | 结构约束、schema 校验、有限修复/重试 |
| 字段合法但证据不存在 | 按 Run 的可信证据校验，拒绝或补证 |
| 多次自然语言措辞不同 | 评估业务语义，不要求字符串相同 |
| 高影响标签反复变化 | 拒判、人工复核，或改用经过验证的判别模型 |
| 同一业务请求重复提交 | 服务端幂等，复用已提交决策；不是重新采样 |

多次采样投票可减少部分独立错误，但模型错误高度相关时收益不确定，而且增加时延和成本。不能以多数票替代业务正确性验证。

## 项目实践
Agent 平台输出结构化研判并保留证据来源，已有 Run 配置冻结、工具参数校验；上文报告 schema、证据集合校验与重复运行实验是推荐的实现/验收设计。Jev-like 的任务是候选策略判别，可以从概率校准、拒判和 Coverage–Risk 角度展开，不把计划中的业务校准实验当成已完成结果。

## 可能追问
**JSON Schema 是否可以保证报告真实？** 不可以，它主要约束形状与部分字段取值，事实正确性还需外部验证。

**为什么不缓存同一输入的 LLM 输出？** 缓存适合语义和时效允许复用的场景；业务状态变化时旧结果可能失效。缓存键至少考虑权限、模型/提示版本和证据版本，不能把缓存当作准确性保证。

**如何定位不一致的来源？** 固定模型、上下文与证据逐项消融；对比 logits/标签（若服务可提供）、工具调用轨迹和最终报告，区分检索变化、采样波动、模型错误和校验规则缺失。

## 参考来源
- [OpenAI — Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [OpenAI — Introducing Structured Outputs](https://openai.com/index/introducing-structured-outputs-in-the-api/)
