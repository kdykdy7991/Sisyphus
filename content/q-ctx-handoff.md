{"id": "q-ctx-handoff", "title": "Operation 之间为什么要 Handoff？它和对话摘要有什么不同？", "type": "question", "category": "项目答辩", "date": "2026-12-01", "summary": "考察跨任务交接的内容、边界与代价。", "tags": ["Handoff", "长任务", "跨会话"], "related": ["ctx-memory", "ctx-compaction", "q-ctx-methods", "q-context"], "track": "agent-context", "trackOrder": 7, "stage": "核心原理", "status": "initial", "project": "router-agent", "source": "既有题 Q120、项目专项 P5；原始技术知识库 K190", "factStatus": "既有资料项目口径/待核实", "followups": []}

## 参考回答

Handoff 和摘要解决的是不同问题。摘要是对**同一段历史**做压缩，目标是让当前会话还能继续；Handoff 是把**一个任务阶段的有效结果**交给下一个阶段或新会话，目标是让接手方不用从头推理。

交接内容应该有明确边界：任务目标和硬约束、已验证的业务结果、当前状态与未完成工作、关键决策及原因、继续工作必需的数据与证据入口。它不应该是一份聊天记录复制，也不应该把模型当时的猜测当成结论传下去。既有整理稿里的做法是 Operation 完成后形成交接内容，替代满足条件的旧 assistant / tool 轨迹，并保留所有用户输入——这部分属于项目口径，需按实际实现核对。

代价也要讲清楚：隐性上下文会丢失，接手方需要重建项目约定和工具用法，交接材料本身也要维护。所以 Handoff 适合任务边界清晰、结果可结构化的场景；如果每个步骤都强依赖前面的隐式推理，硬切反而更贵。

## 证据边界

项目机制来自既有整理稿，属待核实口径；实际 Operation 划分、交接格式与效果未提供。
