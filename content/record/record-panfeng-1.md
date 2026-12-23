{"id":"record-panfeng-1","title":"攀峰智能一面","type":"record","category":"技术一面","date":"2026-12-19","summary":"攀峰智能 Agent 开发工程师一面真实面经：Harness 平台与 MCP 工具治理、0.8B 决策模型微调、personal agent 上下文管理与故障排查、token 优化与 SDD 开发流程。","tags":["面经","AI Agent","上下文管理","决策模型","Harness"],"related":["q-context","q-ctx-handoff","q-ctx-prefix-fold","q-agent-loop-stop","q-tool-write-timeout","tool-retry-safety","q-agent-harness-runtime-architecture","q-mcp-tool-skill-design","q-tool-search-bm25","q-personal-agent-session-routing","q-task-session-decoupling","q-context-memory-layering","q-history-recall-refold-handoff","q-summary-recall-risk","q-agent-fault-triage","q-agent-infinite-loop","q-token-cost-evaluation","q-receiver-project-intro","q-receiver-why-kev","q-receiver-sqo-format","q-receiver-dataset-pipeline","q-receiver-accuracy-eval","q-receiver-strategy-labels","q-receiver-point-in-time","q-receiver-lora-hyperparams","q-receiver-small-vs-large","q-receiver-temperature-scaling","q-receiver-coverage-risk","q-receiver-action-boundary","q-interview-139","q-pred-jev-model","archive-receiver-decision"],"answerRefs":[{"id":"q-mcp-tool-skill-design","questions":[3]},{"id":"q-receiver-project-intro","questions":[4]},{"id":"q-receiver-sqo-format","questions":[5]},{"id":"q-receiver-dataset-pipeline","questions":[6]},{"id":"q-receiver-accuracy-eval","questions":[6]},{"id":"q-personal-agent-session-routing","questions":[7]},{"id":"q-task-session-decoupling","questions":[8]},{"id":"q-context-memory-layering","questions":[9]},{"id":"q-history-recall-refold-handoff","questions":[10]},{"id":"q-summary-recall-risk","questions":[12]},{"id":"q-agent-fault-triage","questions":[13]},{"id":"q-agent-infinite-loop","questions":[14]},{"id":"q-token-cost-evaluation","questions":[15]}],"company":"攀峰智能","role":"Agent 开发工程师","round":"一面","result":"未记录","updatedAt":"2026-12-23T09:53:44.000Z"}

## 面试概况

2026-12-19 攀峰智能一面，岗位为 Agent 开发工程师（personal agent 研发），面试约 39 分钟。面试围绕候选人经历、Harness 平台、地面站决策模型、personal agent 与上下文管理、故障排查、token 优化与开发流程展开，最后为反问环节。面试反馈与结果未记录。

本篇依据飞书会议文字记录整理，问题按面试顺序编号，括号内为会议时间点；回答为当时原意的压缩归纳。

## 原始问答

### 经历与项目背景

1. 先做一个自我介绍。（00:00:28）
   - 候选人本科毕业于南通大学、硕士毕业于武汉大学，现于某卫星物联网企业负责 AI 应用开发；此前做无人机测绘、高精定位业务开发，研究生方向为跨模态学习与零样本学习。
   - 去年年底转向 AI 应用开发，主导两个项目：内部 **Harness 平台**（先在卫星物联网故障诊断场景落地，让 Agent 根据告警自主查询、整理与分析，给出归因和处置建议；因数据安全要求采用本地部署开源千问模型）；以及针对 800 台地面站接收机运维痛点训练的 **0.8B 纯决策模型**。
2. 之前做高精定位，为什么转向 AI 应用？刚转过去一开始做什么？（00:03:55）
   - 25 年 12 月公司架构调整、组建 AI 部门，主动申请转岗。
   - 一开始参考 Dify、Coze 做通用服务化平台，偏 chatbot；团队刚组建时七八个人，自己负责从零服务公司。后来觉得只嵌一个 chatbot 价值有限，参考开源的 Claude Code 和 Pi Agent，转向自建 Harness 服务。

### Harness 平台：MCP、工具与 Skill

