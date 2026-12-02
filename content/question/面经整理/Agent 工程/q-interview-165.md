{"id":"q-interview-165","title":"什么场景值得使用多 Agent，而不是单 Agent？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"比较单 Agent、确定性编排与多 Agent 的收益和代价。","tags":["Agent","多 Agent"],"related":["agent-architecture-selection"],"stage":"个人项目","status":"initial","parent":"q-interview-198","followups":["q-interview-374-1"],"source":"本地原稿 Q050、Q170；K043–K050、K198","factStatus":"通用原理；项目实践为验证方案"}

## 题目信息

- 问题类型：个人项目
- 出现频次：3 份面经，3 处原问

## 考察意图

判断新增 Agent 是否来自任务可拆分性、职责和权限差异。

## 参考回答

我会先用单 Agent 加工具做基线。检索、数据清洗等步骤路径固定时，可用确定性并行编排。子任务确实能独立验收、需要不同权限或能减少上下文冲突时，再考虑多个 Agent，并给每个角色明确责任、输入和终态。

## 深入理解

多个 Agent 都要反复读取同一证据时，并行可能换来更多成本和更慢的合并。

## 项目实践

在同一组任务比较成功率、调用数、P95 时延和交接漏项。见[架构选型](#/doc/agent-architecture-selection)。

## 可能追问

- [选择多 Agent 时，你如何考虑增加的协作或调用成本？](#/doc/q-interview-374-1)（`26_英伟达Agent测试开发.md:297`，原条目 `374-1`）

## 来源

- `13_字节跳动豆包.md:244`，原条目 `165`。

  > 你认为多Agent系统和单Agent系统最大的区别是什么？彼此有什么优势？

- `17_阿里夸克千问.md:170`，原条目 `198-4`。该出处的上级提问为 [如果重新设计日历的时空冲突检测，还应补齐哪些能力？](#/doc/q-interview-198)。

  > 那什么时候用多Agent去做，什么时候用一个Agent去完成？举具体例子说明。

- `26_英伟达Agent测试开发.md:279`，原条目 `373`。

  > 你觉得什么情况下值得使用多 Agent？（00:17:53）
