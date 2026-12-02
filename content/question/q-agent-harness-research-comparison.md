{"id":"q-agent-harness-research-comparison","title":"怎么比较 Pi、Hermes、Claude Code 和 DeepSeek Harness？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用可复现的产品能力与实际任务来比较运行框架和持久化。","tags":[],"related":["agent-framework-evaluation","spec-driven-agent-work"],"stage":"技术对比","status":"initial","source":"本地技术与面试问答原稿 Q110、Q157、Q158、Q161、Q208、Q209；K241–K246、K253–K291、K298","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

先明确比较的是 SDK/可嵌入运行时、交互产品，还是可自托管平台。Pi 的公开资料适合研究会话压缩与扩展；Hermes 公开说明涵盖跨会话记忆及可按需加载的技能，这类学习体现为记忆和工作方法沉淀，不能据此推断模型权重改变。Claude Code 可作为产品层的上下文、权限与子代理参考；DeepSeek Harness 提供插件装配案例。商业工具的对照也应给出所用入口和版本，例如 Codex 的公开产品说明以独立线程和工作树组织任务。

这些资料支持一个判断：可持续使用的 Agent 要有状态、权限、验收与迁移策略。几款产品或个别实验不能证明整个行业已经实现递归自改进。要评估成熟度，应检查自动改了什么、如何在独立数据上验证、谁批准上线、失败时怎样回滚。以同一工作任务对照恢复、证据保留和工具成本，公开调研与本人实际使用记录分开陈述。

2026-12-02 的资料快照：[Pi](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/compaction.md)、[Hermes](https://hermes-agent.nousresearch.com/ai-agent-platform)、[Claude Code](https://code.claude.com/docs/en/how-claude-code-works)、[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md)、[Codex 产品说明](https://openai.com/index/introducing-the-codex-app/)。

延伸阅读：[配套资料](#/doc/agent-framework-evaluation)、[配套资料](#/doc/spec-driven-agent-work)。
