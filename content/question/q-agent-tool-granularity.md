{"id":"q-agent-tool-granularity","title":"如何设计工具粒度、描述、Schema，并管理大规模工具集合？","type":"question","category":"工具调用与能力扩展","date":"2026-12-02","summary":"第十批面经整理：如何设计工具粒度、描述、Schema，并管理大规模工具集合？","tags":[],"related":["mcp-integration-design","tool-call-lifecycle"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q015、Q016、Q020；K015、K021、K022、K033；用户提供的第十批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
工具应该围绕稳定业务意图设计，既不能把每个底层接口都直接暴露给模型，也不应该做一个能够执行任意操作的万能工具。对于必须连续执行且逻辑确定的步骤，我会封装为一个具有明确输入输出的工具；对于需要根据中间证据改变决策路径的步骤，则保留独立工具。

描述要讲清适用与不适用条件，Schema 负责参数类型、枚举和必要字段，执行器负责权限、业务约束和结果校验。工具数量增大时，先按权限过滤，再按任务范围提供候选；必要时通过受控目录搜索或分组选择，避免全部注入模型。不能为了减少 Token 牺牲必要工具召回，也不能将工具可见性当成唯一安全措施。

## 深入理解
### 3.1 粒度选择
| 设计 | 例子 | 代价 |
|---|---|---|
| 过细 | 查询 token、构建 URL、请求、解析各一工具 | 模型决策过多、容易漏步骤 |
| 合适 | query_station_status(station_id, time_range) | 语义明确，确定性细节内聚 |
| 过粗 | execute_any_command(command) | 风险大、参数难约束、审计困难 |

工具内部可以执行固定查询、分页、字段映射；不能隐藏会改变业务决策的多步推理或高风险副作用。批量工具应有资源数量上限、逐项结果和部分失败语义。

### 3.2 Schema 与业务校验
```json
{"name":"query_station_alerts","description":"查询指定接收机在给定时间段内的告警。仅用于历史查询，不用于实时状态确认。",
 "parameters":{"type":"object","properties":{"station_id":{"type":"string","description":"已核实的设备 ID"},"start":{"type":"string","description":"ISO 8601，含时区"},"end":{"type":"string","description":"ISO 8601，含时区"}},"required":["station_id","start","end"],"additionalProperties":false}}
```
模型服务的 strict/约束解码支持范围依实现而异；JSON Schema 不能验证设备存在、时间顺序或用户是否有权查询。Executor 仍要做 `start <= end`、最大窗口、资源权限、参数注入、超时与结果格式校验。错误返回给模型时使用稳定错误码和可修正提示，不暴露底层堆栈和秘密。

### 3.3 大工具目录
![工具目录候选选择](/media/batch10-tool-catalog.svg)

示意流程：先取 `allowed = key_acl ∩ run_snapshot ∩ current_policy`，按任务标签或检索得到 top-N，保留必要基础工具；找不到时允许一个受控的 `search_tools` 在授权目录中查找。执行时仍以快照映射和实时授权为准。该动态方案是扩展，Router V1 仅支持已注册 MCP 和 Run 级 allowed_tools。

若有 100 个工具，每个定义平均 180 tokens，全量约 18,000 tokens；候选 12 个约 2,160 tokens，加目录检索成本后再比较。数字只是估算。定义按模型实际 chat template 渲染后计数。工具定义经常在提示前部序列化，改变名称、顺序或描述可能使后续前缀缓存失效；稳定排序和固定常用工具可减少改写，但不能保证命中。动态候选减少输入却可能损失缓存，实际以 TTFT、cached tokens、任务成功率和总成本衡量。

![工具定义预算与缓存权衡](/media/batch10-tool-budget.svg)

### 3.4 验收指标
工具选择准确率（含无需工具）、关键参数语义正确率、调用成功率、任务成功率和无权限调用拦截率；候选召回 Recall@N 衡量正确工具是否在候选。按相近工具、缺少参数、跨租户、多个可选工具分桶。对照固定模型与任务集：原描述、改描述、减少候选、增加约束；不要只比较解析 JSON 成功率。

## 项目实践
现有平台支持已注册 MCP、Run 允许工具列表和参数校验；动态工具搜索属于可评估的扩展。实际工具数量应从注册目录与 Run trace 分别统计「注册」「授权可见」「实际调用」三个口径，不编造数字。

## 可能追问
- **同义工具过多？** 合并重复能力；仍需区分的工具明确适用条件，使用领域枚举和负例评测。
- **模型已经知道 station_id 为什么还让它填？** 可信上下文中唯一确定的字段可由程序绑定；模型仅生成需要决策的字段。
- **工具描述能防止越权吗？** 不能，必须由执行器和业务服务控制。

## 参考来源
- [OpenAI Function calling 指南](https://developers.openai.com/api/docs/guides/function-calling)
- [MCP 工具规范（2025-11-25）](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
