{"id":"q-prompt-task-contract","title":"怎么写可验收的 Prompt，提高任务稳定性？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-02","summary":"把目标、输入、输出、边界和负例写成可测试的任务协议。","tags":[],"related":["prompt-sampling-reliability"],"stage":"工程实践","status":"initial","source":"本地技术与面试问答原稿 Q001；K001、K002","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先明确唯一目标、输入字段、上下文来源、输出契约以及缺证时如何处理。用短示例展示规则边界，包含需要拒答或澄清的反例。权限和硬约束由调用代码保证；正文证据与指令分开标识。用常规输入、歧义输入、异常数据做固定回归，对比格式通过率与业务正确率。

延伸阅读：[配套资料](#/doc/prompt-sampling-reliability)。
