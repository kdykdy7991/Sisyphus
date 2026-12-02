{"id":"archive-rag-system","title":"RAG 检索增强系统：解析、父子分块、混合检索与版本发布","type":"knowledge","category":"项目档案","archiveProject":"rag-system","date":"2026-12-02","summary":"从 DocReader 解析到父子片段、RRF 融合、MCP 预算与多存储发布补偿，串起可追溯证据的完整链路。","tags":["RAG","DocReader","父子分块","混合检索","MCP","版本发布"],"related":["rag-document-ingest-lifecycle","rag-evaluation-diagnostics","rag-hybrid-rrf","mcp-transport-versioning","archive-local-vllm"],"source":"SKDY-RAG-SERVER @ 4056dd3；回归与发布记录见正文","factStatus":"实现与验收边界见正文"}

## 一次查询为什么依赖整条入库链

系统面向多个知识库，把文档转换成“可按权限检索、可回到来源”的证据。用户确认全面负责该项目；源仓库记录了前端、RAG 与 API 的协作分工。导入、版本发布、人工冲突处理属于管理面，Agent 通过 MCP 读端取证。

以一个双栏 PDF 里的跨页操作表为例，三类错误会依次破坏可信度：

1. 解析错：阅读顺序按先左栏到底、再右栏，表头和列值错配。
2. 分块错：表格被切开，命中一行却没有表头，读者无法解释数字含义。
3. 版本或权限错：检索排序再准，返回的仍是已删除文档或越权片段。

所以项目在解析、索引版本、检索与对外契约四处分别留了验收，而不是只测“召回率”。

## 全景：写路径与读路径

![文档经解析、分块、变换与向量化后暂存，持锁发布依次切换五处存储；查询先做集合授权，再混合召回并按 RRF 融合，最后受预算裁剪](/media/archive-rag-architecture.svg)

| 层 | 组件 | 职责 |
| --- | --- | --- |
| 接入 | Web 控制台、Web API、CLI、Connector | 上传、替换、任务与元数据、增量同步 |
| 解析 | `document_parser` 工厂 + DocReader gRPC | 按格式路由，返回结构化文本与来源 |
| 加工 | 递归分块、表格保护、变换和父子分组 | 生成可检索子段与不可直接召回的父段 |
| 索引 | Chroma、BM25、SQLite、父段 sidecar、原文件 | 五处存储，各有独立职责 |
| 查询 | 检索服务、融合、可选重排、预算裁剪 | 候选 → 有限证据 |
| 对外 | MCP 只读工具、Web API | 版本化契约、集合授权 |

写路径的关键词是“先准备、后发布”：解析、分块、向量化都在 staging 完成，不碰在线索引；发布在一个写锁内切换五处存储。读路径的关键词是“先授权、后检索”：集合白名单在构造 embedding、向量库、BM25、reranker 之前就校验。

## 解析：格式路由与 DocReader 契约

下列实现口径以 A 机归档为主。B 机 Mimir 提交 `1cb5122` 可核对解析迁移、检索骨架与 MCP v1 契约。它不含 A 机 `4056dd3`，父子分块、文档替换及 Connector 的后续实现以历史证据为限。

`build_document_parser` 支持三种后端：`docreader`（默认）、`legacy`、`disabled`。默认路径启动时会 `probe()` 一次真实往返：等 channel ready、列引擎、确认 builtin 引擎可用且 11 种格式齐全（pdf、md、markdown、txt、csv、docx、xlsx、pptx、epub、xmind、html）。探测失败就抛 `EngineUnavailableError`，而不是等到第一个用户上传才报错。

请求经 gRPC 流式返回，第一帧必须是 meta，之后才是文本与图片帧。`DocReaderClient._collect` 强制这个顺序：没有 meta 或中途断流都算 `ParseFailedError`。这条约束看起来琐碎，实际是为了让“部分解析”不被当成成功——半个表格比没有更危险。

`legacy` 路径按扩展名路由（`.pdf` → `PdfLoader`，`.md/.markdown` → `MarkdownLoader`），没有扩展名直接 `UnsupportedFormatError`。`PdfLoader` 处理页面时按 `(y_top, x_left)` 稳定排序，再合并文本与图片，多栏靠 x 坐标修正阅读顺序；扫描页、复杂表格主要由 DocReader 侧处理。

历史迁移材料里 `a80499a` 之后 legacy DOC 可用 LibreOffice 与 antiword 回退，但这个结论不能外推到旧 XLS/PPT：那是不同的加载器和不同的失败模式。

