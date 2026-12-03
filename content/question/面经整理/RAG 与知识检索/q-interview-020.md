{"id":"q-interview-020","title":"如何构建支持大规模数据持续更新的 RAG 知识库？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第八批面经整理：如何构建支持大规模数据持续更新的 RAG 知识库？","tags":["RAG"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:12:33.000Z","source":"用户提供的第八批面经审核稿"}

## 参考回答
我会将文档源作为权威数据，把解析、切分、embedding 和检索索引视为可重建的派生数据。增量更新不意味着每次重新索引所有文档，而是根据文档稳定 ID、内容哈希、版本、ACL 以及解析和 embedding 版本判断哪些内容发生变化，只更新必要的派生记录。

写入过程使用持久队列、幂等键、失败重试和版本检查，避免旧任务覆盖新版本。对于删除、权限变更和双索引更新，不能只写新向量而留下旧文档可检索；需有权威有效版本及权限过滤，查询结果只能引用已发布版本。大规模重建采用新索引构建、验证后原子切换路由或别名，并保留回滚方案。

此外要评价更新延迟、索引积压、失败率、数据覆盖、检索质量与查询吞吐。RAG 的可靠性不仅是回答正确，还包括能否持续使用最新、授权、可追溯的知识。

## 深入理解：增量索引实现
![文档版本与增量索引发布](/media/batch08-rag-index-publish.svg)

### 3.1 数据模型和更新粒度

```text
Document(doc_id, source_uri, current_revision, acl_revision, deleted)
Revision(doc_id, revision, content_hash, parser_version, chunker_version, status)
Chunk(chunk_id, doc_id, revision, position, text_hash, source_location)
IndexJob(doc_id, revision, pipeline_version, attempt, status)
Published(doc_id, revision, index_generation)
```

`doc_id` 应稳定标识业务源，不能只用内容 hash（改一字会失去旧记录关联）。一种方案以 doc_id+revision+position 生成 chunk_id，内容 hash 用于复用 embedding 计算；缓存键还包含 embedding 模型版本、预处理规则以及影响向量的元数据。相同文字可复用向量，但各文档的引用、权限和版本仍应独立保留，不能物理合并不同来源导致权限泄露。ACL 变化也必须处理，即使文本 hash 不变。

### 3.2 从变更事件到可检索版本

```python
def index_revision(doc_id, revision):
    doc = source.read_revision(doc_id, revision)
    if not source.is_current(doc_id, revision):
        return 'superseded'
    chunks = parse_and_chunk(doc)
    vectors = embed_missing(chunks, model_version=EMBED_VERSION)
    lexical.upsert(stable_records(chunks))
    dense.upsert(stable_records(chunks, vectors))
    verify_index_manifest(doc_id, revision, chunks)
    # 权威数据库事务：仅当来源版本仍匹配、两路索引就绪才发布
    published.compare_and_set(doc_id, revision)
```

伪代码是建议实现，并非跨两个索引的原子事务。写入可能部分成功，因此索引任务要幂等，发布元数据需要独立提交，旧版本查询应被服务层的可见版本和 ACL 校验排除。两路候选按已发布版本过滤并适当补召回，避免不可见的候选吃掉 Top-K。也可以使用支持事务的一体化后端或 generation 级别蓝绿切换，代价是额外存储与更新延迟。

### 3.3 处理异常和版本竞争
- 旧版本 v2 处理很慢，新版本 v3 已发布：v2 的条件提交失败，不能覆盖 v3；清理未发布派生数据时保留审计需要的引用。
- Dense 写入成功但 BM25 写入失败：版本仍未发布，重试缺失步骤；不要假装两路数据已经一致。
- 文档删除或权限收回：先在权威层标记不可见、停止查询返回，再异步删除旧索引和按策略清理缓存。检索结果、回读和日志访问都要检查权限。不能依赖最终一致删除保护敏感数据。
- 消息丢失：定期对源端 manifest 和索引 manifest 对账，补齐漏事件；全量扫描也可以通过 hash 跳过未变文档。

### 3.4 容量和重建
假设 100 万 chunk 中每日 2% 变化，平均每条 500 token，则全量 embedding 约 5 亿 token/次，增量约 1000 万 token/日（不含重叠、重试及上下文变化）。若切分位置整体移动，实际变化 chunk 可能远超修改字数；按文档或稳定章节重建，测试 chunk 复用率。使用批量 embedding、限流、分片、背压、失败队列和可观测性。数据更新高峰优先处理撤权/删除等高风险事件。

embedding 模型更换时，旧新向量空间通常不可直接混用；建立新 generation，按新模型重新嵌入文档，查询端使用匹配的模型，验证相关性与覆盖率后切换。重建期间用变更日志水位回补新变更，避免切换瞬间遗漏。蓝绿切换需要双份资源；严格实时要求可能需要更复杂的增量同步。

## 项目实践
RAG 知识库已知采用 BM25+向量召回+RRF，并保留来源引用。上述增量索引、版本原子发布是适合该架构的设计方案；不将具体队列、数据库、蓝绿发布机制写成现有成果。面试时可先介绍现有知识源与索引刷新方式，再说明扩展到大规模持续更新的方案。

## 可能追问
**Q：为什么不能仅用 upsert 新 chunk？** 改文档可能产生不同数量的 chunk，旧 chunk 不自动消失；要用文档版本及可见性控制并清理旧数据。

**Q：如何验证索引没有漏数据？** 对账源文档、chunk manifest、两路索引有效记录，结合抽样内容 hash、更新延迟和实际检索回归。

**Q：如何处理知识库的代码或手册版本？** 将分支/版本/生效时间纳入元数据，按任务范围查询，引用明确版本；不能让最新文档无条件覆盖历史调查的时点。

## 参考来源
- [LangChain RecordManager](https://reference.langchain.com/python/langchain-core/indexing/base/RecordManager)
- [Elastic Hybrid Search](https://www.elastic.co/docs/solutions/search/hybrid-search)

## 补充追问

### 结构化主数据与持续更新
门店、人员、库存、发布时间等实时结构化数据应以业务库/API 为事实源；描述性字段可异步索引。对新增、修改、删除使用稳定 source_key 与版本、幂等入库 job。发布前验证双路索引覆盖，查询过滤当前版本。复杂 PDF 解析另见 [q-rag-document-layout-ingest](#/doc/q-rag-document-layout-ingest)；缓存和撤权失效详见 [q-rag-cache-incremental-identity](#/doc/q-rag-cache-incremental-identity)。
