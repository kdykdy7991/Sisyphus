{"id":"q-agent-scaling-bottleneck","title":"为什么加 Agent 实例后吞吐没涨，如何定位 P99？","type":"question","category":"模型推理与部署","date":"2026-12-02","summary":"按 Trace 拆出排队与下游饱和，区分扩容和容灾目标。","tags":[],"related":["agent-service-operations"],"stage":"性能影响","status":"initial","source":"本地技术与面试问答原稿 Q146、Q154、Q156；K219、K222、K225–K232","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

沿 trace 分开看入口排队、模型首 Token 和解码、数据库连接或锁、工具请求及回传。对比请求量、错误率和各层饱和度，找出已到容量上限的一层。增加上游实例可能让 GPU 或连接池队列更长；先用代表负载定位瓶颈，再调并发、批处理、反压或扩实际瓶颈。多机高可用还要明确状态存储、租约、流量切换和故障恢复目标，拿实例退出及依赖抖动做演练。

延伸阅读：[配套资料](#/doc/agent-service-operations)。
