{"id":"q-rag-cache-incremental-identity","title":"如何设计 RAG 缓存及增量索引的版本、权限和数据一致性机制？","type":"question","category":"RAG 与知识检索","date":"2026-12-02","summary":"第九批面经整理：如何设计 RAG 缓存及增量索引的版本、权限和数据一致性机制？","tags":[],"related":["rag-end-to-end"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q184、Q185；K122、K125、K135、K250；用户提供的第九批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
RAG 缓存不能只用 query 字符串做 key，因为同一个问题在不同用户、知识库、Embedding 模型或索引版本下可能有不同答案。我会区分解析缓存、Embedding 缓存、检索缓存和答案缓存，为每层设计与其实际依赖匹配的身份标识。缓存命中后仍需检查当前权限，敏感结果不得跨租户复用。

增量索引按文档稳定身份和内容版本识别新增、修改及删除；Chunk ID 绑定文档版本和切分配置，Embedding 绑定模型版本及预处理。新索引构建完成并经过校验后原子发布新 generation（索引代际），查询在一次请求内固定代际，避免 BM25 和向量索引读到不同版本。权限撤销必须立即影响读取，不能只依赖缓存 TTL。

## 深入理解
![缓存依赖身份矩阵](/media/batch09-cache-identity.svg)

### 3.1 不同层缓存依赖不同身份
| 缓存 | Key 应考虑的依赖 | 何时失效 |
|---|---|---|
| 文档解析 | source_hash、parser_revision、OCR/解析配置、租户隔离策略 | 文件或解析器变化 |
| Embedding | 内容哈希、模型 revision、维度、pooling、归一化、指令和预处理、数据隔离范围 | 文字或编码配置变化 |
| 检索 | 知识库、索引 generation、query/改写、filter、权限范围与版本、检索策略 | 索引、权限或检索配置变化 |
| 答案 | 检索上下文指纹、模型与 Prompt revision、用户/会话、业务时效、权限 | 任一答案依赖变化 |

例如 A 有权访问运维手册，B 无权访问。即使查询完全相同，也不能直接把 A 的答案缓存返回 B。权限指纹必须由服务端解析，不接受用户自行声明；如果 ACL 复杂，宁可缓存候选 ID，再对每条结果重新授权。答案缓存还要检查引用源是否仍合法；不能确认就重新生成。动态状态查询应禁用答案缓存或采用严格的业务有效期。TTL 只是最大缓存时间，不是权限撤销协议。

### 3.2 增量处理与并发版本竞争
![索引构建与原子发布时序](/media/batch09-cache-publish.svg)
```python
job = claim_index_job(doc_id, target_version, config_hash)
build_derived_entries(job, staging_generation)
assert check_expected_counts_and_source_spans(staging_generation)
# CAS: 只在发布指针仍为预期版本时切换
if compare_and_swap_publish(kb_id, expected_generation, staging_generation):
    emit_invalidation_event(kb_id, staging_generation)
else:
    reconcile_or_rebuild(job)  # 防止旧任务晚到覆盖新版本
```
实际构建可能是全量代际或基于不可变段的增量清单；两路索引可能独立完成，发布清单应同时引用已经准备好的 BM25 和向量版本。只把 SQL 元数据改成 READY 并不能保证外部索引原子可见，应由读请求依据统一发布清单访问。使用幂等任务键、事务 outbox（事务内写状态与待发送事件）和重复消费去重，确保重试安全。发布失败可回滚到旧代际，旧数据按保留策略清理；被删除或撤权的资料即便在旧代际也不可对未授权请求返回。

### 3.3 权限变更与过期
假设 t0 用户有权，t1 检索缓存命中旧版本，t2 ACL 被撤销，t3 模型准备输出：需要在检索、回读与最终结果交付等边界依据当前权限检查；已发送给外部模型的数据不能撤回，因此更应提前阻断出端。区分索引快照一致性与授权新鲜度：索引可固定旧 generation，但授权应依据最新有效策略。对实时性敏感的文档保存 valid_from、valid_to、source_updated_at 和 ingestion_at；旧文档不是一律删除，而是按查询时间和业务范围筛选。

## 项目实践
与你的 RAG 独立系统、离线 Agent 平台及证据引用设计相关。可把可插拔 Parser/Chunker/Embedder 组成版本化配置，支持并行构建和迁移；具体缓存层、物理索引和事务实现需与项目实际保持一致。与 Agent Run 冻结类似，冻结的是执行依赖，不是永久冻结用户授权。

## 可能追问
- **相同文档内容能否复用向量？** 编码配置与信任范围一致时可以考虑，但不能复用 ACL 或文档引用身份；相同字面内容在不同租户仍需隔离元数据。
- **换了 Embedding 但维度一样？** 向量空间仍可能不兼容，新旧索引应分开构建并发布。
- **如何验证撤权生效？** 构造先授权预热缓存、撤权、再次查询和并发回读的测试，检查正文、引用、日志与缓存是否泄露；权限变更失败时 fail closed。

## 参考来源
- [Azure AI Search：文档权限与安全最佳实践](https://learn.microsoft.com/en-us/azure/search/search-security-best-practices)
- [pgvector：向量索引与过滤](https://github.com/pgvector/pgvector)

## 补充追问

个人 MCP 检索服务的缓存键与索引发布必须包含授权范围、租户、语料版本及 Embedding 配置；同一文档不同权限视图不应共享未经筛选的召回结果。授权撤销实时生效，旧索引结果在输出前复核，索引切换与缓存失效用版本控制。测试 A 用户不能通过猜 chunk_id、搜索提示或命中 B 的缓存获取 B 的内容。
