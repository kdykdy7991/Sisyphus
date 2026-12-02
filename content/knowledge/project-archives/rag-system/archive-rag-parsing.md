{"id":"archive-rag-parsing","title":"DocReader 解析迁移：表格、多栏和可追溯样本","type":"knowledge","category":"项目档案","archiveProject":"rag-system","date":"2026-12-02","summary":"记录迁移保留与重写、默认切换、离线样本指标及其限度。","tags":["DocReader","PDF","解析验收"],"related":["archive-rag-system","archive-rag-publication","rag-document-ingest-lifecycle"],"source":"SKDY-RAG-SERVER；实现基线 4056dd3，带日期的历史验收另行标注","factStatus":"实现与验收边界见正文"}

## 迁移的原因和取舍

仓库迁移计划以 WeKnora 的独立解析服务作参考；来源矩阵区分迁移、改写和依赖。项目保留既有文档摄取接口，在 parser 工厂、DocReader transport 和 loader adapter 之间接线。旧实现作为可回退路径，提交配置选择 DocReader。上游 PDF 后端使用的若干底层操作被改写到 PyMuPDF，页型分类、多栏与阅读顺序、扫描渲染及表格规范化分别有模块和验证。不能把上游支持范围直接列为项目已交付。

正文、扫描图和表格需要不同的验证。页版本、多栏布局、表头与续表关联不能依赖简单字符数。入库还通过表格保护规则处理分块时的结构损失。较新提交 `a80499a` 记录 legacy DOC 使用 LibreOffice 并可 fallback 到 antiword；旧迁移进度表里的“门控占位”是历史阶段，不能代表此提交。旧 XLS/PPT 不因 DOC 有实现就推定都已交付。

## 可复核的工程证据

| 记录 | 观察 | 能证实什么 |
| --- | --- | --- |
| 2026-09-09 与 09-10 解析快照 | 合成扫描样本字符数增加 21；跨页表字符数不变、行数减少 36 | 对比文本形态，不代表结构正确率或召回率 |
| 迁移整改记录 | DocReader 依赖与容器入口曾缺齐，补了探活、PDF 真实镜像冒烟、指标生成与格式白名单 | 记录具有部署证据，不能推定实际生产全量入库 |
| 合成 PDF、表格样例 | 单双栏、带框/无框、跨页表、扫描件均有留存样本 | 可复现解析边界，应进一步核对字段单位、行列和引用 |

7 个小样本在报告中使用可比较的纯递归切分，均小于 1024 字符且各为 1 个 chunk。样本设计不能回答长文档怎样分块最优、图表语义是否全部识别。要扩展验证，应将真实业务文件脱敏分层，用原页对照阅读顺序、表头关联和索引检索结果。通用验收方法见[PDF 解析与增量索引](#/doc/rag-document-ingest-lifecycle)。

## 来源

`docs/implementation-status/document-parser-migration.md`；`docs/baselines/document-parsing/provenance.md`、`metrics/comparison.md`；`services/docreader/docreader/parser/pdf_{classify,layout,parser,postprocess}.py`、`table_normalize.py`；`src/document_parser/` 与 `src/ingestion/chunking/table_protection.py`。引用的是归档测试与对照，不是本次重测。
