{"id":"archive-rag-publication","title":"文档替换：先准备版本，再受锁发布和补偿","type":"knowledge","category":"项目档案","archiveProject":"rag-system","date":"2026-12-02","summary":"追踪同一文档 ID 更新时的准备、在线切换、缓存和异常恢复。","tags":["文档版本","补偿事务","知识治理"],"related":["archive-rag-system","archive-rag-parsing","archive-rag-retrieval"],"source":"SKDY-RAG-SERVER；实现基线 4056dd3，带日期的历史验收另行标注","factStatus":"实现与验收边界见正文"}

## 问题是维护同一个来源，不是上传另一个同名文件

文件更新保留 canonical source path 与文档身份，HTTP 不覆写任意 CLI 导入的磁盘位置。请求受理后返回原文档视图与异步任务标识；解析、分块、转换和向量化在准备阶段完成。空片段或向量化不完整的版本不能发布。准备期不持在线发布锁，因此旧版仍能检索。

![新文件先进入准备区，旧版本继续可读。发布锁保护 Dense、BM25、父子版本和文件切换，失败则按旧快照补偿](/media/archive-rag-replacement.svg)

## 发布时怎样让读者不读到半成品

发布函数拿知识库锁，再校验旧哈希、删除状态以及跨文档 ID 冲突，防止用过期准备结果覆盖更新后的事实。保留旧 Dense 向量、BM25、父子 active version 和原始文件备份。按发布顺序改 Dense、移除旧片段、写 BM25、切父子版本和文件，最后提交 SQLite 中 integrity 记录。Sparse generation 推进后，热缓存读取者能刷新。新版失败时尝试恢复各项旧快照，恢复失败会显式报错。

锁和 generation 是进程内约束，仍依赖已有的单 Uvicorn Worker 部署。它不是跨 SQLite、Chroma、文件系统的 ACID 事务。系统被强杀、磁盘损坏、补偿期间持续写失败时，不能保证自动恢复。完整崩溃恢复需要发布日志或启动对账，这些属于设计边界；没有将它们写成已完成。

## 测试证明了什么

归档文档与测试核对了准备期旧版可用、删除后不能复活、相邻文档不被覆盖、BM25 热读刷新、各发布步骤故障以及父子与 Chroma 快照补偿。保留原 ID、文件验证与前端失败重试有针对性测试。测试中的故障注入验证捕获异常后的补偿，不证明物理断电或任意存储损坏都能恢复。

## 来源

`src/ingestion/replacement.py`、`src/ingestion/pipeline.py`、`src/ingestion/storage/bm25_locks.py`；`docs/implementation-status/document-file-update.md`、`tests/unit/test_document_replacement.py`，提交 `4056dd3`。
