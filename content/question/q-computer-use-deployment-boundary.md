{"id":"q-computer-use-deployment-boundary","title":"企业自动化中，何时选择 API、浏览器脚本或 Computer Use？Computer Use 如何选择本地或隔离云端部署？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"比较部署身份和环境边界，选择可验证且成本可控的操作方式。","tags":[],"related":["agent-ui-operation","agent-sandbox-review"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q125、Q133–Q136；K204、K205、K208、K213、K215、K217；用户提供的第一批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03"}

## 参考回答

我的优先顺序通常是稳定且授权的业务 API，其次是确定性脚本，最后才是需要模型判断界面的 Computer Use。API 语义清晰、容易做幂等与错误处理；固定浏览器流程可以用 Playwright 等脚本，成本低且容易测试；当缺乏可用 API、界面变化或任务需要理解复杂视觉内容时，Computer Use 才有更明显价值。

部署位置取决于执行环境与数据边界。本地执行适合只能通过内网、企业桌面或本地文件访问的应用，但要避免 Agent 直接继承用户全部桌面权限，使用专用账号、隔离会话和最小权限。云端隔离环境适合标准化浏览器任务和弹性并发，但需要确认数据出域、网络连通、身份登录、持久化和合规要求。

我会把模型推理位置和 GUI 执行位置分别考虑：本地浏览器不代表截图没有发送给远端模型。高风险提交前应明确授权，关键动作需要状态核验；遇到验证码、认证或权限限制应交给合规的人机协作流程，而不是绕过。

## 深入理解

| 方式 | 优先场景 | 风险 |
|---|---|---|
| API | 有稳定、授权的业务接口 | 接口契约与权限 |
| 确定性脚本 | 页面结构稳定、任务固定 | 页面变化、会话状态 |
| Computer Use | 非结构化 GUI、动态交互 | 视觉误判、成本、提示注入 |

云端隔离并不自动保证隐私；本地执行也不自动保证安全。分别审查截图传输、凭据、浏览器登录态、文件读写、网络出口、操作审计与人工确认。

## 项目实践与事实边界

纯专题。告警 Agent 使用 MCP/业务工具接入并不等同于使用 Computer Use；不编造本地或云桌面部署经历。

## 可能追问

**Q1：为什么不让 Agent 全部通过浏览器操作？**

相比授权 API，GUI 操作通常延迟更高、易受布局影响，错误恢复及幂等核对更复杂。

**Q2：如何处理必须登录的企业网站？**

使用合法授权的专用身份、隔离浏览器会话，认证需要人参与时停在明确边界，避免泄露凭据。

## 参考来源

- [OpenAI — Computer use 工具指南](https://developers.openai.com/api/docs/guides/tools-computer-use)
- [OpenAI — Agents API Computer use](https://developers.openai.com/api/docs/guides/agents-api/tools/computer-use)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。
