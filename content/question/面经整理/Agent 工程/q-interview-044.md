{"id":"q-interview-044","title":"自动 Bug 修复平台的主控 Agent 如何执行 ReAct 循环？是否使用多个子 Agent？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"面经整理待审，见 1 份面经。","tags":["Agent","多 Agent","ReAct","自动修复"],"related":[],"stage":"实现机制","status":"initial","followups":["q-interview-044-1","q-interview-044-2","q-interview-044-3","q-interview-044-4"]}

## 题目信息

- 问题类型：实现机制
- 出现频次：1 份面经，1 处原问

## 考察意图

待编写

## 参考回答

待编写

## 深入理解

待编写

## 项目实践

待编写

## 可能追问

- [在主控 ReAct Agent 中，把修复或验证子 Agent 当作 Tool 调用，与调用普通 Tool 有什么区别？](#/doc/q-interview-044-1)（`03_字节一面.md:257`，原条目 `044-1`）
- [主控 Agent 什么时候应委派给子 Agent，什么时候自己执行即可？请举例。](#/doc/q-interview-044-2)（`03_字节一面.md:265`，原条目 `044-2`）
- [Bug 修复的验证子 Agent 何时运行，是每步验证还是修复结束后集中验证？](#/doc/q-interview-044-3)（`03_字节一面.md:269`，原条目 `044-3`）
- [主 Agent 如何判断何时启动验证？引入验证子 Agent 的主要目标是什么？](#/doc/q-interview-044-4)（`03_字节一面.md:273`，原条目 `044-4`）

## 来源

- `03_字节一面.md:253`，原条目 `044`。

  > 第四层的核心 Agent 是怎么运行的？你说它是一个 ReAct Loop，那它是多子 Agent 方案吗？
