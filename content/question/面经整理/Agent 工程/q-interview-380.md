{"id":"q-interview-380","title":"Agent 和 Harness 在功能上有什么区别？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"从模型决策与运行控制理解 Agent 和 Harness 的分工。","tags":["Agent","Harness"],"related":["agent-runtime-loop","agent-framework-evaluation"],"stage":"技术对比","status":"initial","source":"本地原稿 Q100、Q103、Q106–Q109；K020、K185–K188","factStatus":"通用原理；项目实践为验证方案"}

## 题目信息

- 问题类型：技术对比
- 出现频次：1 份面经，1 处原问

## 考察意图

区分任务决策、执行约束、状态恢复和结果验收。

## 参考回答

Agent 根据目标和观察提出下一步。Harness 把模型接到真实运行环境，组装上下文、提供工具、校验授权和参数、记状态、执行预算与终止规则，还要核对最终业务结果。提示词写任务协议，上下文提供当前证据，Harness 执行必须可靠的约束。

## 深入理解

例如候选模型可以提出写入，是否允许、是否已提交、超时后能否重试，应由运行时和下游服务判定。

## 项目实践

以一条长任务为样例，演示中断后从检查点继续，并验证禁止写入和终态检查。

## 来源

- `26_英伟达Agent测试开发.md:419`，原条目 `380`。

  > Agent 和 Harness 在功能上有什么区别？（00:34:57）
