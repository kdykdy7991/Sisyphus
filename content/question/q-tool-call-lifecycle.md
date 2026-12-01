{"id": "q-tool-call-lifecycle", "title": "模型发起一次 Function Calling 后，Agent 如何执行工具并得到最终答案？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "沿模型、运行时和工具服务解释完整调用闭环。", "tags": ["Agent", "工具调用"], "related": ["tool-call-lifecycle", "q-ctx-tools", "q-ctx-assembly"], "stage": "实现机制", "status": "initial", "source": "原问答 Q013、外部面经 13 第 161-5 题与 25 第 361 题", "factStatus": "通用原理", "followups": ["q-tool-call-correlation"]}

## 参考回答

我会以查掉线事件为例。第一轮把用户问题、当前状态和可用工具 Schema 发给模型，模型产出工具名和参数。运行时收到完整调用后，校验参数、检查调用者对目标设备的权限，再去执行本地函数或调远程服务。拿到结果后，把原来的工具调用和对应结果交回模型，模型基于真实证据判断是再查一轮还是输出结论。

典型的一次工具调用加一次总结是两轮模型请求。中间查询如果走远程 MCP，还会额外产生工具协议交互。整个循环受任务时限和调用预算约束，遇到截断、拒绝或关键工具故障时，需要根据状态退出或返回部分结果。
