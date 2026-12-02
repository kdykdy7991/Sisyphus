{"id":"q-agent-sdd-deliverable","title":"用 Agent 做一个软件功能时，怎么用规格和验收控制长任务？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用明确变更范围、阶段状态和可执行验收控制返工。","tags":[],"related":["spec-driven-agent-work"],"stage":"工程实践","status":"initial","source":"本地技术与面试问答原稿 Q077、Q078、Q104、Q124；K137–K145、K202","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

把用户结果写成可验收场景，标明输入、边界与失败条件。先读现有实现和测试，明确修改范围后切成小步骤，每步保存决策、变更和可复现的验证输出。会话重开时从实际代码和未完成清单恢复。反复人工判断或昂贵副作用的步骤留人复核；是否持续自动化按节省时间、失败风险、计算和维护成本计。

延伸阅读：[配套资料](#/doc/spec-driven-agent-work)。
