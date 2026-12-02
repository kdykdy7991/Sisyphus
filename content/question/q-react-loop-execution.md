{"id":"q-react-loop-execution","title":"一次 ReAct 任务怎样从消息走到工具调用和最终回答？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"辨别模型选择动作、工具执行和运行时终态确认三个位置。","tags":[],"related":["agent-runtime-loop","tool-call-lifecycle"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q006、Q007；K009–K011","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

应用根据任务和权限构造上下文，请模型给出回答或结构化工具调用。运行时校验参数和授权，执行工具，把结果配回原调用 ID，模型再基于新观测继续或结束。模型给出最终文本后仍要核对业务终态。每轮都受时限、调用次数和错误策略约束；可针对无工具、两步依赖和工具失败三个流程回归。

延伸阅读：[配套资料](#/doc/agent-runtime-loop)、[配套资料](#/doc/tool-call-lifecycle)。
