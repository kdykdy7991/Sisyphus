{"id":"q-context","title":"告警研判 Agent 如何实现渐进式局部折叠并保留关键证据？","type":"question","category":"Prompt 与上下文工程","date":"2026-12-01","summary":"第七批面经整理：告警研判 Agent 如何实现渐进式局部折叠并保留关键证据？","tags":["上下文压缩","项目推演","证据回读"],"related":["context","ctx-compaction","q-ctx-eval","agent-state-memory","cache"],"stage":"个人项目","status":"initial","source":"既有题 q-context；原始题设补充；本地原问答 Q002、技术知识 K003、K004；用户提供的第七批面经审核稿","factStatus":"设计假设","followups":[],"updatedAt":"2026-12-03T06:51:58.000Z"}

## 参考回答
我们的告警研判会产生很多日志、设备指标和历史工单查询结果。如果每次推理都把完整历史重新送给模型，即使没超过窗口，也会累积大量输入 Token。直接丢弃旧消息又可能丢失证据，整体摘要还会频繁重写历史前缀。

我将完整执行历史与模型可见上下文分离，Run 内借鉴 ReFold 的渐进式局部折叠思想，保留近期原始交互和任务关键约束，将已经完成的较早交互组转换为带证据引用的紧凑表示。模型需要细节时，可根据引用按需回读原始内容。我们没有引入 ReFold 的相似内容去重机制，因为业务证据即使文本相似，也可能对应不同时间、对象和来源。跨 Operation 则通过 Handoff 继承有效任务状态，而不直接把上一轮整个 Session 带入新的执行。

实际设计要在模型请求前检查预算，按完整交互边界选择候选，避免破坏工具调用和结果之间的关联。摘要不能覆盖原始记录；冲突证据保留来源和未确认状态。压缩失败且原视图仍能运行时可以继续，无法容纳时应使用有界降级或明确失败，不提交空摘要。最后使用任务完成率、证据准确性、累计 Token、缓存命中和延迟等共同判断效果。

## 深入理解：从历史到模型可见视图

![权威历史与局部折叠视图](/media/batch07-folding-projection.svg)

### 3.1 为什么原文和上下文需要分离？
例如告警调查中，先查询 ST001 的 09:00—09:10 上行指标，再查询同一时段的电源指标，后来查询网关日志。已完成的旧交互可能包含数千行原始内容，其中真正对后续决策有用的是几个时间点、异常事件和证据位置。完整原文用于回读与审计；投影视图仅用于下一次模型请求。二者不能相互覆盖。

建议的最小数据结构（用于解释机制，不是仓库的精确类型定义）：

```json
{
  "block_id": "b17",
  "source_entry_ids": ["a41", "t42"],
  "status": "folded",
  "summary": "ST001 09:05 上行数据为零，电源正常；原因未确认",
  "evidence_refs": ["ev42:rows:12-16", "ev43:voltage"],
  "open_questions": ["网关是否同时间异常"],
  "source_revision": 8,
  "summary_revision": 2
}
```

原始消息、调用 ID、工具结果、来源、查询条件、时间与截断标志由平台保留。折叠视图不应该只存自然语言摘要而没有来源索引。证据引用可用于回读；回读接口仍要检查当前任务和工具授权，避免借压缩绕过权限。

### 3.2 在 ReAct Loop 的哪里做 Folding？
通常在一组工具结果已经追加完成、下一次模型调用之前检查预算。与原生 Pi 压缩类似，不能在工具调用和对应结果之间随意切断。以下是建议的运行时实现伪代码：

```python
def before_inference(task, view, cfg):
    budget = cfg.context_limit - cfg.reserve_output - cfg.margin
    if tokens(render(view, cfg)) <= cfg.soft_limit:
        return view
    candidates = completed_groups(view)
    candidates = exclude_pinned_recent_pending(candidates, task)
    for group in choose_groups(candidates):
        result = compact(group)  # 有界摘要或结构化折叠
        if not result.ok or not validate_refs(result, group):
            continue
        new_view = replace_group(view, group.id, result)
        if tokens(render(new_view, cfg)) >= tokens(render(view, cfg)):
            continue
        # 原子提交：视图版本变化则重新选择，原文不变
        view = commit_if_revision_matches(view, new_view)
        if tokens(render(view, cfg)) <= cfg.target_limit:
            break
    if tokens(render(view, cfg)) > budget:
        raise ContextBudgetExceeded()
    return view
```

软阈值用于提前控制膨胀，硬阈值用于拒绝非法请求，目标阈值低于软阈值以形成滞回（hysteresis，避免刚压缩完又立刻触发）。实际配置必须根据模型 tokenizer、最大输出、业务轨迹和压缩开销测定，不在没有依据时宣称固定触发比例。对候选的价值判断可综合年龄、长度、任务阶段、证据重要性和是否仍参与未完成动作，不让 LLM 自评置信度成为唯一依据。

![Folding 触发与失败分支](/media/batch07-folding-states.svg)

