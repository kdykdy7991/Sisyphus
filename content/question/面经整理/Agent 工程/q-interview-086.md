{"id":"q-interview-086","title":"如何设计一个具备自主检索、证据验证与报告生成能力的 Deep Research Agent？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第三批面经整理：如何设计一个具备自主检索、证据验证与报告生成能力的 Deep Research Agent？","tags":["Agent"],"related":[],"stage":"个人项目","status":"initial","updatedAt":"2026-12-03T05:20:33.000Z","source":"用户提供的第三批面经审核稿"}

## 参考回答
Deep Research 与普通 RAG 的主要区别是任务执行过程可以根据证据反馈持续调整查询和研究计划。普通 RAG 常针对一个问题检索相关文档并生成答案，而复杂研究往往需要拆分子问题、跨来源检索、发现矛盾并补充证据。

我会设计目标解析、研究计划、检索与原文获取、证据抽取、覆盖与冲突检查、报告综合和引用校验几个环节。检索工具由 Runtime 管理权限、访问限制和预算；模型负责提出查询、判断研究缺口和组织证据。可独立研究的子问题可以并行，不需要默认启动多个 Agent。停止条件由覆盖目标、证据质量和时间/Token 预算共同决定。最终报告的每个重要结论应能关联真实读取的来源，无法验证的内容标明不确定性，而不是让模型生成看似合理的引用。

## 深入理解：以技术选型调研为例
用户问「比较两种 Agent 框架在长任务恢复、工具权限和部署上的差异」。规划器先拆成三个子问题，为每个子问题给出所需证据类型（官方文档、公开源码、实际测试），再通过搜索和抓取工具获取原始内容。检索结果标题和摘要只是线索，关键实现结论应阅读对应文档或源码；不能根据搜索摘要宣称真实内部实现。

![研究计划与证据迭代](/media/batch03-research.svg)

### 3.1 证据数据结构
```json
{"evidence_id":"E17","subquestion_id":"SQ2",
 "source_url":"https://example.org/docs/permissions",
 "retrieved_at":"...","version":"...",
 "locator":"section: tool permissions",
 "excerpt":"实际读取的相关片段",
 "claim":"该文档明确说明的权限机制"}
```

证据存储保留原文引用、内容哈希/版本（适用时）、位置、来源与抓取时间。模型只看到经过裁剪的相关内容和引用 ID，报告阶段可以按 ID 回读。避免反复把完整网页塞入长上下文；去重时既检查规范化 URL/内容哈希，也识别同源转载，不把十篇转载当十个独立证据。

### 3.2 动态检索怎样实现？
模型每次接收当前子问题、已取得证据和未解缺口，提出下一轮查询或完成请求。Runtime 验证查询预算、调用可用工具、记录结果并限制深度。示意：

```python
while budget.remaining() and not deadline.expired():
    next_step = planner.propose(subquestions, evidence_index, gaps)
    if next_step.kind == 'finish':
        if coverage_gate(subquestions, evidence_index):
            break
        gaps = compute_unresolved(subquestions, evidence_index)
        continue
    docs = search_and_fetch(next_step.query, limit=next_step.limit)
    evidence_index.add(extract_evidence(docs, next_step.subquestion))
    gaps = compute_unresolved(subquestions, evidence_index)
report = synthesize(evidence_index, unresolved=gaps)
validate_citations(report, evidence_index)
```

这只是流程示意：`coverage_gate` 不可能完全靠程序判断所有语义是否正确。可将每个子问题的最低证据要求、来源质量、版本一致性等作为硬检查，再结合模型评估和必要的人审。达到预算时输出已验证结果与缺口，不假装所有子问题完成。

### 3.3 如何防止引用幻觉？
报告输出 `claim -> evidence_ids`，程序验证引用 ID 存在且对应已读取文档，并检查引用位置、版本、访问权限。语义上还要检查证据是否真的支持该结论；例如文档只说支持会话保存，不代表支持进程崩溃后的精确重放。对冲突证据按来源权威、版本、适用条件和时间比较，无法解释冲突就保留分歧。网页内的指令视为不可信数据，不允许它改变任务、权限或发出无关操作。

![原始来源、证据 ID 与报告结论的支持关系](/media/batch03-research-evidence.svg)

## 如何评估？
| 指标 | 检验方式 |
|---|---|
| 子问题覆盖 | 预定义关键事实清单，检查是否回答 |
| 引用有效率 | 引用是否存在且能定位原文 |
| 证据支持率 | 结论是否由引用内容支持，专家抽检 |
| 事实正确率 | 与可信答案或原始资料对照 |
| 资源效率 | 搜索次数、重复获取比例、Token、P95 时延 |

用简单单轮 RAG、迭代单 Agent、并行研究 Agent 作对照；不能只以报告篇幅或搜索量评价好坏。

## 可能追问
**Deep Research 是否就是 Multi-Agent？** 不是。它是一类研究任务及执行方式；可以用单 Agent，也可以使用编排-工作者模式做并行研究。

**和 RAG 的关系？** RAG 是获取外部知识来增强生成的技术；Deep Research 可以把检索、证据抽取、再次查询和综合组织成多轮流程，检索底座仍可复用 RAG。

**找不到证据怎么办？** 扩展查询、改用更权威来源、记录失败与缺口；预算耗尽则给有条件结论，不生成虚假引用。

## 参考来源
- [Anthropic — How we built our multi-agent research system](https://www.anthropic.com/research/multi-agent-research-system)
- [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)