迁移以 WeKnora 固定版本的 DocReader 为参考。来源矩阵区分原样迁移、裁剪和重写。上游的多栏布局与阅读顺序算法保留，PDF 页字符提取、页型分类和扫描渲染接入 PyMuPDF，解析接口仍由本项目适配现有摄取链。上游支持的格式范围不能直接列为本项目的交付清单。

### 解析质量怎么验

2026-09-09 与 09-10 用 7 个合成 PDF/Markdown 小样本对比迁移前后：扫描页字符数增 21，跨页表字符数不变、行数减 36。两组都用普通递归对照，每个样本少于 1,024 字符且只有一个块。

迁移整改补齐了容器入口、启动探活、真实镜像内 PDF gRPC 冒烟、指标生成和格式白名单。留存样本覆盖单双栏、带框或无框表、跨页表与扫描件。这里引用仓库中的归档对照，未重测。

这个实验只能衡量“解析形态变化”，不能衡量真实表格准确率、长文分块或最终召回。验收文档解析应该按页码、单元格、阅读顺序逐项回对，通用方法见[PDF 入库与证据](#/doc/rag-document-ingest-lifecycle)。

## 分块：1024 是字符，不是 Token

默认配置 `type=recursive`、`chunk_size=1024`、`chunk_overlap=200`，分隔符依次是 `\n\n`、`\n`、空格、空串。实现用 `RecursiveCharacterTextSplitter(length_function=len)`，所以单位是**字符（code point）**。把它写成“1024 Token”会让所有长度估算偏大一截，尤其对中文。

### 表格保护

`find_table_spans` 识别两种结构：GFM 表格（表头 + 分隔行 + 连续 `|` 数据行）和完整的 `<table>…</table>`。重叠或相接的 span 会合并，默认最大保护长度 7,500 字符。

- 不超过上限：整表作为一个原子片段，不切。
- 超过上限：GFM 按整行切、每段**重复表头与分隔行**；HTML 按 `<tr>` 切、每段重复首行。

重复表头这一点很关键：它牺牲一点体积，换来每个片段都能被独立解释。正文切分被钳制在表格前后区域内，不会从表格中间穿过去。

### 父子段

子段进检索，父段用于补足上下文。父段分组规则不是“距离阈值”，而是**结构键变化或累计字符超限**：

| 文档类型 | 结构键 |
| --- | --- |
| 表格 | `(table, table_index)` |
| Markdown / DOCX（有 heading） | `(heading, *heading_path)` |
| PPT | `(slide, slide_num)` |
| PDF（有 heading） | heading 路径 |
| PDF（无 heading） | 每 2 页一组 `(pdf-page-group, (page-1)//2)` |
| 其他 | `(window,)` |

累计字符超过 8,000 就强制换父段。父段 ID 是 `{document_id}:parent:{ordinal:04d}:{sha256(doc|ver|ord)[:16]}`，绑定文档、版本和序号；父段 metadata 明确写 `retrievable = false`，只进 sidecar，不进 Chroma/BM25。

这里有一个不对称，读代码时值得注意：父段有显式 `retrievable=false`，子段**没有**这个字段。检索侧靠“父段根本不进索引”来保证不可召回，而不是靠标志位过滤。如果将来引入第三种层级，这个隐含约定就会失效。

命中子段后，`get_chunk_context` 按预算读取父段或邻块：命中块优先占预算，父段与邻块补足，仍受同一集合授权限制。这样既不把整篇文档塞进上下文，也不至于只看到一行而丢表头。

## 混合检索：候选怎么来、分数怎么合

### 两路召回

```python
# 简化后的实际流程
fetch_k = max(1, top_k * retrieval_multiplier)   # multiplier 默认 2
dense = dense_retriever.retrieve(query, fetch_k, filters, dense_min_similarity)
sparse = sparse_retriever.retrieve(query, fetch_k)   # 不接收 filters
```

这里有一处**配置与实现的偏差**，容易被面试追问：`config/settings.yaml` 写着 `top_k_dense=20`、`top_k_sparse=20`、`top_k_final=10`，但这三个值只被 dashboard 读取，不参与真实检索。真实候选数是 `top_k × 2`，融合后再截 `top_k`。默认 `top_k=10`（MCP `SearchRequest`）或 5（部分内部调用）时，实际取的是 20 或 10 条候选。

B 机 `1cb5122` 的 `HybridSearch` 同样按运行时 `top_k × retrieval_multiplier` 取候选。普通路径先调用 Dense，再用规则处理得到的关键词调用 Sparse，两路串行且各自记录耗时。两路非空时做 RRF，单路有结果时直通，之后复核显式元数据过滤并截断。更改 dashboard 展示的 20/20/10 不会改变该调用链。下文的稠密阈值与重排细节来自 A 机后续归档。

### RRF 融合

倒数排名融合的公式是：

$$
\text{score}(d) = \sum_{r \in \{\text{dense},\text{sparse}\}} \frac{1}{k + \text{rank}_r(d)},\quad k=60
$$

`rank` 从 1 开始；文档在某一路没出现就不计该项。实现细节：

- `k < 1` 直接抛 `ValueError`，避免除零。
- 排序键是 `(-score, chunk_id)`，同分时按片段 ID 稳定排序，保证回归可复现。
- 同一片段在两路都出现时，取**首次出现**的那份内容，保留 `dense_score`、`dense_distance`、`sparse_score` 三个原始分数。
- 只有一路有结果时直接透传，不重算分数；两路都空返回 `[]`。

RRF 只使用排名，不使用原始相似度，好处是两路分数量纲不同也能融合；代价是丢弃了“差多远”的信息。若某一路只有 3 条候选，第 3 名也会得到与另一路第 3 名相同的贡献，这是 RRF 的固有偏置。

### 阈值、过滤与降级

`dense_min_similarity` 不是“融合后再筛”，而是**准入闸门**：

```python
if dense_min_similarity is not None:
    dense = [d for d in dense if d.score >= threshold]
    if not dense:
        return []                       # dense 为空直接结束
    allowed = {d.chunk_id for d in dense}
    sparse = [s for s in sparse if s.chunk_id in allowed]
```

也就是说，开启阈值后，稀疏路无法“绕过”稠密路的判断。这符合“语义不相关就不要”的产品意图，但对专有名词、编号类查询不友好——BM25 明明能精确命中，却因为 dense 分低被整体拦掉。阈值按 collection 存在数据库里，默认未设置（None）。

元数据过滤是融合后的后置过滤：只有调用方传了 `filters`，才对 `metadata[k] == v` 做精确匹配。稀疏路本身不支持过滤，所以这一步是必要的补充；但它是“先召回后过滤”，候选被过滤光时不会自动扩大召回。

两路各自 catch 全部异常并返回空列表，同时记录 `dense_failed` / `sparse_failed`。上层由 trace 事件集合推导 `degraded` 与原因。**降级不等于正常**：返回结果可能明显变少，调用方需要看 `degraded` 标记，而不是只看条数。

### 重排：默认关闭

配置里 `rerank.backend=none`，此时根本不构造重排阶段。调用方若在请求里写 `rerank=true`，会得到 `RERANK_DEGRADED` 警告，而不是静默成功。

启用时（Cross-Encoder 或 LLM），`top_m` 默认 30：只对头部 30 条重排，尾部按原序追加。重排器异常时返回原列表并标 `fallback=true`。这条设计避免了“重排挂了就返回空”的可用性问题，但也意味着降级结果与正常结果混在一起时，必须有标记才能区分。

应用层最后还有一次 `rank_evidence`：按 `(collection_id, document_id, chunk_id)` 去重，`final_score` 取最后一个已执行阶段的分数（rerank > fusion > dense > sparse），按 `-score` 加身份元组排序，再做阈值过滤与 `limit`。

## 从候选到证据：MCP 读端的约束

### 工具清单与一处文档偏差

契约文档 `docs/contracts/mcp-readonly-v1.md` 写的是“9 只工具”：`list_collections`、`query_knowledge_hub`、`get_document`、`get_document_summary`（兼容别名）、`get_document_chunks`、`list_documents`、`get_chunk`、`search_chunks`、`get_chunk_context`。

实际注册表是 10 个注册函数，其中 `data_sources` 一个函数注册 3 个工具（`list_data_sources`、`get_sync_status`、`list_sync_failures`），合计 12 个；发布报告里也写“MCP inventory（12 tools）”。**文档没有同步**。

9 与 12 是 A 机后续版本文档与实际注册之间的差异。B 机 `1cb5122` 处在 Task 02 的冻结契约，`readonly_v1_inventory.json` 与默认注册代码均列出 5 个工具，无数据源三项。客户端应以同一版本的 `tools/list` 和能力声明为准。

### 鉴权与集合授权

- stdio 传输使用 `TrustedLocalPrincipal`（本机全库权限）。
- streamable-http 必须带 `Authorization: Bearer skdy_mcp_<key_id>.<secret>`，中间件在每个 POST/GET/DELETE 上校验，失败统一 401；`/health` 匿名。
- 集合授权在构造 embedding、向量库、BM25、reranker **之前**执行。显式 `collection` 必须在白名单内；单库授权可省略；多库授权省略时报 `'collection' is required when this credential can access multiple knowledge bases`。
- `search_chunks` 的 `collection` 与 `collection_ids` 互斥，多库逐个校验，任一越权整单拒绝。

先授权再构造检索器，是为了避免“越权请求也消耗一次 embedding 调用”。这也是一个成本与安全的双赢设计。

### 预算：一份配置管住所有出口

预算来自 `ResponseBudget`，不是各工具自己拍脑袋：

| 项 | 默认/上限 |
| --- | --- |
| 单次 query 字符 | 2,000 |
| `top_k` | 默认 10，上限 50 |
| `page_size` | 默认 20，上限 50 |
| 证据条数 | 50 |
| 单条内容字符 | 8,000 |
| 预览字符 | 200 |
| 结构化响应总字符 | 200,000 |
| 检索工作量 `(1+alternate)×collections×top_k` | ≤ 1,000 |
| 每 Key 并发 / RPM | 4 / 600 |

超预算不是报错，而是**显式截断**：先按 50 行截，再逐条截 content/preview，最后按结构化 JSON 字符预算均衡收缩，尾行丢弃是最后手段。返回里会标出截断状态，客户端不能把“被截断”当成“只有这么多”。

`get_chunk_context` 另有自己的预算：`before/after` 取 0–10（默认 1），`max_chars` 取 1–100,000（默认 12,000）。

### 健康状态要分层看

“端口可达”“只读工具可发现”“端到端搜索可用”是三件事。Embedding 不可用时管理面仍能运行，搜索按依赖退化为不可用或降级；探活成功不代表检索链路正常。这一点在值班排障时经常被混淆。

## 文档更新：准备与发布分开

同一来源更新保留 canonical source path 与文档身份。HTTP 更新不覆写任意 CLI 导入位置；请求受理后先取原文档视图与任务标识。

**准备阶段**（不写在线索引）：解析 → 分块 → 变换 → 向量化 → 父段写 staging。空片段或未完成向量化的新版不得发布；准备失败就 `delete_staging`。

**发布阶段**在 A 机归档中使用 collection 级进程内 `RLock`，保护同一集合的写入。B 机 `bm25_write_lock` 明确用于串行化写者的 load → mutate → atomic save → cache invalidate，查询入口按集合选取检索器，没有看到查询共用该写锁。A 机后续替换实现未在 B 机找到，不能据此宣称写入期间阻塞全部读：

1. 校验旧记录存在且 `file_hash` 等于预期哈希，否则视为“已变更或已删除”。
2. 检查新哈希没有被别的 path 占用，新片段 ID 不与别的文档冲突。
3. 取旧向量全量镜像（`include_embeddings=True`），算 `old_ids` 与 `new_ids` 差异。
4. 载入 BM25、深拷贝、移除旧文档、加入新记录。
5. 备份旧向量与父段 active 版本，`shutil.copy2` 备份原文件为 `.previous`。
6. `upsert` 新向量并核对数量 → 删除旧向量 → 保存 BM25 → 激活父段新版本 → `os.replace` 替换原文件。
7. 最后在单事务里更新 SQLite 完整性记录：`BEGIN IMMEDIATE`，再校验一次旧哈希与新哈希归属，删旧行插新行（保留 `created_at`）。
8. `finally` 里递增 generation，使稀疏检索的热缓存失效；删除备份。

任一步抛错，按固定顺序补偿：删新向量 → 回写旧向量 → 恢复 BM25 → 还原文件 → 恢复父段版本。补偿本身失败会抛 `RuntimeError("…restoration needs attention")`，让故障可见，而不是假装成功。

这套机制的边界很明确：它依赖**单进程部署**。这些异常补偿路径不构成跨存储 ACID。要覆盖强杀或重启期间的半发布，还需要发布日志或启动对账，归档没有证实这些能力已经交付。进程被强杀、两个进程同时写同一 collection、或存储持续损坏，内存里的补偿逻辑都救不了。跨文档冲突靠哈希与 path 校验，不靠数据库唯一约束。

针对性测试覆盖了准备期旧版可查、删除后不可复活、跨文档不覆盖、BM25 热缓存失效、真实 Chroma 快照恢复、各发布步骤注入异常，以及前端失败重试。

### Connector 同步与替换如何配合

A 机归档把增量同步分为两条受控进度：Worker 在遍历和抓取时核对租约，写入交给摄取路径，新增、更新、删除和人工冲突分别记账。批次完成后以已知 checkpoint revision 更新游标。异常记为失败，已产生的部分写入不能据此算成整批成功，也不能据此推断已整批回滚。旧版在准备期间仍可查询。

B 机保留 Task 08 计划，明确提出持久租约、心跳、重启回收过期租约及 Connector 的 list/fetch/revision/checkpoint 契约。当前提交未包含 A 机归档指向的 Connector 实现。租约粒度、TTL、续租及接管条件，部分写入重演或回退语义，以及失败台账字段待回 A 机按实际代码核实。

运维手册要求备份 SQLite 与原始文件、演练重启与暂停。A 机历史 Gate 只能证明记录中的验证范围。外部数据源已生产自动运行仍无记录。

## 两种回归：排名快照与运行契约

### 固定检索快照

`deterministic-hash-v1` 用 8 个合成用例覆盖术语、中文语义、页列、表格、扫描标识、来源和无答案，冻结排名与聚合分数，不记录延迟。独立重建 4 次后，Dense 第一相关位最多从 3 漂到 4，MRR 变化 −0.012，因此基线允许 1 位与 0.02 的指标差。

容差分两级：CI 档 `metric_tolerance=0`、`rank_slack=0`、结果集严格相等；release 档放宽到 0.05 / 2。基线级另有 Dense 1 位 / 0.02、Sparse 与 Hybrid 严格、no-answer 允许 1 条误召回。

已知问题被如实记录：Dense 与 Hybrid 在该例有无答案误召回，Sparse 为空；默认无重排模型，所以 “Hybrid + Rerank” 快照实际是 `skipped/degraded`。这套确定性假向量基线验证排名与降级契约，无法作为业务检索精度。若后续做真实验收，应固定同一查询集、真实模型版本、门槛和排序口径，另录 P95。

### 运行契约

历史 Task 03–08 报告记录：单测与契约 1,787 通过、1 跳过；集成 324 通过、15 跳过；E2E 49 通过；Web 108 项测试通过；OpenAPI 74 条路径。跳过的 live 环境、真实模型、真实 Connector 与备份恢复仍需补查，这份报告不能代替当前 HEAD 的全量复跑。

## 这套系统还没证明什么

| 待证事项 | 现状 |
| --- | --- |
| 真实知识库上的检索质量 | 只有 8 个合成用例与形态对比，没有脱敏真实语料与标注 |
| 重排带来的收益 | 默认关闭，基线里是 degraded，没有同条件 A/B |
| 配置项的运维效果 | `top_k_dense/sparse/final` 未接入检索，改配置不会改变召回 |
| 外部数据源自动同步 | 能力有代码与 Gate，生产运行无记录 |
| 多进程/多实例部署 | 发布锁是进程内 RLock，没有分布式协调 |
| RAG 实际使用的 Embedding | 本地有 0.6B 向量服务记录，生产指向未核对 |

## 资料定位

- 历史基线：`SKDY-RAG-SERVER @ 4056dd3`。B 机交叉核对：`Mimir @ 1cb5122` 的 `config/settings.yaml`、`TEAM_RESPONSIBILITIES.md`、`src/application/services/query_service.py`、`tests/fixtures/mcp_contract/readonly_v1_inventory.json` 和 Task 08 计划。
- 解析：`src/document_parser/factory.py`、`grpc_transport.py`、`client.py`、`loader_factory.py`；`services/docreader/docreader/parser/`；`docs/implementation-status/document-parser-migration.md`、`docs/baselines/document-parsing/`。
- 分块：`src/ingestion/chunking/parent_child.py`、`table_protection.py`、`document_chunker.py`、`recursive_splitter.py`。
- 检索：`src/core/query_engine/hybrid_search.py`、`fusion.py`、`reranker.py`、`src/application/services/search_service.py`、`contracts/search.py`。
- 对外：`docs/contracts/mcp-readonly-v1.md`、`src/mcp_server/server.py`、`auth/middleware.py`、`auth/authorization.py`、`contracts/budget.py`、ADR 0001。
- 发布与同步：`src/ingestion/replacement.py`、`pipeline.py`、`storage/bm25_locks.py`、`file_integrity.py`、`parent_chunk_store.py`；`src/connectors/service.py`、`ingestion_writer.py`；`docs/implementation-status/document-file-update.md`、`docs/release-readiness-task-03-08.md`。
- 回归：`tests/fixtures/retrieval_golden/`、`scripts/eval_gate.py`。通用检索原理见[混合检索与 RRF](#/doc/rag-hybrid-rrf)，评测归因见[检索与生成分层归因](#/doc/rag-evaluation-diagnostics)。
