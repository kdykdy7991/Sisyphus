{"id":"q-interview-113-2","title":"RAG 如何进行查询改写，处理多轮对话和复杂检索需求？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：RAG 如何进行查询改写，处理多轮对话和复杂检索需求？","tags":["RAG"],"related":["rag-retrieval-methods","rag-end-to-end","rag-agentic-and-graph"],"stage":"实现机制","status":"initial","updatedAt":"2026-12-05T09:54:04.328Z","source":"用户提供的第九批面经审核稿；RAG专题最终接入包_20261205.zip"}

## 参考回答
用户问题常包含指代、省略、口语或多个子问题，直接做向量化可能召回错误。我会根据任务需要把对话中的已确认实体、时间和约束转换成独立查询，并保留原始查询和必须匹配的关键字段。简单问题直接检索，只有存在上下文依赖或检索不足时才改写。复杂问题可以拆成几个子查询并行检索，然后融合排序、去重和组装证据。

改写不能替用户猜测信息；例如错误码、设备型号、时间范围必须被保留或从可信上下文确定。对缺失关键实体的高风险场景应澄清。改写结果用结构化 schema 校验，检索过滤由程序执行。评估时比较原始查询、改写查询及两者联合召回，统计 Recall、语义漂移率和额外延迟。

## 深入理解
![多轮查询改写与检索融合](/media/batch09-query-rewrite.svg)

### 3.1 四种方法与边界
| 方法 | 示例 | 适用场景 |
|---|---|---|
| 独立查询改写 | “那怎么恢复？”→“ST001 E17 告警恢复条件” | 指代和省略 |
| 词项扩展 | “掉线”扩展到“通信中断/链路断开” | 术语差异；精确词保留 |
| Multi-query / 分解 | 分别查供电异常、通信告警、恢复条件 | 多证据问题；控制预算 |
| HyDE | 生成一个可能的相关文档表述，再编码检索 | 语义鸿沟；假设文档不是证据 |

例如用户说“这台接收机还需要重启吗”，前一轮明确的是 ST001、E17。重写可加入 ST001 和 E17，但不能自己添加“供电已恢复”。实体过滤以元数据为准，改写只是检索表达，不改变授权。

### 3.2 实现方案
```json
{
  "original_query": "那怎么恢复？",
  "standalone_query": "ST001 E17 告警恢复条件",
  "must_terms": ["E17"],
  "entity_ids": ["ST001"],
  "subqueries": ["E17 恢复条件", "E17 排查步骤"],
  "unresolved": []
}
```
```python
plan = rewrite_if_needed(user_input, confirmed_history)
assert_preserve_literals(plan, protected_literals)
if plan.unresolved_critical: return ask_user(plan)
queries = unique([user_input, plan.standalone_query, *plan.subqueries])[:3]
results = parallel_search(queries, filters=authorized_filters)
return fuse_with_query_weights(results)
```
实际 `assert_preserve_literals` 检查业务定义的错误码/型号/数字与规范化别名；不能仅靠字符串比较处理时间和单位。多条查询会放大某些检索器的贡献，融合前需定义各路权重和候选总预算。若重写服务失败，可以退回原始查询；若必须解析实体才能安全检索，则应阻塞该分支。

### 3.3 评测
构造有省略、同义词、时区、型号干扰和跨文档问题的测试集；对同一问题比较 A 原始、B 改写、C 联合召回，统计金标证据 Recall@K 与错误实体命中率。查询改写延迟、搜索扇出量和最终正确率一起看。对错误改写保留原始 query 以便调试，不将生成出的假设文本作为引用。

## 项目实践
现有告警研判可直接使用工单中的设备标识与告警码作为检索条件；上述查询改写器是可选优化设计，不要求把所有查询交给 LLM。已有 RAG 混合检索可复用为各子查询的底层检索器。

## 可能追问
- **改写成完整句就好吗？** 不一定，关键词检索常需要简洁术语；语义检索与 BM25 可使用不同表达。
- **如何避免多个改写产生重复结果？** 按 Chunk ID 合并，并限制每路 K；重复来源不等于多份独立证据。
- **什么时候直接执行结构化查询？** 明确设备 ID、时间范围和状态字段时，可直接数据库/API 查询，不必通过语义检索。

## 参考来源
- [Azure RAG 信息检索：查询策略、融合与重排](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval)
- [Azure Semantic Ranking：查询改写](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)

## 专题补充 · Query Rewrite、Query Expansion 和 Query Decomposition 分别解决什么问题？

**技术标签**：RAG、Query Processing、Agentic RAG\
**题型标签**：概念辨析、技术选型

**关联知识**：K123、K127、K128、K133

> 来源说明：第三批本地问答 Q02；按原始问法保留。

### Q：Query Rewrite、Query Expansion 和 Query Decomposition 分别解决什么问题？

### 一、考察知识点

-   查询改写、查询扩展和查询分解的目标。
-   HyDE 与普通 Query Rewrite 的区别。
-   Query Routing 与工具选择。
-   不同策略的代价和适用条件。

### 二、推荐面试回答

这几个策略都是检索前处理，但解决的问题不同：

1.  Query Rewrite 是把用户原始问题改写得更明确，尤其是补全上下文、指代和口语表达。
2.  Query Expansion 是补充同义词、缩写和领域术语，扩大召回覆盖。
3.  Query Decomposition 是把一个复杂问题拆成多个子问题，分别检索后再整合。
4.  HyDE 是先生成假设性文档，再用它辅助向量检索；假设文本不是最终答案证据。
5.  Query Routing 是根据问题选择知识库或检索工具。

我不会对每个问题都执行这些步骤，而是先判断 Query 的问题类型，再选择必要的策略。

### 三、深入理解与实现

例如用户说"它为什么会掉线"，如果上下文已经明确讨论设备 A，可以 Rewrite 为"设备 A 的通信链路中断有哪些常见原因"。如果文档中使用"链路保持失败"，而用户说"掉线"，可以 Expansion 增加同义术语。

如果用户问"比较两个版本的鉴权差异，并说明对长任务恢复的影响"，就需要 Decomposition，把版本 A、版本 B、差异点和恢复影响拆开检索。

### 四、延伸追问

**追问 1：Query Expansion 越多越好吗？**

不是。扩展词过多会带来噪声，应该结合领域词典和召回评测控制范围。

**追问 2：HyDE 生成的内容能直接作为证据吗？**

不能。它只是帮助找到真实文档的检索线索，答案必须基于实际召回的可信证据。

**追问 3：分解后的子问题应该并行还是串行？**

彼此独立时可以并行；后续问题依赖前一轮结果时适合迭代检索。

**状态**：已整理；问题与回答按原始资料整理，不代表本人项目已实现其中所有候选组件。

## 关联专题资料

- [第二章｜数据特征与检索技术谱系](#/doc/rag-retrieval-methods)
- [第三章｜传统 RAG 工程实现](#/doc/rag-end-to-end)
- [第五章｜Agentic RAG 与 GraphRAG：让检索具备动态决策能力](#/doc/rag-agentic-and-graph)
