{"id":"q-steer-commentary","title":"Agent 已经回答了用户的追问，执行循环该不该结束？","type":"question","category":"Agent 工程","date":"2026-12-30","summary":"区分助手消息完成、一次模型响应完成和整个任务完成。","tags":["Agent Harness","Steering","Commentary","Agent Loop"],"related":["codex-steering","q-codex-steering-followup"],"stage":"实现机制","status":"verified","source":"Codex 0.180.0 源码、历史运行记录与本地回环实验，证据和版本见关联专题。","factStatus":"实验使用真实客户端与模拟模型服务，协议能力取决于服务端和版本。","updatedAt":"2026-12-30T02:22:55.279Z"}

## 参考回答

我会把消息展示和任务结束分开。一次模型响应可以先输出一条阶段性消息，再给出工具调用。前端收到消息就能显示，运行时还要继续读取后面的输出项。工具有了结果，再交给模型决定下一步。

Codex 用 `phase` 标明助手消息所处的阶段。工作中的简答可以是 `commentary`，推理项和工具调用各有独立类型。即使出现 `final_answer`，关轮前也要检查是否还有待处理输入或必须继续的工作。

## 怎样判断解说是否来自单独一次请求？

看模型请求和响应标识、输出项顺序与结算事件，不能只看界面分成几个气泡。历史案例里解说完成 6 毫秒后新调用项开始，两者之间没有第二次采样或结算，强烈支持来自同一次响应。

[查看完整案例与源码](#/doc/codex-steering)
