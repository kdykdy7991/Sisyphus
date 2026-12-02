{"id":"q-rag-cache-incremental-identity","title":"RAG 缓存和增量索引为什么要关心权限、配置与版本？","type":"question","category":"RAG 与知识检索","date":"2026-12-02","summary":"用可追踪的文档版本和片段标识保持缓存与索引一致。","tags":[],"related":["rag-end-to-end"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q184、Q185；K122、K125、K135、K250","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

仅用 query、collection、topK 会让不同租户权限、分词、过滤或索引世代的结果产生碰撞。缓存键至少覆盖身份范围、查询规范化、过滤、策略、模型和索引版本。全文件哈希能识别变化，无法指出哪些片段需重建；用稳定父路径、片段内容指纹和索引清单比较增删变。分块设置改变时要重算受影响片段，删除旧条目并换索引版本。测试文档删除、权限收紧、分块参数变更和缓存命中。

延伸阅读：[配套资料](#/doc/rag-end-to-end)。
