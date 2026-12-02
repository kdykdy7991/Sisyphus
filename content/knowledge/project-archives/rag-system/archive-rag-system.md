{"id":"archive-rag-system","title":"RAG 检索增强系统：项目概况与证据索引","type":"knowledge","category":"项目档案","archiveProject":"rag-system","date":"2026-12-02","summary":"明确入库、在线查询、MCP 与管理面的项目边界和验收层级。","tags":["RAG","DocReader","项目档案"],"related":["archive-rag-retrieval","archive-rag-parsing","archive-rag-publication","archive-rag-mcp"],"source":"SKDY-RAG-SERVER；实现基线 4056dd3，带日期的历史验收另行标注","factStatus":"实现与验收边界见正文"}

## 解决文档证据从上传到调用的问题

项目管理多知识库文档，将解析后的片段写到集合各自的持久化 Chroma 与 BM25，查询返回可追溯引用，供独立 MCP 客户端使用。管理端负责入库、浏览、诊断、重试和知识治理，MCP 读取路径用于外部取证。文档呈现与 PDF 翻译也有提交记录，属于文档处理路线，不能当成召回质量改善的证据。

用户确认全面负责本项目。仓库 `TEAM_RESPONSIBILITIES.md` 同时约定前端、RAG 与 API 等协作分工；全面负责项目不自动等同于逐文件独立编写。

## 事实分布在哪里

| 主题 | 主要证据 | 档案 |
| --- | --- | --- |
| 检索排序与回归 | 默认实际设置、查询代码、deterministic-hash-v1 基线 | [混合检索与回归门禁](#/doc/archive-rag-retrieval) |
| PDF 解析迁移 | DocReader 分页判型、版面与跨页测试、样例快照 | [解析接入与表格保真](#/doc/archive-rag-parsing) |
| 替换与生效 | 准备、发布锁、补偿、热缓存刷新测试 | [文档替换和一致性](#/doc/archive-rag-publication) |
| 外部接入 | 只读 ADR、HTTP 授权、管理和审计报告 | [MCP 查询与管理边界](#/doc/archive-rag-mcp) |

## 当前范围

核对基线 `4056dd3`，源仓库工作区干净。声明实现的能力不等于线上开启，默认配置、设置覆盖、隔离测试和生产证据分别记录。未找到统一的真实业务查询准确率、人工检索节省量和同条件线上时延对照。正式简历原件未找到，个人职责依据本轮确认。
