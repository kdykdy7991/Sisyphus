{"id":"q-agent-infinite-loop","title":"Agent 执行过程中出现死循环，如何解决和避免？","type":"question","category":"Agent 工程","date":"2026-12-23","updatedAt":"2026-12-23T09:52:25.000Z","summary":"从循环检测、异常处理、执行预算三个层面处理 Agent 死循环：相同工具相同参数连续 3 次无新信息即拦截并引导调整策略；MCP 工具默认 60 秒超时且不自动重试，模型服务可恢复异常最多 3 次指数退避重试；Operation 层设 30 次工具调用上限与 30 分钟执行时限，用动态检测、运行时干预与硬性预算保障稳定性。","tags":["Agent Harness","死循环","循环检测","执行预算","超时重试"],"related":["record-company-a-1","q-agent-fault-triage","q-agent-loop-stop","q-tool-failure-policy","q-agent-harness-runtime-architecture","q-agent-completion-vs-usability","q-harness-tool-permissions","q-agent-model-service-failure"],"stage":"个人项目","status":"initial","source":"用户提供的某公司 A 一面整理问答","factStatus":"三层阈值（连续 3 次拦截、MCP 60 秒超时不重试、模型异常最多 3 次指数退避、Operation 30 次调用与 30 分钟时限）来自用户口述；通用循环检测原理见 q-agent-loop-stop"}

## 考察意图

这是一道工程实践题，面试官关注 Agent 陷入重复或无效调用时的分层治理思路。回答宜按「循环检测 → 异常处理 → 执行预算」三个层面展开，体现从动态检测尽早发现无效循环、通过运行时干预尝试恢复任务、最后用硬性预算兜底保障系统稳定性的递进设计。

## 参考回答

我主要从三个层面处理 Agent 的死循环问题：

- **循环检测：** 通过工具名称、参数和返回结果识别重复及无效调用。当相同工具、相同参数连续调用达到 3 次且没有获得新的有效信息时，拦截后续调用，引导模型调整执行策略。
- **异常处理：** MCP 工具默认超时为 60 秒，超时后不自动重试；对于模型服务的可恢复异常，最多进行 3 次指数退避重试。
- **执行预算：** 在 Operation 层设置 30 次工具调用上限和 30 分钟执行时限。调用次数耗尽后，引导模型基于已有证据生成结果；执行超时则强制终止。

整体思路是通过动态检测尽早发现无效循环，通过运行时干预尝试恢复任务，最后通过硬性预算保障系统的稳定性。
