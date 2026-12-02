{"id":"q-agent-event-replay-run-config","title":"事件溯源为何要冻结 Run 配置，重放能复现什么？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"区分状态事件重建、重新推理与再次执行真实写入。","tags":[],"related":["agent-framework-evaluation","agent-runtime-loop"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q204、Q206、Q207；K257、K261、K285、K288、K297","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

普通日志主要用于观察，事件溯源需要以有序事件和稳定规则来恢复权威状态。可保存有效模型、工具、权限、提示与版本，使后来能解释同一 Run。事件重放可以重建已记录状态，重新请求模型或外部工具不保证结果相同，也不应执行原副作用。可替换的模型接入、工具和呈现适合插件，权限校验和提交一致性需要由核心约束。

延伸阅读：[配套资料](#/doc/agent-framework-evaluation)、[配套资料](#/doc/agent-runtime-loop)。
