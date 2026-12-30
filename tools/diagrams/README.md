# 技术图形试绘与验收

适用于本站技术文章中的静态 SVG。先读原版指令，再看项目补充。新题材不必照搬 Steering 的配色和构图。

## 原版插件

[OpenAI 上游目录](https://github.com/openai/plugins/tree/main/plugins/build-web-data-visualization) · [插件清单](vendor/build-web-data-visualization/.codex-plugin/plugin.json) · 0.1.21 · 清单声明 MIT。完整拷贝自本机 Codex 插件 Git 缓存的 33bd9529725fcee78c9e51fcbaa93cd963c3a47b，目录树 bc053f29725f02c887a5a905a39824a41fb6a19b。共 18 个 Skill，164 个文件。远端主线清单版本相同，未对远端主线逐文件校验。由根目录 AGENTS.md 引导读取，未全局安装。更新时整体替换 vendor 下的插件目录，复核上游来源、版本与目录树后再更新校验值，避免覆盖项目补充。

| 任务 | 必读原文 | 本次直接使用的参考 |
|---|---|---|
| 确定读者要判断什么 | [visualization-strategy-and-critique](vendor/build-web-data-visualization/skills/visualization-strategy-and-critique/SKILL.md) | [critique-lenses](vendor/build-web-data-visualization/skills/visualization-strategy-and-critique/references/critique-lenses.md) |
| 时序、层级与状态 | [uml-and-software-architecture-visualization](vendor/build-web-data-visualization/skills/uml-and-software-architecture-visualization/SKILL.md) | [quality-accessibility-export-testing](vendor/build-web-data-visualization/skills/uml-and-software-architecture-visualization/references/quality-accessibility-export-testing.md) |
| 连线与排布 | [node-link-and-diagram-layout](vendor/build-web-data-visualization/skills/node-link-and-diagram-layout/SKILL.md) | [routing-overlap-and-quality](vendor/build-web-data-visualization/skills/node-link-and-diagram-layout/references/routing-overlap-and-quality.md) |
| 数值映射与自定义 SVG | [d3-data-visualization](vendor/build-web-data-visualization/skills/d3-data-visualization/SKILL.md) | [svg-polish-and-crispness](vendor/build-web-data-visualization/skills/d3-data-visualization/references/svg-polish-and-crispness.md) |
| 导出与回归 | [testing-data-visualizations](vendor/build-web-data-visualization/skills/testing-data-visualizations/SKILL.md) | [visual-regression-and-image-testing](vendor/build-web-data-visualization/skills/testing-data-visualizations/references/visual-regression-and-image-testing.md) |

按原文继续读取相关引用，尤其是 [移动端](vendor/build-web-data-visualization/references/foundations/mobile-first-responsive-visualization.md) 和 [视觉设计流程](vendor/build-web-data-visualization/references/foundations/meaning-preserving-visual-design-workflow.md)。本次是用户指定文稿与已有参考构图的精确图解试验，未做新概念图审批，未获准用于正式页面。

## Steering 实测与增量规则

| 维度 | 观察与取舍 | 下次验收 |
|---|---|---|
| 技术表达 | 参考图用堆叠突出历史总量，现稿逐项对照更容易追溯。保留两列和总数，独立标出丢弃项。 | 先写出图要回答的问题，核对图注中的左右、顺序、条件和证据类型。读者能区分确认和终态、等待和重新执行。 |
| 视觉设计 | 参考稿把 R3 放大，现稿的并列框弱化了焦点。试绘仅放大 R3。 | 用面积、位置或明暗突出唯一主关系。圆角用于外框和分组，比例区间保留精确端点。 |
| 布局 | 初版双路汇合易被读成同步等待。改成两路分别指向旧响应收尾与取正文。 | 手指沿线检查箭头、线型、标签和连接目标。正文走实线，通知走虚线，避免依赖颜色。 |
| 文字 | 首轮 640 宽时间线的 11–13 px 字缩到 360 宽仅 6.2–7.3 px。 | 按实际图宽折算。本组最小 21.5 × 360 / 640 ≈ 12.1 px。空间不足优先删重复文案、分图或重排。更窄屏需另验。 |
| 风格 | 参考稿构图多样，逐张套统一框图会丢掉层级。 | 同篇统一标题、边距和字族。本组浅底讲结构，深底用于时序和计时。协议名、实验标签和真实会话分开。 |
| 渲染 | 45 ms 在局部轴上只有约 5 px。段内文字放不下。 | 保留真实比例，外置编号，注明各段起止。实际查看小图、正文尺寸和放大图，测试失败先修图。 |

首轮只对时间线做了默认字号试验。其余六张直接采用参考构图并迭代。此对照用于发现问题，不能单独证明某项 Skill 带来的质量提升。官方指令提供方法，七张图的构图、数据绑定和导出代码由项目实现。

## 从仓库根目录复测

需要 Node、项目依赖中的 d3-scale、本机 Python 3 的 PyGObject、librsvg 和中文字体。原始对照来自本机 private/Codex-Steering-图解版.zip，缺失时对照页标明空缺。试绘不写入 public。

```sh
/usr/bin/python3 tools/diagrams/review.py
```

打开 local-test/steering/comparison.html。此命令校验插件树、文章图片顺序、五个请求及关键记录，生成首轮时间线和七张试绘，检查试绘文字 ID、折算字号、墨迹边界与文字相交，导出 360、640、1280 宽 PNG。时间轴由 d3-scale 映射，五段请求取自正文，其他说明与事件为本案例人工维护的测试数据。更新正文后仍须复核语义。

其他专题可调用 /usr/bin/python3 tools/diagrams/render.py 传入本地可信 SVG 路径，输出在同目录。使用 viewBox 和独立 text 元素，每段文字提供唯一 ID，未标 ID 的文字不做几何检测。自动检查无法发现所有线条穿字、文字超出局部卡片或方向错误。每次改图后逐张复看。

在具备 playwright-core 和对应 Chromium 的环境中运行 node tools/diagrams/browser.mjs，或传入其他可信 SVG 目录。脚本对内联文字测量，按 img 嵌入截图。另在实际阅读器核对正文宽度、明暗主题、灯箱和字体回退。本次环境禁止 Chromium 启动所需的系统调用，浏览器检查尚未通过实测。通过前保留为候选稿。
