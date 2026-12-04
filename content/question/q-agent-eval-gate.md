{"id":"q-agent-eval-gate","title":"如何为 Agent 的模型、Prompt、工具和运行时新版本设计可执行的发布门禁、回归评测与回滚条件？","type":"question","category":"评测与可观测性","date":"2026-12-02","summary":"把质量、安全、延迟和成本分别验收。","tags":["Agent 评测"],"related":["agent-eval-lifecycle"],"stage":"工程实践","source":"本地面试问答与技术知识原稿 Q046、Q221；K305","status":"needs-research","factStatus":"通用原理","updatedAt":"2026-12-03T08:32:55.000Z"}

## 参考回答

先定义硬失败：越权写入、关键证据虚构或终态不符。再在固定样本、工具权限和预算下和旧版配对比较，质量、P95 延迟、成本分别设门槛，分切片看退化。任何硬失败按风险政策处理，平均分不能抵消。

通过离线门禁后做有限灰度，提前定监控窗口、停止和回滚条件。线上坏例入库前先脱敏、定位失败层并复现，把修复验证加入回归集。

详见[配套文章](#/doc/agent-eval-lifecycle)。
