{"id":"archive-rag-mcp","title":"从查询能力到运维：MCP 只读契约和发布边界","type":"knowledge","category":"项目档案","archiveProject":"rag-system","date":"2026-12-02","summary":"核对管理与读端分离、访问约束、健康降级和已归档验收。","tags":["MCP","访问控制","发布验收"],"related":["archive-rag-system","archive-rag-retrieval","archive-rag-publication","mcp-transport-versioning"],"source":"SKDY-RAG-SERVER；实现基线 4056dd3，带日期的历史验收另行标注","factStatus":"实现与验收边界见正文"}

## 把读端接入和变更治理分开

项目 ADR 为面向 Agent 的 MCP 设只读边界。对外入口提供搜索、文档与片段读取及受限发现；版本发布、导入、同步调度等仍按管理流程。能力定义与工具清单可由文档及契约快照核对，不能把 README 的早期三工具描述当作当前全部接口。stdio 路径避免日志污染协议，HTTP 路径依据 Key 与集合范围限制查询与详情。内部健康、公开健康和读端有不同职责。

Embeddings 依赖不可用时，文档中明确管理与服务启动可以继续，搜索可降级或反馈不可用。探活应检查相应依赖，不能只看到端口启动就写成检索已就绪。跨集合和无权限访问、空结果及 degraded 状态均有契约或集成用例，实际环境仍要查生效配置。

## 归档验收和上线之间还有什么

Task 03–08 的就绪报告记录 Python 单元与契约 1787 通过、1 跳过，Python 集成 324 通过、15 跳过，E2E 49 通过，Web 108 项测试通过。数字只对应报告覆盖的提交和条件，部分 live endpoint / 外部 Provider 为显式跳过；不能作为 4056dd3 全量最新通过数。该报告还要求真实密钥和备份恢复、外部同步灰度、真实模型和解析器、部署与页面验收。真实环境未确认前，不从代码存在推断公网同步已经开启。

## 来源

`docs/adr/0001-mcp-server-only-rag-boundary.md`、`docs/contracts/mcp-readonly-v1.md`、`tests/fixtures/mcp_contract/`、`tests/integration/test_mcp_http_access_control.py`；`docs/release-readiness-task-03-08.md` 与 `README.md`。未查询或复制运行密钥。
