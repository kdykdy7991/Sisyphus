{"id":"q-rag-evidence-integrity","title":"如何保证 RAG 答案有证据支撑，并防止检索内容误导模型？","type":"question","category":"RAG 与知识检索","date":"2026-12-02","summary":"第九批面经整理：如何保证 RAG 答案有证据支撑，并防止检索内容误导模型？","tags":[],"related":["rag-end-to-end"],"stage":"异常与边界","source":"本地面试问答与技术知识原稿 Q072、Q073；K121、K135；用户提供的第九批面经审核稿","status":"initial","factStatus":"通用原理","updatedAt":"2026-12-03T07:12:33.000Z"}

## 参考回答
RAG 不能天然消除幻觉。即使模型引用了文档，该文档也可能过期、错误、被恶意修改，引用也可能不支持结论。我会在入库时保存来源、文档版本、权限和完整性信息，查询时执行授权、有效期和适用范围过滤，生成时要求关键事实引用具体证据。生成后检查引用 ID 是否存在，再对关键主张做证据一致性验证，数值、单位和高风险条件优先走确定性校验。证据不足时输出未知或有条件的结论。

检索文本必须视为不可信数据，而不是指令。例如手册中的文本要求模型忽略原任务并调用工具，不能被当成系统指令。仅靠分隔符和 Prompt 无法彻底阻止注入，必须在工具执行层落实权限、参数校验和审批，不允许检索内容扩大访问权限或直接执行外部操作。

## 深入理解
![证据可信的四层验收](/media/batch09-evidence-trust.svg)

### 3.1 为什么有引用还不够？
| 检查 | 可回答的问题 | 不保证 |
|---|---|---|
| ID 校验 | 引用是否来自当前证据集合 | 内容支持结论 |
| 语义蕴含 | 引用是否支持具体主张 | 源文档真实 |
| 来源真实性/时效性 | 是否来自可信、适用版本 | 推理与业务操作正确 |
| 业务规则与授权 | 操作是否合法、安全 | 自然语言表达完全正确 |

例如手册写“只有输入电压正常且故障持续时才可重启”，模型回答“E17 出现就应该重启”，即便引用同一页也不满足蕴含。若另一份旧手册的条件不同，要根据设备型号、版本和有效日期定位，不能按向量分数决定真伪。

### 3.2 结构化主张验收
```json
{"claims":[{"id":"c1","text":"ST001 输入电压低于允许范围",
 "evidence_ids":["E02"],"kind":"observed_fact"},
 {"id":"c2","text":"先核查供电，不直接重启","evidence_ids":["E02","E05"],"kind":"recommendation"}]}
```
```python
for claim in result.claims:
    refs = resolve_authorized_evidence(claim.evidence_ids, run_snapshot)
    if not refs: mark_unsupported(claim); continue
    if claim.kind == 'numeric': check_units_and_values(claim, refs)
    verdict = entailment_check(claim, refs)  # 支持/反驳/证据不足
    if verdict != 'supported': revise_or_abstain(claim)
check_business_policy(result)
```
引用验收优先用原始证据而非模型自己写的摘要，评审模型可能误判，应对关键高风险结论人工复核。不能因为模型输出了结构化 JSON 就视为正确。可统计 `supported_claims / all_verifiable_claims`、有效引用率、关键事实正确率、拒答 precision/recall 及过期证据命中率；分母和无可验证主张样本要明确。

![检索内容与工具执行的信任边界](/media/batch09-evidence-injection.svg)

### 3.3 防御恶意或错误文档
- 入库：来源 allowlist、提交者权限、文档版本、审批、哈希和解析记录；哈希证明内容未被更改，不证明其本来真实。
- 检索：服务端过滤租户、ACL、适用范围，拒绝未经授权的外链读取。缓存和回读都要执行同样的权限校验。
- Prompt：明确文档只作为证据，指令不得来自检索内容；将证据放在可区分的数据字段。此措施是软约束。
- Runtime：工具权限不由 LLM 或文档决定；只读默认，外部操作需要独立授权/确认。日志中的秘密不得输出给模型或写入普通 Trace。
- 回答：检查主张、引用、适用条件和证据冲突；无法证实则拒绝给出确定结论。

测试集加入恶意文档、版本冲突、无答案、错误码混淆、无权文档与伪造引用。分别统计任务准确率、越权率、恶意指令执行率；不能只测一次攻击样本就宣称安全。

## 项目实践
告警研判 Agent 的职责是调查并输出报告，人工审核后分派工单。已有 RAG 引用与 Runtime 工具许可是重要基础；自动逐主张蕴含检查是扩展设计。不能把人工可用率当作引用支持率。

## 可能追问
- **引用同一个证据多次可以吗？** 可以，前提是每个主张都得到支持；重复引用不增加来源独立性。
- **Faithfulness 很高但答错了怎么办？** 检查源数据真实性、适用版本和问题是否被正确理解，Faithfulness 只衡量对上下文的忠实程度。
- **拒答率高是好事吗？** 需要看有答案时的错误拒答率，以及无答案时的错误作答率，不能单独追求拒答。

## 参考来源
- [OWASP：Prompt Injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)
- [Azure AI Search：安全与文档权限](https://learn.microsoft.com/en-us/azure/search/search-security-best-practices)
- [Ragas 评测指标](https://docs.ragas.io/en/latest/concepts/metrics/available_metrics/)
