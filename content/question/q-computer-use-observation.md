{"id":"q-computer-use-observation","title":"GUI Agent 为什么需要多种观测方式？何时使用 DOM/无障碍树，何时使用截图？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"比较语义表示和视觉观测的盲区，并避免在过期画面上操作。","tags":["Computer Use","无障碍树"],"related":["agent-ui-operation"],"stage":"技术选型","status":"initial","source":"本地面试问答 Q126–Q129；技术知识 K206–K213；用户提供的第一批面经审核稿","factStatus":"通用原理","updatedAt":"2026-12-03"}

## 参考回答

DOM 表示网页文档的结构，无障碍树则更接近辅助技术能感知的交互语义，例如按钮角色、可访问名称和选中状态。对于表单、菜单、链接等具有良好语义的界面，我优先使用结构化观测与稳定 locator，信息密度高，定位也比像素坐标更稳健。

截图提供的是渲染后的视觉信息，适合图表、Canvas、图标、复杂布局、远程桌面或无障碍标注缺失的控件。截图还能帮助识别遮挡、弹窗和视觉布局问题，但需要视觉模型理解，可能受分辨率、滚动和坐标映射影响。

合理方式是混合观测：优先读取与当前任务相关的结构化状态，用截图补充缺失视觉信息；执行前确认元素可操作，执行后验证状态变化。如果页面发生导航、刷新或重绘，重新定位，而不是复用过期元素引用或坐标。两类观测均属于外部不可信数据，不能被视为新的系统指令或授权。

## 深入理解

| 观测 | 优势 | 常见盲点 |
|---|---|---|
| DOM | 元素属性、结构、可用 selector | 不直接代表实际视觉可见性 |
| Accessibility tree | 语义角色、名称、交互状态 | 未标注控件、视觉布局信息不足 |
| Screenshot | 真实渲染、图表、视觉布局 | 成本、坐标、语义歧义 |

Accessibility tree 不是完整 DOM，也不是 OCR。Playwright ARIA snapshot 提供可访问结构的文本表示；具体动作通常通过 locator 或其他执行接口完成。坐标操作需要处理 viewport、缩放、滚动和截图尺寸映射。

![Agent 机制示意图](/media/batch01-observation.svg)

## 项目实践与事实边界

纯专题。若未来接入没有 API 的工单系统，可以考虑这种混合观测，但不是当前项目已实现内容。

## 可能追问

**Q1：无障碍树有按钮，为什么点击仍会失败？**

可能被遮挡、禁用、页面变化或定位已过期；执行前检查可操作性，失败后重新观察。

**Q2：什么时候必须看截图？**

目标信息只存在视觉呈现、语义树缺失或需要验证实际布局时，例如 Canvas 图形和视觉遮挡。

## 参考来源

- [Playwright — ARIA snapshots](https://playwright.dev/docs/aria-snapshots)
- [OpenAI — Computer use 工具指南](https://developers.openai.com/api/docs/guides/tools-computer-use)

> 公开资料核查日期：2026-12-03。项目事实依据既有项目记录，未在本批重新核验仓库代码。
