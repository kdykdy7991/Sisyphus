{"id":"q-agent-tool-granularity","title":"Agent 工具应该拆得多细？工具变多后怎么管理？","type":"question","category":"工具调用与能力扩展","date":"2026-12-02","summary":"按权限、事务和候选工具可检索性设计工具接口。","tags":[],"related":["mcp-integration-design","tool-call-lifecycle"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q015、Q016、Q020；K015、K021、K022、K033","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先按业务意图定工具边界。权限、失败模式或原子性不同就拆开；必须一起提交且没有独立使用价值的步骤可合并成一个业务工具。工具过多时按任务检索候选或延迟加载描述，把确定的复杂子流程交给代码或固定编排。对已知高度稳定的系统可以直连接口，跨宿主复用能力时再权衡 MCP。工具筛选还要测误排除正确工具及不需要工具的情况。

延伸阅读：[配套资料](#/doc/mcp-integration-design)、[配套资料](#/doc/tool-call-lifecycle)。