3. 平台里的 MCP、工具、Skill 是怎么设计的？工具或 MCP 太多会不会影响使用？（00:05:36）
   - 平台内核是 Pi Agent（转写为“派 agent”），在其上接入 MCP；自己做 MCP client，不做 MCP server，由各业务平台封装 MCP server 接入。
   - 工具主要通过 MCP 提供；Skill 主要承载卫星场景下的公司规则、硬件特点等。
   - 遇到告警汇总平台的单个 MCP 工具最多 **120 多个**，本地模型上下文有限，工具定义会占用大量初始提示词。
   - 做法：一边推动对方精简、提供搜索接口；一边自己封装一层搜索工具，初始 prompt 不注入 100 多个工具定义，先按告警类型做二级搜索，并提前固化“哪类告警适合哪些工具”的映射。

### 地面站决策模型

4. 模型训练整个过程是怎样的？为什么要做？效果怎么样？（00:08:33）
   - 背景：高精定位业务需要全国分布式的地面接收机接收卫星信号，自有 800 多台、外部租用上千台；网络、供电、接收机系统故障都会导致卫星数据中断。此前靠运维人员值班逐层排查。
   - 曾尝试写规则、写代码自动化，试了约半年效果不好，唯一可靠的是“CPU 长期 100%（接收机死机）→ 主动重启”。
   - 用通用模型分析的问题：看似合理但执行缺少依据，而且推理慢；硬件是 RTX Pro 5000 48G，经验上超过 4 个并发就可能排队。
   - 参考 GEV 思路训练只做决策的小模型：输入 state、question、option，模型不对话，只从 option 中选置信度最高的一个并输出结构化 JSON；输入包括 CPU、UPS 电源、网络连通性、数据增长速度等状态。
   - 数据集来自历史值班记录，从 **6000 条精选到约 1000 条**。
   - 评测：与千问 27B 对比，给出 option 的准确率更高、推理更快、显卡消耗更低；专家可接受率约 **91%–92%**。为降低错误接受的影响，只接受置信度 70% 以上的选项，原文称错误率极低（转写称接近 99% 以上，口径需结合原始记录确认）。
5. 这个模型是纯判断吗？会返回结构化数据吗？（00:13:12）
   - 是接口返回的结构化结果，从给定 option 中明确挑一个。
6. 数据集大概有多少？评测效果怎么样？（00:13:28）
   - 见第 4 题：从 6000 精选到约 1000 条，专家可接受率 91%–92%；置信度阈值调到 70% 后错误率大幅降低。

### Personal Agent 与上下文管理

7. 做过类似 personal agent 或持续聊天的客服 Agent 吗？过程中有什么问题？（00:15:07）
   - 最开始做过公司客服 Agent，但未上线。
   - 问题是服务化时 session 不好管理：一个对话对应一个 session，上线后会非常混乱、难管理。
8. 这种 session 管理问题该怎么处理？（00:16:11）
   - 在服务侧做一层路由层，对外抽象成封装概念；项目里把 session 抽象为 **task** 和 **operation**：外部下发 task，内部管理需要多少轮对话，对外只收任务输入、返回任务结果。
9. 上下文怎么管理？长期记忆和短期记忆怎么存？（00:17:02）
   - 完整时间线/完整日志始终持久化保存（转写称参考 DSS 做法），使用时从完整日志抽取并组装上下文给 Agent。
   - 一个 task 下挂多个 operation；第一层压缩是 **handoff**，上一轮只把精炼结论交给下一轮，不把几天的查询日志全量传递。
   - 第二层压缩是 **refold / 小步折叠**：单个 operation 内一直查日志、分析时，不要等上下文到 200/256 才一次性 summary；参考论文思路在平衡点小步折叠（如每 5 万 token 左右）。
   - 小步折叠记录片段起点、终点和摘要替换原片段；需要看原文时，通过提前做好的工具从完整日志恢复。
10. 数据全部存下来，要用时怎么召回？数据越多不会越慢吗？（00:20:33）
    - 主要针对 refold 场景：记录原文索引，按位置直接查，像查内存地址，不需要 embedding 向量或关键词检索。
    - 例如某 session 第 1 万到第 5 万 token 被压缩，记录该区间和摘要；查询工具传入 session id 与起止位置即可返回原文。
11. 为什么通过位置查？位置是什么概念？模型怎么知道要找哪个地址？（00:22:30）
    - 把 session 理解成文件，每个物理位置都有地址。
    - 地址在压缩时记录：准备压缩时记下片段的起点、终点和一段小总结，用这两项替换上下文中对应的 token 区间。
