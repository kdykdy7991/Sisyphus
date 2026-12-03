{"id":"q-interview-189","title":"当子 Agent 扩展到 20～50 个时，如何设计可扩展的路由机制？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第四批面经整理：当子 Agent 扩展到 20～50 个时，如何设计可扩展的路由机制？","tags":["Agent","多 Agent"],"related":[],"stage":"方案改进","status":"initial","updatedAt":"2026-12-03T05:45:23.000Z","source":"用户提供的第四批面经审核稿"}

## 参考回答

当子 Agent 数量增多时，我不会直接把所有 Agent 的说明放进一个越来越长的 Prompt，也不会默认建立多层 LLM 分类树。先设计统一能力注册中心，记录每个 Agent 的职责、输入输出契约、适用与排除范围、权限、成本和版本。

路由分两段：第一段通过业务规则、授权过滤和语义检索召回少量候选，第二段使用分类器或 LLM 在候选中选择，也允许拒判、澄清或多标签并行。显式业务字段已明确时直接路由，不消耗 LLM 调用。如果需要分层路由，应保留跨分支候选和回退机制，避免第一层分类错误后永远无法访问正确 Agent。

选择结果由 Runtime 校验，路由器不具备提升权限的能力。实际评测应观察候选 Recall@k、最终路由准确率、端到端任务成功率、拒判率、延迟和成本，并与单 Agent 加工具、全量分类等基线比较，确认增加路由复杂度真正带来收益。

## 深入理解

### 3.1 先判断 50 个 Agent 是否合理

很多所谓子 Agent 只是不同工具或知识库。若同一执行流程只替换业务文档与参数，使用一个通用 Agent 加领域 Skill、动态检索和工具路由更简单；只有独立上下文、不同权限、独立执行目标或专业处理流程具有价值时，才拆成子 Agent。

### 3.2 两阶段路由具体怎样实现？

![规则过滤、候选召回、精排、执行与回退](/media/batch04-router-two-stage.svg)

注册中心中的每条能力描述需要可检索、可验证，避免仅用名字区分。

```json
{
  "agent_id": "network_diag",
  "domain": "device_ops",
  "description": "检查设备链路、连接和网络传输异常",
  "examples": ["设备在线但数据无法上传"],
  "exclusions": ["UPS 供电故障"],
  "required_inputs": ["station_id"],
  "allowed_tools": ["query_network"],
  "version": 2
}
```

路由入口取得真实调用主体与允许能力列表。如果已知业务类型或显式指定合法 Agent，直接选择；否则按授权过滤索引，使用 BM25 + 向量相似度或专用轻量分类器召回候选。模型只看到少量候选的描述与相关示例，输出 ID、选择理由、待确认字段。可按经过校准的分数或业务歧义条件控制拒判，不依赖模型自报的百分比。

```python
def route(request, principal):
    allowed = registry.authorized_agents(principal)
    explicit = match_business_rule(request, allowed)
    if explicit:
        return validate_and_dispatch(explicit, request, principal)
    candidates = retrieve(request.text, filter_ids=allowed, k=5)
    result = select_from_candidates(request, candidates)  # 受约束输出
    if result.needs_clarification:
        return ask_for_missing_fields(result)
    if not result.accepted:
        return bounded_fallback(request, allowed)
    return validate_and_dispatch(result.agent_ids, request, principal)
```

`k=5` 仅示意；可根据离线数据调整。召回服务需在检索前限制授权范围，而不是先把未经授权的描述送给模型。若跨多个领域，返回多个可并行子任务并聚合证据，不强制单分类。新增 Agent 只需按契约注册、构建索引、补路由评测集和灰度，尽量不修改整个主 Agent Prompt。

### 3.3 分层路由如何避免错误传播？

![硬分层与可回退候选路由对比](/media/batch04-router-error.svg)

对于必须先选行业、再选部门、再选专家的硬路由，假设每层在前序正确时准确率均为 95%，且必须三层均正确、无回退，则最终正确率为 0.95³ ≈ 85.7%。这是条件概率的示例，不是实测。第一层如果错误，后续再准确也无法弥补。

可使用全局候选检索或 Top-2 分支保留、允许子 Agent 返回 OUT_OF_SCOPE 并携带缺失条件，让上层重新路由；对低置信样本扩展候选。回退应设最大次数、已访问 Agent 集合和预算，避免 Agent 之间反复踢皮球。业务强约束不允许被语义回退绕过。

### 3.4 如何降低延迟和成本？

| 策略 | 适合情况 | 代价 |
|---|---|---|
| 确定性直达 | 工单有标准业务类型 | 覆盖不了开放输入 |
| 小模型分类 | 标签稳定、有训练数据 | 新能力需要重新评估 |
| 候选检索 + LLM 选择 | 能力多、描述清晰 | 召回失败会限制正确选择 |
| 层级路由 | 行业边界真实且稳定 | 多次推理、误差累积 |
| 并行多路 | 查询确实横跨多个领域 | token、协调和结果合并成本 |

示例：50 个 Agent 描述平均 120 tokens，直接全量路由约 6000 tokens 的描述；召回 5 个约 600 tokens，描述部分减少 90%，但整体 prompt、embedding、精排和后续任务成本不能据此推算成下降 90%。使用实际 trace 测量路由阶段和端到端 P50/P95、tokens/成功任务。缓存路由结果需绑定租户权限、注册中心版本和请求特征，不能仅按文本全局缓存。

### 3.5 如何评测？

构造包含易混淆领域、跨领域、多意图、无对应能力、歧义、权限不足和新注册能力的标注集。分别统计：候选 Recall@k（正确 Agent 是否被召回）、条件选择准确率（正确候选存在时是否选对）、整体路由准确率、多标签 precision/recall、拒判覆盖率、端到端任务成功率、路由 p95 和成本。用同一输入比较全量 LLM、分层、检索+精排、小模型等基线。路由准确不代表最终任务成功，必须检查子 Agent 执行结果。

## 可能追问

**分类准确率不好，怎么定位？** 先看正确能力是否在候选中。没有则修召回、描述、标签或索引；有但选错则修排序、排除规则、训练数据或澄清机制。

**Router 与你的平台 Router 是一个概念吗？** 不同。本人的 Router 是任务 API、授权和执行调度边界；这里的 Router 指语义能力选择。后者可作为业务编排模块接在前者内部，不应混淆。

**每次都需要多个 Agent 吗？** 不需要，单 Agent 和工具基线应始终保留。用质量增益覆盖新增调用成本、复杂度和权限管理成本，才值得拆分。

## 参考来源
- [LangChain Multi-agent Router](https://docs.langchain.com/oss/python/langchain/multi-agent/router)
- [LangGraph Graph API: Send and Command](https://docs.langchain.com/oss/python/langgraph/graph-api)
