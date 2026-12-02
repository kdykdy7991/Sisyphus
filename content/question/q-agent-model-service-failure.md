{"id":"q-agent-model-service-failure","title":"模型接口超时或限流时，Agent 如何恢复任务？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"依故障类别和预算处理重试、切换与状态保全。","tags":[],"related":["agent-runtime-loop","agent-service-operations"],"stage":"异常与边界","status":"initial","source":"本地技术与面试问答原稿 Q032；K076–K080","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先看错误类别：可重试的短时故障按对方的重试提示退避，参数和鉴权错误修正或停止，持续故障触发熔断。模型切换前核对能力、上下文预算、隐私范围和工具消息兼容性。恢复依赖任务检查点；如果工具写入结果未知，先对账，不能因重新请求模型就执行一遍。超出预算时给出已确认进展、缺失证据和接手方式。

延伸阅读：[配套资料](#/doc/agent-runtime-loop)、[配套资料](#/doc/agent-service-operations)。
