# Technical Diagram Skill

面向中文技术文档的 SVG 绘图 Skill，整合通用设计指南、八类视觉组件、语义色板和渲染验收。非 OpenAI 官方 Skill，也不包含内部提示词。

## Codex 使用
将整个 `technical-diagram` 目录放入项目的 `.agents/skills/`（或本地 Codex 当前版本支持的 Skill 目录），保留子目录结构。新开会话，明确要求使用 `technical-diagram` Skill 绘制指定技术内容。安装路径请以本地版本实际支持为准。

建议先在独立会话测试单张图，不叠加旧项目绘图模板。示例只供学习，不要求复刻。此包未在本地 Codex 中执行效果测试。

## 内容
- SKILL.md：入口与工作方式
- references/：设计指南、视觉组件、色彩体系、视觉验收
- assets/：可编辑 SVG 组件与色板参考，以及此前完整 Steering 案例和预览

不需要安装额外运行时依赖；实际渲染使用环境中可用的工具。
