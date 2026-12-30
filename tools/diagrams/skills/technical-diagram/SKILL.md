---
name: technical-diagram
description: Design, draw, review, and refine professional editable SVG technical diagrams for engineering documentation, architecture, agent systems, protocols, algorithms, data structures, timelines, and comparisons. Use when creating or improving technical illustrations, including layout, visual hierarchy, semantic color, and rendering quality.
---

# Technical Diagram

通过高质量可视化帮助读者理解信息、建立直觉、发现关系并降低认知成本。视觉设计应服务于信息表达，同时具备专业审美与完成度。

## 工作方式

1. 明确读者只看图应理解什么，确认技术事实、关系与证据边界。
2. 阅读 [设计指南](references/visualization-guidelines.md)，独立选择适合内容的构图。
3. 按需参考 [视觉组件](references/visual-primitives.md) 和 [色彩体系](references/color-system.md)。可查看 `assets/primitives.svg` 和 `assets/color-palette.svg` 的源码与渲染效果；它们是表达范例，不是布局模板。
4. 生成自包含、可编辑的 SVG，遵循用户指定的尺寸、语言和输出格式。默认不依赖外部资源或脚本。允许手写 SVG、程序化绘制或自动布局，不强制某种工具。
5. 按 [视觉验收](references/visual-review.md) 实际渲染、查看并按需修订。遵守用户规定的迭代预算；无法渲染时如实说明。

## 核心约束

- 画布默认使用单一、均匀的纯色，优先纯白（#FFFFFF）。可按阅读环境选择其他纯色。主动选用非白底时，简要说明理由。渐变、纹理、网格或分区底色仅在承担明确的信息表达功能时使用，并说明它们帮助读者理解什么。用户指定背景时遵循用户要求。组件可使用局部语义色，不将组件底色铺满画布。
- 技术准确优先；区分真实测量与示意，不虚构时间、比例或状态关系。
- 每张图独立设计，充分利用空间、形状、连线、分组和颜色表达含义，避免把正文转换成卡片墙。
- 组件、色板和示例均为可选参考，允许重新设计；不要为了使用组件而添加元素。
- 主要文字清晰，视觉层级自然，留白合理；不要将简洁等同于简陋。
- 实际渲染质量优先于源码通过检查；自动检查不能代替视觉审核。
- 交付时说明实际使用的工具、参考资料、渲染尺寸及未解决的问题。

示例：`assets/codex-steering.svg` 是完整技术图参考，附两种宽度的 PNG；其中技术事实来自该案例提供的背景，并非独立源码验证。