### 3.3 为什么不能按照 Token 直接切？最近原文留多少？
消息不是任意连续字符。一次 assistant tool call 对应一个或多个结果，适配协议要求调用 ID 对齐；截断一半的 JSON 或 tool result 会造成请求非法或语义错误。保留最近若干完整交互组，再按实际 token 预算调整。关键目标、未决操作、最新证据、重要反例和用户更新应优先保留。不存在适合所有任务的最近 N 条或 N tokens；通过回读依赖与任务质量实验选择策略。候选块无法缩短到足够长度时，应处理工具输出过大或明确终止，而不是牺牲必要协议字段。

### 3.4 为什么相似信息不能直接去重？
| 证据 | 内容 | 条件 | 能否合并 |
|---|---|---|---|
| ev1 | 上行流量=0 | ST001 09:05 | 保留 |
| ev2 | 上行流量=0 | ST001 09:15 | 保留，说明持续异常 |
| ev3 | 上行流量=0 | ST002 09:05 | 保留，说明可能共因 |
| ev4 | 上行流量正常 | ST001 09:06，另一来源 | 保留，标记冲突 |

字符串完全一样也不等于同一业务事实。语义向量相似更不能成为删除依据。可用原始调用 ID、可信事件 ID 和内容哈希识别同一记录的重复传输；若只是存储去重，可让多个证据引用同一 payload，但仍必须保存各自来源和元数据。当前项目不采用 ReFold Dedup，不能把这一存储建议表述为已实现。

遇到冲突证据时保留各自时间、单位、统计窗口、来源可靠性和未确认结论；可发起只读补证，不能在摘要中擅自选择一个值。工具超时、部分成功或输出截断则标记 `partial/error/truncated`，缺失不等于零、正常或无异常；必要时按原条件分页补取。压缩摘要不能抹掉这些标记。

### 3.5 异步压缩怎么处理？
同步压缩实现简单，能保证下一次请求使用已提交视图，但增加关键路径时延；后台预计算可在预算尚足时启动，但真正进入下一次模型调用前仍要检查最新可用视图。若摘要基于 revision=8，而新用户输入或新工具结果已将视图推进到 revision=9，应丢弃过期结果或重新验证可安全合并，不覆盖更新。取消任务时也要使后台结果失效。失败时原文不被修改，必要时换用确定性短摘要、分页或降低输出预算（不得低于业务所需），仍不满足则停止。这是建议的异步实现，不预设现有项目确实异步压缩。

## 方法选型
| 方法 | 机制 | 优势 | 局限 |
|---|---|---|---|
| 滑动窗口 | 仅保留近期消息 | 简单 | 易丢长期目标和证据 |
| 全量/旧段摘要 | 汇总较早连续历史 | 快速释放空间 | 有损，可能重写大量前缀 |
| 局部折叠 | 替换已完成的选定交互组 | 精细、可按引用恢复 | 候选选择和版本控制更复杂 |
| Rewind/分支 | 从历史节点重新构造路径 | 尝试新方案 | 不撤销外部副作用，不等同压缩 |
| Handoff | 跨 Operation 传递任务状态 | 跨进程、跨执行轮次连续性 | 需要验证状态、证据和权限 |

Pi 已提供压缩与会话树能力，Claude Code 也提供压缩；原生能力可用于通用会话，不意味着一定不能适配业务。平台追加的是业务权威历史与模型视图分离、细粒度证据控制及跨 Operation 状态衔接。原生接口是否足以实现这些策略应按安装版本验证，不能声称原生压缩必然丢证据或不支持扩展。

## 可能追问
**有没有遗忘目标的实际案例？** 应以真实 trace 作答；没有可引用的具体实例时，不把假设案例冒充实际故障。可说明一个故障模式：摘要只写“网络正常”，丢掉查询时段，后续错误地将该结论应用于另一个时段。通过引用、时间保留和反事实回读评测检测此问题。

**一定需要 LLM 做折叠吗？** 不一定。结构化指标可确定性投影，长文本可使用有界摘要，已完成步骤可用短状态表示。压缩算法和是否调用辅助模型是两个问题。

**项目中如何证明有效？** 见 [q-ctx-eval](#/doc/q-ctx-eval)；特定长工具轨迹累计 Token 降低 65.6%～67.7% 的口径不能外推到所有 Task。

## 参考来源
- [ReFold: Training-Free Reversible Inter-Turn Context Folding for Long-Horizon Agents](https://arxiv.org/abs/2610.07863)
- [Pi Compaction Reference](https://docs.pi.dev/latest/compaction)
- [Claude Cookbook — Context engineering](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)

## 补充追问

保存完整消息/工具调用组和原文件引用，使用历史投影控制模型可见内容。文件与图片保留内容 hash、位置、授权及源版本；必要时将 OCR/解析结果与原文对应（不能认为文本摘要完全替代图像）。压缩时锁定目标、限制、已完成步骤、证据引用、冲突状态、待办和未提交操作；恢复后对照任务契约检查遗漏，缺信息回读原文或重新查询，不凭空补写。超过单次容量时分阶段执行、持久化进度，跨 Operation 的状态交接见 [q-ctx-handoff](#/doc/q-ctx-handoff)。
