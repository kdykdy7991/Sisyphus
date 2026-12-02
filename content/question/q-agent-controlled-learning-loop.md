{"id":"q-agent-controlled-learning-loop","title":"持续型 Agent、定时循环和自改进有哪些区别？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"区别周期触发、有状态任务和可验证的策略更新。","tags":[],"related":["spec-driven-agent-work","agent-runtime-loop"],"stage":"技术对比","status":"initial","source":"本地技术与面试问答原稿 Q159、Q160、Q162–Q165；K243–K249","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

持续型系统可以由事件触发，只在需要推断时调用模型。循环执行同一策略是自动化，观察失败并提出、验证、上线策略修改才构成有边界的自改进；一次固定数据集的模型训练也不能证明递归改进。把收集、提出、评估和批准分开，固定基线，用独立留出集和风险门禁，保留版本和回滚记录。只有确实验证的闭环写入项目经历。

延伸阅读：[配套资料](#/doc/spec-driven-agent-work)、[配套资料](#/doc/agent-runtime-loop)。
