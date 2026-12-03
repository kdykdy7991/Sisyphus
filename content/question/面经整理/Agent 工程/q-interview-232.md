{"id":"q-interview-232","title":"如何设计一个基于 LLM 的上市公司研究与估值系统？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第五批面经整理：如何设计一个基于 LLM 的上市公司研究与估值系统？","tags":["Agent"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T08:04:14.000Z","source":"用户提供的第五批面经审核稿"}

## 参考回答

我会将公司估值系统拆为数据接入、事实抽取与存储、研究检索、假设生成、估值计算和结果校验六层。财报等可结构化数据优先走官方数据源和解析器；分析师报告、电话会、新闻使用 RAG 获取与问题相关的证据。每个事实保留公司、财务期间、币种、单位、披露时间和原文位置，避免把不同期间或不同口径的财务数字混在一起。

LLM 的核心价值是理解非结构化材料、识别行业驱动因素、提出有依据的预测假设并解释差异，而不是充当财务计算器。DCF、可比公司估值及敏感性分析由确定性工具执行。研究 Agent 可在证据不足时选择追加检索，但不能把推测写成事实，也不能未经校验修改已确认的财务数据。最终输出估值区间、假设、数据出处、模型版本和主要不确定性。评测应同时覆盖事实正确性、引用准确性、计算一致性和历史时间点数据的合规使用，而不是只用最终股价衡量系统好坏。

## 深入理解

### 3.1 端到端架构

![公司研究与计算分离的架构](/media/batch05-232-architecture.svg)

| 模块 | 实现方式 | 主要输出 |
|---|---|---|
| 数据接入 | 官方披露接口/XBRL、授权报告、电话会和新闻 | 原始文档、来源、发布时间、版本 |
| 财务事实仓 | 表格解析、统一财务指标、单位换算、对账 | 可查询的结构化财务记录 |
| 文档检索 | 按公司、期间、资料类型过滤，BM25 + 向量 + rerank | 带页码/段落的证据 |
| 研究层 | 单 Agent 或固定工作流中的 LLM 节点 | 行业判断、驱动因素、候选假设 |
| 计算层 | Python/SQL 估值函数、参数校验 | 各情景估值及敏感性矩阵 |
| 验收层 | 事实复核、引用蕴含、数值复算与人工复核 | 带证据和限制的研究报告 |

以美国公司为例，SEC EDGAR API 提供财报 XBRL 数据与申报历史；并不能提供全部券商报告或电话会。后者需另行获得合规授权，不能把所有来源视为免费公开数据。

### 3.2 如何避免把财务事实与模型假设混淆？

事实仓的记录结构示例（金额纯属假设）：

```json
{
  "entity_id":"DEMO_CO",
  "metric":"revenue",
  "period_end":"2025-12-31",
  "period_type":"FY",
  "currency":"USD",
  "unit":"million",
  "value":1000,
  "available_at":"2026-03-01T14:00:00Z",
  "source_ref":"filing-2025:p32",
  "revision":"original"
}
```

预测假设另存：`metric, scenario, future_period, value/range, evidence_refs, rationale, assumption_version, reviewer`。例如收入增长率 8% 来自管理层指引与行业推断，应标记为预测而非已披露营收。事实仓支持重述版本，历史回测必须按 `available_at <= as_of` 选择当时可获得的版本，不能用之后公布的重述报表或未来新闻；这就是避免前视偏差（look-ahead bias）。统一会计口径、年度/单季、币种与千/百万单位，同时对资产负债表、现金流量表做合理性核对。

### 3.3 估值由代码算，而不是由 LLM 生成数字

对非金融企业可使用 FCFF（企业自由现金流）模型。以百万货币单位表示：

$$FCFF=EBIT(1-T)+D\&A-CapEx-\Delta NWC$$

$$EV=\sum_{t=1}^n\frac{FCFF_t}{(1+WACC)^t}+\frac{FCFF_n(1+g)}{(WACC-g)(1+WACC)^n}$$

WACC 是加权平均资本成本，g 是永续增长率；要求 WACC > g。EV 为经营企业价值，减净债务并根据非经营资产、少数股东权益等实际口径调整得到普通股权益价值，再除以相应稀释后股数得到每股估值。对银行等行业可能更适合股权现金流、股利或其他行业模型；不能机械使用同一套 FCFF。

```python
def enterprise_value(fcff, wacc, g):
    if not fcff or not (wacc > g and wacc > -1 and g > -1):
        raise ValueError("invalid assumptions")
    n = len(fcff)
    pv = sum(v / (1 + wacc)**t for t,v in enumerate(fcff,1))
    terminal = fcff[-1] * (1 + g) / (wacc - g)
    return pv + terminal / (1 + wacc)**n
```

示例：未来五年每年 FCFF 均为 100，WACC 10%，g 2%，经营企业价值约 1,170.8（百万）；净债务 200、无其他调整时权益价值约 970.8。下图固定 FCFF 预测，只改变 WACC 与 g，展示模型对长期假设的敏感程度（均为示例数据）。

![WACC 与永续增长率敏感性矩阵](/media/batch05-232-sensitivity.svg)

生产代码还要检查所有参数有限、现金流币种一致、预测期间完整、WACC 的构成和适用性，并支持情景计算。模型不能凭一句乐观新闻自动调高估值；应提供可审查的假设修改和来源。可比公司法同样要统一估值倍数分子分母、财务期间、行业及会计口径。

### 3.4 什么时候需要 Agent？

固定财报抽取、计算和模板生成可由工作流完成。用户问“为什么公司毛利率下降，哪些因素会影响未来三年现金流”时，研究路径取决于证据：可能需要检索电话会、分部数据、原料价格和历史指引，再根据缺口补查。可给 Agent 注册 `get_financial_fact`、`search_evidence`、`calculate_dcf`、`check_citation` 等工具，由 Runtime 控制只读权限、最大检索轮次和费用；数值计算工具只接收已校验的假设。最终引用必须指向实际存在的证据，不能将检索命中等同于证据支持。

## 验证与可能追问

| 验收项 | 方法 |
|---|---|
| 抽取正确性 | 按指标、公司、期间、单位比对人工标注；数字误差单独统计 |
| 检索与引用 | Recall@k、证据覆盖率、引用是否支持结论 |
| 计算正确性 | 与独立财务模型对照；固定输入可重复计算；极端参数测试 |
| 时间点可靠性 | 冻结历史时点资料；检查重述和后续新闻没有泄入 |
| 研究质量 | 人工评审假设合理性、事实与观点区分、遗漏风险 |

**如果多个报告结论冲突怎么办？** 分开保留来源、披露时间与口径，不做简单多数投票；官方财务事实和分析师预测有不同证据等级，不能相互覆盖。**是否能用回测股价收益评估？** 可作为单独的策略实验，但它受风险、交易成本和市场环境影响，不能替代估值计算与证据质量评测。

本题是通用系统设计练习，不属于已完成的项目；RAG 证据检索和结构化工具调用经验可迁移。

## 参考来源

- [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- [Damodaran: FCFF valuation](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/lectures/fcff.html)
- [Damodaran: Financial measures and ratios](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/definitions.html)

## 补充追问

### 金融行业 LLM 应用的价值与边界
可从投研资料检索与引用、财报结构化抽取、研究辅助、合规文档处理、客户服务等场景切入。可核验数字、估值公式和交易风控应优先由确定性计算、规则或经评估的判别模型处理；生成模型辅助理解资料和形成有证据的报告。不要声称自己已有金融机构项目，若被问兴趣，可将真实运维证据链、RAG、权限治理经验迁移到金融系统设计。实时欺诈检测参考 [q-interview-054](#/doc/q-interview-054)。
