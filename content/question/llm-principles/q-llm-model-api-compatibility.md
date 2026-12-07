{"id":"q-llm-model-api-compatibility","title":"为什么替换一个 OpenAI-compatible 模型后，Agent 仍可能无法正常工作？","type":"question","related":["k-llm-model-selection"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-model-api-compatibility.md","summary":"协议兼容与实际运行语义、迁移验收。","tags":["大语言模型"],"stage":"异常与边界","status":"initial"}

## 考察点

协议兼容与实际运行语义、迁移验收。

## 参考回答

接口兼容通常只表示能够接受类似的请求，不代表工具调用、消息角色、Chat Template、流式事件或结束原因都一致。我会做接口契约测试，再用真实多轮任务回归，固定版本和参数，检查模型生成到运行时执行的整个链路。

## 深入实现

覆盖 system/user/tool 消息转换、工具调用 ID 配对、流式参数拼接、并行调用、JSON Schema、截断和 finish reason、错误处理、上下文预算。对本地模型核实 tokenizer、模板、解析器和推理引擎版本。记录原始响应和规范化事件，区分模型漏调、解析失败、工具异常和 runtime 提前停止。

## 追问

**为什么相同模型量化后也需要测试？**

低精度和不同推理内核可能改变输出质量与边界行为，尤其是结构化输出、工具参数和复杂推理，性能也需重新测量。

**上线如何安全替换？**

回归集、影子测试（不触发真实副作用）、受控灰度、版本锁定、监控和回滚。

## 关联专题资料

[大模型选型与 Agent 工程应用](#/doc/k-llm-model-selection)（第 6 节）。
