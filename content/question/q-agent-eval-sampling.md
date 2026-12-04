{"id":"q-agent-eval-sampling","title":"如何构建代表真实业务分布的 Agent 评测集？如何分层抽样、设置样本量并衡量统计不确定性？","type":"question","category":"评测与可观测性","date":"2026-12-02","summary":"从独立任务、专项切片和统计误差出发。","tags":["Agent 评测"],"related":["agent-eval-dataset-judge"],"stage":"实验评测","source":"本地面试问答与技术知识原稿 Q215；K302","status":"needs-research","factStatus":"通用原理","updatedAt":"2026-12-03T08:32:55.000Z","followups":["q-interview-079-6","q-interview-022-1","q-interview-022-4","q-interview-350","q-interview-060"]}

## 参考回答

先定义独立单位，例如一次告警事件，避免同一事件的多个变体进入训练和终测两个集合。把当时可见的证据、目标、硬约束和人工结论封装成可回放样本，按线上流量分层抽样，再单建高风险专项。总体分和专项分分别报告。

种子集可以先帮助找错；正式样本量由决策所需精度、基线波动、希望检测的最小差异和关键切片决定。同一任务重复多次应按任务聚合，分层过细时应明确哪些切片证据不足。

详见[配套文章](#/doc/agent-eval-dataset-judge)。
