{"id":"q-tool-call-eval","title":"如何评估工具调用能力，并定位调用成功但任务失败的原因？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"第十批面经整理：如何评估工具调用能力，并定位调用成功但任务失败的原因？","tags":["Agent","工具调用"],"related":["tool-call-lifecycle","q-tool-write-timeout"],"stage":"实验评测","status":"initial","source":"原问答 Q017/Q218/Q219、技术知识库 K014/K016/K304；用户提供的第十批面经审核稿","factStatus":"通用原理","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
我会建立任务级评测和轨迹级评测两层。任务级评价最终报告、业务状态与目标是否一致；轨迹级分别记录该不该调用工具、工具是否选对、参数是否符合真实意图、工具是否成功执行、结果是否支持最终结论。

如果工具执行成功但结论错误，我先查看实际输入输出和证据引用，而不是直接归因于模型幻觉。可能是工具选对但参数对应了另一台设备，也可能是工具结果过期、被截断，或模型忽略了关键字段。通过固定工具结果的重放、提供正确工具调用或正确证据的对照实验，就能逐步区分工具选择、参数生成、证据供给和推理问题，再针对性修改描述、schema、检索或模型。

## 深入理解
![工具调用评测的分阶段漏斗](/media/batch10-eval-funnel.svg)
### 3.1 测试数据如何组织
每条任务记录 `case_id, input, tool_revision, initial_state, allowed_tools, expected_actions/constraints, expected_evidence, expected_outcome, rubric`。可接受路径可以有多条，不强行要求工具序列与参考完全一致。例如检查电源异常允许先查日志或先查设备状态，但必须获得电源证据，并且不可擅自重启。写操作使用模拟环境或受控测试库，通过实际数据库状态验收。

### 3.2 指标及计算
假设有 100 道需要调用工具的测试题（示例）：90 道选对工具、其中 84 道参数正确、80 道执行成功、70 道得出正确任务结论。可以分别报告工具选择 90/100、参数正确 84/90（条件指标）以及端到端 70/100；也要报告无工具题的误调用率、越权拦截率、工具调用次数、耗时和成本。多调用任务用按调用或按任务的明确口径，不能混用分母。HTTP 200 只表示传输层成功，返回业务错误、空数据或错误实体也应记录。

### 3.3 错误归因与对照实验
![工具输出与结论错误的反事实定位](/media/batch10-eval-oracle.svg)
例如用户要求判断 ST001 断连原因，Agent 查询工具成功，但实际请求 ST010，报告说 ST001 供电异常。轨迹显示为参数语义错误，而非工具异常。若查询 ST001 且结果中电源正常，报告仍写供电异常，则是证据利用或推理错误。

| 组别 | 固定/替换 | 目的 |
|---|---|---|
| baseline | 原工具与模型执行 | 总体表现 |
| oracle call | 注入正确工具选择及参数 | 隔离选择与参数问题 |
| oracle result | 注入验证过的充分证据 | 检查证据供给瓶颈 |
| replay | 固定真实结果、改 Prompt/模型 | 比较证据利用能力 |

这些实验应控制模型版本、采样、任务输入和工具数据快照；多轮任务需要模拟完整状态转移，不能只替换一个结果却保留不一致的后续历史。对重复运行报告均值、失败分桶或置信区间，不只挑一次成功结果。固定结果回放不同于真实环境重跑，不能证明外部工具可靠性。

```python
for case in test_cases:
    trace = run_agent(case, sandbox=fixture(case.initial_state))
    for call in trace.calls:
        check_schema_and_semantics(call, case)
        check_authorization_and_effects(call, case)
    score_evidence(trace.report, trace.tool_outputs, case.rubric)
    score_final_state(trace, case.expected_outcome)
```
模型裁判可以辅助评价，但需要人工校准，关键业务条件用确定性规则和专家复核。将失败样本转入回归集，保留版本与失败类型。

## 项目实践
告警研判项目输出原因、证据和建议，适合基于真实工单与领域专家 rubric 进行任务级评价，并通过 Trace 定位工具调用或证据问题；上下文压缩评测见 [q-ctx-eval](#/doc/q-ctx-eval)。具体示例计数不是项目实测。

## 可能追问
- **如何比较工具描述修改前后？** 冻结任务集及模型配置，明确仅修改描述或 schema；用隔离数据重跑并比较失败类型。
- **工具调用准确率高是否代表 Agent 好？** 不代表，工具结果可能不充分或后续推理错误。
- **怎样测试不能调用工具的场景？** 增加无需工具、无权限和歧义输入用例，校验是否主动拒绝或澄清。

## 参考来源
- [OpenAI Function calling](https://developers.openai.com/api/docs/guides/function-calling)
- [Berkeley Function Calling Leaderboard](https://gorilla.cs.berkeley.edu/leaderboard.html)
