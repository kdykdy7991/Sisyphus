{"id":"q-interview-134","title":"Agent 的短期记忆和长期记忆如何设计与实现？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第四批面经整理：Agent 的短期记忆和长期记忆如何设计与实现？","tags":["Agent","LangGraph"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T06:26:05.000Z","source":"用户提供的第四批面经审核稿"}

## 参考回答

我把记忆划分为线程内状态和跨线程记忆。短期记忆负责当前任务连续性，包括对话历史、工具结果、已确认事实、待执行步骤，可以通过数据库或 Checkpointer 持久化，并在长上下文中使用裁剪、摘要、按需回读。长期记忆保存未来任务仍有价值的事实、偏好或经过验证的经验，按用户、租户或业务对象进行命名空间隔离。

长期记忆的核心不只是存储，而是选择什么值得记、如何判断新旧事实冲突、何时召回、怎样控制过时和隐私。我会将写入分为候选提取和受控提交：模型提取候选事实，程序校验来源、范围、权限和有效期，必要时用户确认，随后做增量更新；读取时先按作用域过滤，再结合关键词、向量相似度、时效和任务相关性选取少量记忆。

以 LangGraph 为例，Checkpointer 保存 thread_id 对应的图状态，Store 保存跨线程数据。Mem0 可以作为长期记忆能力的候选实现，但两者都不自动保证记忆正确。记忆不能替代权威业务系统，推断的偏好也不能覆盖用户当前明确指令。

## 深入理解

### 3.1 四类数据应该如何分开？

![短期状态、长期记忆与原始记录的关系](/media/batch04-memory-layers.svg)

| 数据 | 示例 | 存放与使用 |
|---|---|---|
| 当前任务状态 | 待确认设备、工具结果、下一节点 | 任务数据库/Checkpointer；恢复执行 |
| 原始交互历史 | 所有已提交 Turn、原始工具证据 | 持久化历史；审计与按需回读 |
| 长期记忆 | 用户确认偏好、设备反复发生的已核实问题 | 结构化存储和检索索引；跨任务使用 |
| 业务知识库 | SOP、设备手册、故障知识 | 版本化 RAG 文档；多人共享、授权检索 |

上下文是本次送给模型的 token 序列，记忆是可以跨次存取的信息。上下文压缩不是删除数据库历史；KV Cache 只是加速模型推理的中间计算结果，不是长期记忆。

### 3.2 LangGraph 如何落地？

```python
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore

checkpointer = InMemorySaver()
store = InMemoryStore()
# builder 是已定义节点和边的 StateGraph
# graph = builder.compile(checkpointer=checkpointer, store=store)

# 长期记忆作用域（身份应由服务端认证产生）
namespace = ("tenant_A", "user_17", "preferences")
store.put(namespace, "report_style", {
    "value": "先给结论，再列证据",
    "source": "explicit_user_confirmation"
})
item = store.get(namespace, "report_style")
```

此代码用于说明职责，InMemorySaver 和 InMemoryStore 都不适合进程重启后持久化。生产可使用持久化的 checkpointer/store 实现。支持语义检索的 Store 需配置 embedding/index；上面的精确键读取不依赖向量。thread_id 不能当作认证凭证，也不应由未经验证的用户 ID 直接访问其他线程。

### 3.3 长期记忆写入、更新、召回

![记忆写入和读取的闭环](/media/batch04-memory-lifecycle.svg)

用户表示「以后告警报告先给结论，再列证据」，可写入明确的报告格式偏好。一次临时要求「这次不要写证据」只影响当前任务，不自动覆盖长期偏好。建议记录如下字段：

```json
{
  "memory_id": "m_17",
  "scope": {"tenant": "A", "user": "17"},
  "key": "report_style",
  "value": "先结论后证据",
  "type": "preference",
  "source_ref": "turn_42",
  "source_kind": "explicit_user_confirmation",
  "version": 3,
  "updated_at": "2026-12-03T02:00:00Z",
  "valid_until": null,
  "status": "active"
}
```

写入流程：正常交互结束后或用户明确要求时，提取候选事实；判断它是临时上下文还是长期信息；禁止保存未经授权的秘密及未证实结论；以 scope + key 查询现有记忆并做版本化更新或拒绝。来源相互冲突时保留可追溯记录，当前明确确认优先于历史推断。异步写入应使用幂等事件 ID 和版本条件，避免旧候选覆盖新偏好。

读取流程：从本次目标提取查询，先依据用户和业务对象限定范围，再按相关度召回、按来源质量与时效重排，最后将少量结果注入上下文。比如针对某站的历史故障经验，应与当前遥测数据分开标记；过去网络故障不是这次故障的确定原因。用户更正或删除时，要同步更新有效记录、索引、缓存及适用的历史保留策略。

### 3.4 Mem0 与个性化冷启动

Mem0 是专门面向应用记忆的组件，提供添加、搜索、更新与删除等能力。它适用于希望降低跨对话记忆构建成本的场景，不是框架必需品；需要核对部署、权限、删除语义、写入策略和成本。LangGraph Store 更像可定义的应用状态外存，业务方仍需设计提取/冲突处理逻辑。两者可以组合，不必二选一。

冷启动时没有用户历史，不应虚构偏好。先使用确定性业务规则和少量显式设置（例如工作时间、冲突提醒方式），在得到授权后再根据用户操作记录逐步学习。一次拒绝某个时间段不能推断用户永远不接受该时间段；长期推断应有来源、时间范围和纠正入口。冲突场景中硬约束优先，偏好仅参与排序或建议。

## 项目实践

现有 Router 每次 Operation 使用独立 Pi Session，通过 PostgreSQL 重建任务历史；Run 冻结与 Handoff 是任务级可恢复上下文，不等于跨用户长期记忆系统。现有 RAG 则检索业务文档。若需要持续学习历史处理经验，建议另建经专家验证的知识记录与权限治理，而不是将所有自动生成报告直接写成记忆。此部分为设计扩展。

## 可能追问与评测

**如何判断记忆有效？** 构造需要跨会话事实、多次偏好更正、过期事实、跨租户拒绝和无需记忆的测试集。比较无记忆、全历史、检索记忆三组的任务正确率、记忆命中率、错误记忆引用率、token 和延迟。若召回率升高但错误引用率也高，需要优化写入和召回，而非单纯扩大 top-k。

**是否需要每轮同步调用模型提取记忆？** 不必。明确指令可直接提交；一般交互可以按结束事件批处理或异步提取，降低主路径延迟。必须及时生效的更正不能等待不确定的后台处理。

**记忆与 RAG 的区别？** 技术上都可使用检索，但长期记忆关注个体或任务经验的持续更新；RAG 关注从外部资料补充事实。两者有交集，不以数据库类型划界。

## 参考来源
- [LangGraph Persistence](https://docs.langchain.com/oss/python/langgraph/persistence)
- [LangGraph Memory](https://docs.langchain.com/oss/python/langgraph/add-memory)
- [Mem0 Quickstart](https://docs.mem0.ai/platform/quickstart)

## 补充追问

**追问：如何形成并使用持久偏好，而不是把所有聊天记录塞给模型？** 将用户明确表达的偏好和根据行为推断的偏好分开存储，记录来源、适用场景、时间、有效期、置信度及版本。明确表达且有效的当前偏好优先于旧推断；当前请求可覆盖通常偏好，但不能覆盖组织硬性安全规则。推断偏好可由统计或模型从多次选择提出，不能一次行为就当永久事实。检索按用户/租户和任务相关性过滤，读前检查权限。冷启动可用可编辑默认项与少量主动选择，未观察到的偏好标为未知。

## 补充追问
