{"id": "q-ctx-recent-span", "title": "追问：保留最近多少原文才够？为什么不能只按 token 数切？", "type": "question", "category": "项目答辩", "date": "2026-12-01", "summary": "局部折叠的保留窗口与切点合法性追问。", "tags": ["Folding", "切点", "追问"], "related": ["q-ctx-folding", "ctx-compaction"], "track": "agent-context", "stage": "异常与边界", "status": "needs-research", "project": "router-agent", "source": "基于 q-ctx-folding 的反向推演；原始技术知识库 K259", "factStatus": "设计假设", "parent": "q-ctx-folding", "followups": []}

## 参考回答

我不会给一个固定数字。保留窗口的作用是为下一轮推理提供直接可用的上下文，但“够不够”取决于当前任务做到哪一步，而不是一个 token 阈值。

切点首先要合法：tool call 和 tool result 是一组，不能把 `toolResult` 当切点，否则模型会看到没有请求的结果。其次要连续：如果切点落在一轮任务中间，前半段要单独摘要，否则后半段缺上下文接不上。最后要按信息价值调整——当前活动任务的细节、用户最近新增的约束、尚未完成的工具调用都要留在保留区，哪怕它们不在这段 token 预算的最近位置。

开源实现里有“保留最近约两万 token”这样的可配置默认值，但那是实现细节，不是业务建议。真正决定保留多少的，是在自己的任务集上测出来的证据定位成功率和任务完成率。

## 证据边界

与主问题共享同一项目口径边界。此处不声称本项目已有确定的保留窗口配置。
