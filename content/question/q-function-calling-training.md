{"id":"q-function-calling-training","title":"LLM 是如何通过训练获得 Function Calling 能力的？","type":"question","category":"工具调用与能力扩展","date":"2026-12-02","summary":"第十批面经整理：LLM 是如何通过训练获得 Function Calling 能力的？","tags":[],"related":["tool-call-lifecycle"],"stage":"核心原理","source":"本地面试问答与技术知识原稿 Q012；K018、K147；用户提供的第十批面经审核稿","status":"initial","factStatus":"通用原理","updatedAt":"2026-12-03T07:27:00.000Z"}

## 参考回答
Function Calling 本质上仍是语言模型生成 Token。模型经过工具使用数据的训练，学会根据用户意图、工具描述和历史结果，生成符合接口约定的工具名与参数，并在工具结果返回后继续决策。工具是否真正执行，由外部程序控制，不是模型权重在直接调用函数。

训练可以使用包含无工具回答、单次工具调用、多步工具轨迹、失败恢复的数据进行监督微调，也可以通过真实工具执行结果构造奖励或筛选有效轨迹。推理阶段模型服务借助 chat template、特殊标记、解析器或约束解码，将生成内容转成 API 的结构化 tool call。格式约束可以减少 JSON 错误，但不能保证工具选择、参数语义和结果结论正确。

## 深入理解
![训练、推理、执行的分界](/media/batch10-fc-training.svg)

### 3.1 一个训练样本如何形成
以下使用简化消息表示，具体角色与特殊 token 由模型模板决定：
```json
[{"role":"user","content":"ST001 最近一小时有哪些告警？"},
 {"role":"assistant","tool_calls":[{"name":"query_alerts","arguments":{"station_id":"ST001","window":"1h"}}]},
 {"role":"tool","content":"E17 at 10:03"},
 {"role":"assistant","content":"最近一小时发现 E17 告警。"}]
```
在 SFT 中将消息序列模板化，模型通过自回归目标预测 assistant 的目标 token：`L = -Σ_t mask_t log pθ(y_t | x, y_<t)`。mask 通常选择需学习的 assistant 输出位置，是否训练 tool 结果 token 取决于训练实现。模型学习调用与回答的条件分布，不是把每个函数的实现写入权重。训练应包含未见工具描述、相似工具、缺字段澄清、无工具任务及恶意工具结果，防止总是调用或机械记忆名称。

### 3.2 公开训练方法与现代训练方案
Toolformer 用少量示例生成候选 API 调用，实际执行并根据结果是否改善后续 token 预测损失筛选，再微调模型；它展示了自监督工具学习路径，并不是所有模型的固定方案。其他可行方法包括人工/合成专家轨迹、执行后筛选、偏好优化以及基于任务成功或参数正确性的奖励。多步任务奖励稀疏，需要兼顾中间动作与最终任务完成，避免只奖励 JSON 合法。

### 3.3 约束解码与训练有何关系
![调用正确性三层](/media/batch10-fc-constraints.svg)
假设合法工具只有 `query_alerts` 和 `query_power`，grammar 可以禁止生成其他名字；JSON Schema 可以限制 `window` 为枚举，却不能知道用户说的“昨天”是否被正确转换成时间范围。训练、提示与候选选择改善语义；解码和解析改善格式；执行器限制真实副作用。

实际模型调用过程：消息和工具定义进入模板 → 模型生成工具调用 token → parser/服务将其转成结构化对象 → Harness 校验、执行 → 结果作为后续消息进入模型。不是所有模型都使用相同的特殊标记，也不应假设闭源训练数据和损失实现已公开。

## 项目实践
你的平台使用本地模型工具调用，适配时应该验证模型模板、tool-call parser、工具 schema 支持及多调用关联。在模型切换时用相同任务集测试，不因 JSON 能解析就认为工具能力可替换。

## 可能追问
- **模型可以只用 Prompt 学工具调用吗？** 可以通过 in-context 示例诱导，但稳定性取决于基础模型指令遵从和服务解析能力。
- **Function Calling 与结构化输出区别？** 前者表达外部动作请求，后者约束输出形式；都可能用 JSON，但结构化回答不意味着执行工具。
- **模型怎么识别新工具？** 从描述、参数语义及上下文进行泛化，而非必须训练见过同名函数。

## 参考来源
- [Toolformer, NeurIPS 2023](https://arxiv.org/abs/2302.04761)
- [OpenAI Function calling](https://developers.openai.com/api/docs/guides/function-calling)