12. 小总结如果丢了内容，怎么确保还能召回？（00:23:48）
    - 候选人承认尚未完全解决：小步折叠最大意义是延缓上下文满了后“总 summary”的到来，一旦总 summary 覆盖位置标记就可能无法恢复。
    - 后续设想在系统提示侧留一个不参与总压缩的独立区域，但还没有真正尝试。

### 故障排查与 Token 优化

13. Agent 给别人用时出故障怎么排查？怎么判断答案对错、或没出答案时定位问题？（00:24:45）
    - 对外只负责系统提示词，具体任务提示词由业务方提供；模型认为结果 OK、客户认为不 OK 的语义问题无法从自身日志判断。
    - 做法：在业务方结果查询处加入人工反馈标签；如果是 MCP 工具超时、死循环等链路问题，自己这边有完整观测日志可查。
14. 死循环怎么解决/避免？（00:26:33）
    - 遇到 MCP 工具“查询所有卫星的会合日志”性能不佳：超时从 3 分钟扩到 5 分钟仍未完成，客户端重试导致十几个请求堆积，大量占用上下文。
    - 解决：① 设置 5 分钟硬超时，超时直接跳过该工具调用，不再反复重试；② 单个 operation 内工具调用次数设上限，目前定为 30，尚未做很细的调整。
15. 怎么评估整条链路的 token 消耗并持续优化？（00:28:10）
    - 服务端记录每个 operation、每个 task 的 token 消耗及缓存命中/未命中记录；用量最大的是查询类工具调用。
    - 优化效果最明显的是 **handoff**：只传结论、不传上一轮查询日志，token 消耗降到原来的 **60%–70%**。
    - 还缓解了本地千问 27B 在工具多、上下文超过一半时“说调用 A 接口却直接说 OK 结束”的问题，出现概率从 **20%–30% 降到 1% 以下**；候选人表示未完全定位、复现根因。

### 开发流程与离职原因

16. 你现在开发用什么工具？开发流程是怎样的？（00:30:28）
    - 工具：Codex、MiniMax。
    - 接需求的项目参考 SDD（文档驱动开发）：需求 → 项目设计（含技术选型）→ plan → task 分层；改 task 不必回看需求，需求变更则下级都要检查修改。
    - 回归测试频率从“每改一点就回归”调整为“做完一个或几个 task 再回归”，效率从低七八倍逐步恢复到之前体感。
17. 为什么离职？（00:32:35）
    - 想接触更复杂、更大规模场景；当前单张 RTX Pro 5000 48G 只能部署千问 27B 和小 embedding 模型，加 reranker 没空间，换 35B 放不下 embedding；最近一两个月感觉受限。
    - 公司要求内部数据严格、必须用本地模型，不能接外部 API，但本地显卡资源不足。
18. 听下来你更想做模型训练？（00:33:53）
    - 候选人澄清更想做 **AI 应用场景落地**，不是模型训练；卡不够是因为公司强制本地模型，且本地模型并发有限，难以验证高并发 Agent 平台。
    - 面试官追问：做 Agent 不一定依赖自己训模型，可用外部公开模型；候选人答卫星数据要求严格，不可能接外部 API，最多接集团总部提供的过时模型版本。

### 反问环节

19. 业务是集中在一个产品上吗？（00:35:45）
    - 面试官：目前主要做一个 Agent 产品，名为 Moras，面向海外达人；现在只推出这一款，未来可能不止一个产品。
20. 会上抖音吗？还是只做海外？（00:36:23）
    - 面试官：国内基本不做，主要做海外，海外也不止 TikTok 一个平台。
21. 公司内部用什么模型、怎么使用？（00:36:39）
    - 面试官：Gemini、GPT、Claude 等外部模型基本都能用，比较开放；自己接外部接口或公司买订阅，费用全报销，很多人定 500 美元额度，不浪费即可。
22. 团队有多少人？Agent 工程侧重什么？（00:37:47）
    - 面试官：团队 40 多人，工程技术约 20 人，含前端、后端、Agent 工程及其他项目；Agent 工程面向 To C personal agent，像客服但个人长期活跃、长期共存。
23. 这种场景对前后端要求更多，Harness 决定性大吗？（00:38:40）
    - 面试官：全都要，全流程都挺重要。

## 后续补充

- 面试反馈：未记录。
- 面试结果：未记录。
- 待补充：各题当时的完整原话、复盘与优化答法。
