{"id":"agent-framework-evaluation","title":"Agent 框架的源码阅读与选型方法","type":"knowledge","category":"Agent 工程","date":"2026-12-02","summary":"用会话、配置、扩展、取消和持久化的行为对比运行时。","tags":["框架选型","源码阅读","Harness"],"related":["agent-runtime-loop","agent-architecture-selection","agent-state-memory"]}

## 用同一组维度读不同实现

模型 SDK 主要处理请求、流式事件与工具消息；运行时负责状态推进、执行动作和错误恢复；Harness 进一步约束资源、权限、上下文与验证；平台增加租户、部署与持久服务。一个框架可能横跨多层，比较时限定场景和交付范围。

阅读 Pi、Hermes、Claude Code 与 DeepSeek Harness 的原稿时，可以沿着同一条链路记录证据：任务入口向哪里发事件、运行循环怎样组装上下文、工具如何接入和授权、会话如何落盘、取消后哪一层阻止提交、插件更新在何处生效。产品名和类名不是设计证据；版本与复现观察应随笔记保存。

## 权衡事件记录、插件与持久会话

追加事件便于审计、恢复或分支，但只有事件完整且 reducer 可重放时才能重建状态。再跑模型不保证重现文本和动作，带副作用的步骤也不能因历史播放而重新执行。插件适合可替换能力，任务身份、授权检查、核心状态推进和提交协议要保留清晰边界。如果加载一项扩展就隐式改变已运行任务的权限或模型，必须冻结 Run 的有效配置。

## 小实验比能力清单更有用

用同一小任务分别验证暂停与恢复、工具故障、换模型、超预算、取消与迟到结果。记录定制量、启动成本、工具兼容、Trace 可见性和迁移代价。版本相关的子代理拓扑、存储格式和热更新状态要从固定版本的源码、测试或文档确定。

## 持续 Agent 产品的观察维度

按触发、执行环境、身份授权、可追踪结果和跨任务状态比较。ChatGPT 的 dot 公开说明关注跨会话跟进；Manus Cue 的发布资料关注代理自身的通信与执行身份；Meta 的 Muse 介绍面向个人日常事务；Grok Bot 1.0 强调团队共享和主动跟进。这些设计可用于提出验证问题：用户离开后谁持有任务，授权如何撤回，结果如何验收。厂商演示不能作为可靠性或适用范围的对比证据。整理自 K241、K242，公开资料查阅于 2026-12-02：[dot](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)、[Manus 2.0](https://www.manus.im/cs/blog/introducing-manus-2-0)、[Meta Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)、[Grok Bot 1.0](https://grok.com/news/grok-bot-1-0)。

## 来源与边界

本地技术知识库 K061–K070、K253–K291、K298；原问答 Q025–Q030、Q110、Q186–Q195、Q204–Q209。本文吸收比较维度和验证方法，未逐框架核验内部实现与版本。
