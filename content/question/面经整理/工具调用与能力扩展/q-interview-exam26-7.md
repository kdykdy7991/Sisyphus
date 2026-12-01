{"id":"q-interview-exam26-7","title":"根据 OpenAPI 文档生成 API 测试用例的任务中，Agent 如何选择 Skill 并加载对应的执行指令？","type":"question","category":"工具调用与能力扩展","date":"2026-12-01","summary":"面经整理待审，见 1 份面经。","tags":["Agent","工具调用","Skill","测试"],"related":[],"stage":"实现机制","status":"initial"}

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

## 来源

- `26_英伟达Agent测试开发.md:45–55`，原条目 `exam26-7`。笔试回忆版，原资料注明有 AI 辅助还原。

  > 7. Skill 选择与指令加载
  >
  > 一个 Agent 可以使用以下三个可复用的 Skill：
  >
  > - api-test-design：根据服务接口契约设计 API 测试用例。
  > - incident-analysis：调查线上故障。
  > - release-notes：汇总变更并生成版本发布说明。
  >
  > 用户要求根据一份 OpenAPI 文档生成 API 测试用例。
  >
  > Agent 应当如何选择 Skill，并加载相应的执行指令？
