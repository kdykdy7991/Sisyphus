{"id":"ref-ctx","title":"上下文管理相关面经摘录（他人经历）","type":"reference","category":"他人面经","date":"2026-12-01","summary":"从 26 份原始面经中提取与本专题相关的真实考点，保留来源性质。","tags":["外部面经","上下文压缩","来源说明"],"related":["q-context","q-ctx-handoff","q-agent-tool-granularity","q-ctx-prefix-fold","q-cache","q-agent-scaling-bottleneck"]}

## 来源与性质

以下题目摘自原始面经目录 `raw_result3/`，是**他人的面试经历与整理稿**，不是本人真实面试记录。题目中的项目描述、数字和“参考答案”只用于识别考点，不能写进本人的项目回答。原始截图映射见该目录 `_image_manifest.md`。

## 高价值问题摘录

| 来源 | 题目 | 考查角度 |
| --- | --- | --- |
| `raw_result3/01_一面.md` 问题 005 | 能详细讲讲你们怎么管理和压缩上下文吗？ | 长程任务压缩策略、触发时机、必须保留的约束 |
| `raw_result3/01_一面.md` 问题 006 | 任务跑这么久，怎么保证可靠性？加了哪些护栏？ | 无进展检测、调用上限、Token 预算、完成验收 |
| `raw_result3/17_阿里夸克千问.md` 问题 201 | 项目里怎么做提示词的压缩和裁剪？ | 静态精简、摘要压缩、静态前置以命中 KV 缓存 |
| `raw_result3/22_深圳边端智能研究院.md` 问题 298 | 为什么做成 Agent 而不是三个传统 feature？ | 自主性、状态、编排方式，含多轮压力质疑 |
| `raw_result3/26_英伟达Agent测试开发.md` 问题 375 | 任务超过单次上下文容量，怎么保留进度继续执行？ | 任务状态压缩、原文引用、按需取证 |
| `raw_result3/26_英伟达Agent测试开发.md` 问题 378 | 怎么把 Agent 记忆共享给同事？ | 长期记忆、会话交接、团队知识沉淀 |
| `raw_result3/26_英伟达Agent测试开发.md` 问题 379 | Prompt、MCP 和 Skill 的区别与协作？ | 概念边界与执行循环中的位置 |

## 已反哺到题库的考点

- 问题 005 / 375 → [q-ctx-handoff](q-ctx-handoff)、[q-ctx-folding](#/doc/q-context)
- 问题 298 系列 → [q-ctx-rewrite](#/doc/q-context)、[q-ctx-three-features](#/doc/q-agent-workflow-boundary)
- 问题 201 与缓存追问 → [KV Cache 与 Prefix Cache 的工作原理是什么？为什么只缓存 K 和 V？](#/doc/q-cache)
- 问题 379 → [如何设计工具粒度、描述、Schema，并管理大规模工具集合？](#/doc/q-agent-tool-granularity)

## 反面提醒

原始面经中含有“包装数据”“见人下菜”一类面试话术建议，以及若干项目口径数字。这些内容**不进入技术知识库，也不作为本人的答题策略**。新增面经时只提取问题和考查角度，项目事实仍归原来源。
