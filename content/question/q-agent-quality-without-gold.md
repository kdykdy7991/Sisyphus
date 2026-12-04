{"id":"q-agent-quality-without-gold","title":"线上任务缺少标准答案时，如何利用 Rubric、可验证事实、人工评审和业务反馈评估 Agent 质量？","type":"question","category":"评测与可观测性","date":"2026-12-02","summary":"用业务真值、开放量规、抽样和公共基准构建不同层次的证据。","tags":[],"related":["agent-eval-lifecycle","agent-eval-dataset-judge"],"stage":"实验评测","status":"needs-research","source":"本地技术与面试问答原稿 Q045、Q213、Q220、Q224；K023、K024、K300、K301、K304","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:32:55.000Z"}

## 参考回答

有独立真值的字段和终态用规则判分；开放答案按证据充分、结论可用和风险分档，抽样由专家复核并校准 Judge。多轮任务检查每轮何时可获得证据、交接是否保留约束、末轮业务状态是否正确。评测驱动开发先定义业务验收并持续回灌失败样本，确定性组件仍要做传统测试。公共基准可检查某项能力；介绍时说明任务类型、工具环境、分母和与本业务的差异。

例如 BrowseComp 测的是能否找到难检索但可核查的公开信息。它能考察检索与持续搜寻，对本业务的授权、写入幂等或任务恢复不能直接下结论。使用前应复核题集是否泄漏、样本可否验证以及工具环境的差异。参见[Anthropic 对 Agent 评测和 BrowseComp 的说明](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)。

延伸阅读：[配套资料](#/doc/agent-eval-lifecycle)、[配套资料](#/doc/agent-eval-dataset-judge)。
