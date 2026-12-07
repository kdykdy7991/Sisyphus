{"id":"q-llm-function-calling","title":"大模型的 Function Calling 能力是如何训练出来的？模型真的在执行函数吗？","type":"question","related":["k-llm-architecture-training"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-function-calling.md","summary":"区分模型能力、输出格式约束、工具执行与反馈。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

区分模型能力、输出格式约束、工具执行与反馈。

## 参考回答

模型本身并没有直接执行函数。预训练提供语言、代码与结构表示基础，工具轨迹 SFT 可以教模型何时调用、选择什么工具、如何填参数和利用结果，偏好优化或 RL 还能改善实际任务完成率。推理时模型只生成工具请求，服务解析为 tool_calls，Agent 校验参数和权限后执行工具，再将真实结果返回给模型。具体闭源模型用什么训练流程，没有公开证据就不能断言。

## 深入实现

工具定义和消息需要经模型对应的 chat template 序列化。模型输出可能是 JSON 或专用标记，parser 将其解析为 API 字段。Toolformer 是公开的自监督工具学习案例；它通过候选调用是否改善后续预测来筛选训练样本，并非所有模型都采用同样方法。Grammar constrained decoding 属于运行时约束，不是训练。

## 追问

**模型输出合法 JSON 但调用结果不正确怎么排查？**

先核对工具选择与参数语义，再核对模板、解析器、调用 ID 和工具执行状态。合法 JSON 只代表结构满足约束，不代表业务参数正确或执行成功；需要服务端校验与权限控制。

## 关联专题资料

[大模型架构与训练机制](#/doc/k-llm-architecture-training)（第 5.1–5.3 节）。
