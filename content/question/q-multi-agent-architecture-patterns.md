{"id":"q-multi-agent-architecture-patterns","title":"Multi-Agent 有哪些典型架构？分别适合什么场景？","type":"question","category":"Agent 工程","date":"2026-12-05","summary":"对比 SAS、Independent、Centralized、Decentralized、Hybrid 的交互方式、复杂度、错误放大和适用场景。","tags":["Multi-Agent","架构选型","技术对比"],"related":["agent-architecture-selection","q-interview-072"],"stage":"技术对比","status":"initial","source":"用户提供的第 8 章 Multi-Agent 架构截图与笔记；arXiv:2512.08296v3；算筹新语手绘图为辅助参考；Multi-Agent与A2A专题资料包_20261205.zip","factStatus":"论文数据；场景判断为工程整理","updatedAt":"2026-12-05T03:53:15.116Z"}

## 参考回答

我一般把它分成五种。第一种是单 Agent，所有步骤由一个 Agent 顺序完成；第二种是 Independent，多个 Agent 独立并行，最后做投票或综合；第三种是 Centralized，由 Orchestrator 拆任务、派发、验收和汇总；第四种是 Decentralized，Agent 之间点对点交流或辩论，最后形成共识；第五种是 Hybrid，在中心化调度基础上保留有限的 Peer 通信。

它们不是简单的能力等级。单 Agent 成本最低，适合强顺序任务；Independent 并行度高，但缺少中间核验；Centralized 更容易统一口径和控制质量；Decentralized 更适合动态探索；Hybrid 则在控制和灵活性之间折中。最终还是要根据任务依赖、工具密度、预算和验收要求选择。

## 深入理解

系统对比可以看 [Agent 架构选型](#/doc/agent-architecture-selection)，这里只抓面试里最容易被追问的点。

| 架构 | 交互方式 | 复杂度口径 | 错误放大 | 更适合 |
| --- | --- | --- | --- | --- |
| SAS | 单 Agent 顺序循环 | \(O(T)\)，通信 0 | 1.0× | 顺序推理、工具密集、高基线 |
| Independent | 多个 Agent 独立执行，最后聚合 | \(O(N \cdot T) + O(1)\) | 17.2× | 独立样本、并行评审、方案生成 |
| Centralized | Orchestrator 分派与收敛 | \(O(R \cdot N)\) | 4.4× | 财务核对、批量报告、SOP 任务 |
| Decentralized | Peer 辩论 / 互评 | \(O(D \cdot N)\)，通信 \(D \cdot N^2\) | 7.8× | 动态网页、复杂检索、策略博弈 |
| Hybrid | 中心编排 + 有限 Peer | \(O(R \cdot N + P \cdot M)\) | 5.1× | 大型复杂任务 |

这里的复杂度是结构趋势，不是某次 trace 的精确 token 公式。错误放大也不是“答错概率”，而是论文中的 trace-level error amplification。

### 为什么 Independent 会放大错误？

因为它没有互相纠错机制。每个 Agent 都可能独立犯错，最后聚合时如果只做拼接、投票或平均，错误不会被消除，反而可能一起进入最终结果。多个 Agent 如果读到同一份错误材料，它们的错误还是相关的，更不能简单当成独立投票。

避免方式不是“再多加几个 Agent”，而是：

- 引入 Centralized 的验收瓶颈；
- 要求返回证据引用，不只返回结论；
- 对冲突结论追加核验；
- 对高风险任务使用规则、测试或人工验收。

### 为什么 Centralized 更稳？

中心节点提供权威收敛：它规定任务边界、分派输入、设置预算、收集结果并做最终裁决。论文中 Independent 的错误放大约 17.2×，Centralized 约 4.4×，核心差别就在这个验证瓶颈。

但中心化也有典型问题：

- Orchestrator 拆错，下游会一起错；
- 所有消息都经过中心，容易形成瓶颈；
- 轮次 \(R\) 和 worker 数 \(N\) 会增加调用和 token；
- 子 Agent 膨胀后，中心的汇总上下文会被压爆。

工程上要限制并发窗口、委派深度、任务预算和汇总上下文，而不是无限增加 worker。

### 动态网页为什么不一定适合中心化？

网页导航的信息状态不断变化，不同来源的经验很难一次性由中心节点完整汇总。Peer 互评和探索有时能更快发现新路径，所以论文在 BrowseComp-Plus 上观察到 decentralized 略有优势。但它的通信开销高，预算受限时未必划算。

## 可能追问

**追问 1：什么时候不该用多 Agent？**

强顺序、长链路、状态强共享、工具非常密集、单 Agent 基线已经较高时，不应该盲目上多 Agent。原笔记记录论文中的经验边界约为 45%，但不能当成所有业务通用阈值。

**追问 2：Agent 越多越好吗？**

不是。Agent 数增加会带来重复上下文、调用成本、通信开销和错误传播。论文 Figure 5 显示不同模型和架构都有不同的最优点，超过后收益会下降。

**追问 3：Hybrid 是不是最强架构？**

不一定。Hybrid 表达能力强，但 overhead 最高，论文 Table 5 中约 515%。只有确实需要中心收敛加局部 Peer 通信时才值得用，并且必须做通信限流和白名单。

**追问 4：金融分析和网页导航为什么可能选不同架构？**

金融分析往往可分解、SOP 明确、需要统一口径，适合 Centralized。网页导航动态性强、路径不唯一，Peer 探索可能更有价值，但需要控制通信成本。

## 参考来源

- [Towards a Science of Scaling Agent Systems, arXiv:2512.08296v3](https://arxiv.org/abs/2512.08296)
- [论文 HTML 版](https://arxiv.org/html/2512.08296v3)
- [Multi-Agent Collaboration 中译参考章节](https://github.com/fzy2012/rhzl-Agentic-Design-Patterns-cn/blob/feature/interactive-website/13-Chapter-07-Multi-Agent-Collaboration.md)
- [q-interview-072：多 Agent 系统如何进行任务分解、通信、协作与验证](#/doc/q-interview-072)

## 来源与边界

本批数据以论文 v3 为准。用户原始笔记中出现的 `80.9%` 与论文摘要 `80.8%` 存在一位小数差异，正式表达采用论文的 `80.8%`。论文百分比是 benchmark 相对 SAS 的变化，不是业务承诺。

## Independent MAS 为什么可能放大错误？如何避免？

**推荐回答**：

“Independent 架构的特点是多个 Agent 并行，但它们之间不交换中间结果。问题在于，独立执行不代表错误真正独立。如果多个 Agent 使用相同模型、相似提示和相同数据源，它们可能犯相同的错；最后聚合器再把相似错误当成多份证据，反而增强了错误结论的可信度。

所以我不会只靠多数投票。可以让 Agent 使用不同来源或不同分析路径；聚合前增加证据核查；对关键结论要求原始出处；必要时引入独立验证 Agent。论文在其测试设置中观察到 Independent 的错误放大达到 17.2×，说明并行本身并不等于可靠。”
