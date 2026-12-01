{"id": "q-ctx-methods", "title": "滑动窗口、全量压缩、局部折叠、Rewind、Handoff 怎么选？", "type": "question", "category": "Agent 上下文工程", "date": "2026-12-01", "summary": "比较五种压缩与恢复手段的适用场景和代价。", "tags": ["Compaction", "Folding", "Handoff", "技术对比"], "related": ["ctx-compaction", "context", "q-ctx-folding", "q-ctx-handoff"], "track": "agent-context", "trackOrder": 5, "stage": "技术对比", "status": "initial", "project": "none", "source": "原始技术知识库 K191 推演", "factStatus": "通用原理", "followups": []}

## 参考回答

我不会把它们当成一条固定流水线，而是按“当前问题是什么”来选。

滑动窗口最简单便宜，适合短期对话，但早期任务约束会丢。全量 Compaction 能把长历史一下子降下来，代价是可能改掉靠前的稳定内容、丢细节，还会影响前缀缓存命中。局部 Folding 只折叠已完成或过时的轨迹，粒度细、能尽量保护稳定前缀，但需要可靠的证据引用和恢复机制。Rewind 是回到先前检查点、舍弃当前分支的模型可见轨迹，适合方向走错的场景；它不能自动撤销数据库写入或远程 API 调用。Context Reset 加 Handoff 是换新会话读取交接材料，能减少上下文污染，代价是隐性上下文丢失和重建成本。

所以我的选择逻辑是：只是短期变长就用窗口；需要大幅降长度但任务短、证据要求低可以用全量摘要；长任务、要保留证据链就优先局部折叠；方向错了用 Rewind；跨会话继续用 Handoff。实际项目里往往组合使用，但每种手段的触发条件和回退路径必须分别讲清楚。

## 证据边界

通用方法对照。开源客户端中的具体水位和命令行为以版本为准，不作为通用结论。
