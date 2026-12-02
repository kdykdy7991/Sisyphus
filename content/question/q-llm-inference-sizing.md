{"id":"q-llm-inference-sizing","title":"如何判断 7B 模型能否在目标 GPU 或 CPU 上运行？","type":"question","category":"模型推理与部署","date":"2026-12-02","summary":"区分装得下、跑得快和满足并发三个容量问题。","tags":[],"related":["llm-inference-budget","agent-service-operations"],"stage":"性能影响","status":"initial","source":"本地技术与面试问答原稿 Q082–Q084、Q096–Q098、Q152、Q202；K153、K154、K158–K160、K178–K182","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先估裸权重，半精度 7B 约 14 GB，4 位理想裸权重约 3.5 GB，实际还要算比例尺、缓冲、缓存与运行时。BF16 与 FP16 都是 16 位，BF16 指数范围更大而尾数精度较少；硬件支持需验证。CPU 侧检查内存、带宽、向量化内核与量化类型，能加载不代表延迟可用。GPU 服务可用支持批处理和 KV 缓存管理的框架，vLLM 是原稿中的例子。限制同时调度的序列数不等于限制上游 Agent 数；等待队列、多请求和同一任务多次推理都会改变对应关系。

延伸阅读：[配套资料](#/doc/llm-inference-budget)、[配套资料](#/doc/agent-service-operations)。
