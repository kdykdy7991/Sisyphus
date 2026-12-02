{"id":"q-agent-clarification-flow","title":"Agent 遇到歧义时，何时澄清，何时可以继续？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"按歧义是否改变目标和执行后果来选择澄清。","tags":[],"related":["agent-runtime-loop"],"stage":"异常与边界","status":"initial","source":"本地技术与面试问答原稿 Q009；K013","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先判断不同解释是否会改变对象、权限或结果。低风险探索可声明假设并给可逆结果；多个目标、缺少关键参数或高风险操作应先提一个最容易消除歧义的问题。持久化已确认与待补的字段；回答后从状态继续。当同样的澄清重复出现时应给出可选择的选项或停止。

延伸阅读：[配套资料](#/doc/agent-runtime-loop)。
