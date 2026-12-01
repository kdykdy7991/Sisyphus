{"id": "q-ctx-folding", "title": "你们在什么条件下触发 Folding？怎么保证不折掉关键证据？", "type": "question", "category": "项目答辩", "date": "2026-12-01", "summary": "考察局部折叠的触发、切点、摘要结构与证据保护。", "tags": ["Folding", "触发水位", "证据保护", "实现机制"], "related": ["ctx-compaction", "q-ctx-methods", "q-ctx-prefix-fold", "q-ctx-async"], "track": "agent-context", "trackOrder": 6, "stage": "实现机制", "status": "needs-research", "project": "router-agent", "source": "既有题 Q120、项目专项 P5；原始技术知识库 K259", "factStatus": "既有资料项目口径/待核实", "followups": ["q-ctx-recent-span"]}

## 参考回答

触发上，我们是在轮次边界检查，而不是每来一个工具结果就算一次：一轮 Agent 结束、用户下一次发消息前各检查一遍。判断条件看模型可见 token 是否超过“窗口减预留”的水位；token 数优先取模型返回的真实 usage，拿不到时才退回字符估算。上下文溢出报错时不看水位，立即压缩并重试刚才失败的请求。

切点和保护是关键。保留最近一段原文，只压更早的部分；切点必须落在合法消息边界，assistant 的 tool call 与 tool result 不能拆开；如果一轮任务被切到一半，要把前半段单独摘要一次，让后半段接得上。摘要不是自由发挥，而是固定骨架：目标、约束、进度、关键决策、下一步、继续工作必需的数据与引用，并要求原样保留文件路径、函数名和报错信息。

证据保护靠两件事：摘要里只写事实和证据编号，原文留在会话外；需要细节时按编号回读。既有整理稿里用 PROGRESS / STALE 信号识别可折叠轨迹，STALE 只引用合法窗口内的卡片——这部分属于项目口径，我需要按实际实现再核对一次。

## 证据边界

**状态：初步回答，需要进一步研究。** 触发水位、保留窗口、PROGRESS / STALE 的定义来自既有项目整理稿与开源实现说明，属于待核实口径，不是本项目已验证配置。实际参数、是否有真实 A/B 结果尚未核对。
