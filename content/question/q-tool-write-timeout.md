{"id": "q-tool-write-timeout", "title": "创建工单的工具超时了，怎样判断能否重试？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "从结果未知出发，判断幂等窗口、状态查询与人工核对。", "tags": ["Agent", "工具调用"], "related": ["tool-retry-safety", "q-agent-task-recovery"], "stage": "异常与边界", "status": "initial", "source": "原问答 Q034、技术知识库 K075/K233", "factStatus": "通用原理", "parent": "q-tool-failure-policy", "followups": ["q-tool-replay-test"]}

## 参考回答

超时只能证明我没收到响应。最危险的情况是工单已经创建，但工单号没返回。我会先确认下游是否支持幂等。如果首次请求已经带了持久化的业务键，且仍在去重窗口内，就用同一键、同样的请求重试，并拿回原工单号或者查询原操作状态。

如果首次调用没有幂等契约，就先用业务关联号查状态。查不到时还要考虑请求在途或查询有延迟。无法确认就把这一步标成结果未知并交人工核对，避免再建一张。这里的工单写入是教学情境。
