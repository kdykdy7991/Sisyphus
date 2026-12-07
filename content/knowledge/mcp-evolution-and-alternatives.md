{"id":"mcp-evolution-and-alternatives","title":"MCP 的技术演进与替代调用方式","type":"knowledge","category":"MCP","date":"2026-12-04","summary":"Tool Search、Code Mode、Agent Skills 与 MCP 的技术演进。","tags":["MCP"],"related":["mcp-protocol-server-practice","q-mcp-role","q-mcp-limitations","q-mcp-alternative-invocation","q-mcp-tool-search-vs-discover","q-mcp-code-mode-tradeoffs","q-mcp-tasks-lifecycle","q-mcp-agent-identity-delegation"],"updatedAt":"2026-12-07T07:36:27.552Z"}
## 导读

本文介绍模型上下文协议（MCP，Model Context Protocol）的演进，以及工具搜索（Tool Search）、程序化工具调用（Code Mode）和任务技能（Agent Skills）如何配合。

## 一、为什么 MCP 还需要继续演进

MCP 解决了外部能力如何被统一接入的问题，但“接入成功”并不代表 Agent
就能高效完成复杂任务。

当 Agent 接入的工具越来越多、任务越来越长时，会出现几个新的问题：

1.  **工具目录太大：** 如果把所有工具的名称、描述和参数 Schema
    一次性放入模型上下文，会消耗大量 Token，也增加模型选错工具的概率。
2.  **多轮调用太机械：**
    对于查询、循环、分页、筛选、汇总等确定性步骤，如果每一步都交给模型决定并等待结果，会产生不必要的模型往返和中间上下文。
3.  **任务执行时间变长：**
    深度研究、批量处理、长时间计算不一定能在一次同步工具调用中完成，需要任务状态、结果获取和取消机制。
4.  **权限主体变复杂：** Agent
    可能在后台运行、代表用户执行任务，甚至把子任务委托给其他
    Agent。系统必须明确“谁在行动、代表谁行动、被授予了什么权限”。

因此，MCP 及周边 Agent
技术的发展，不只是继续增加工具类型，而是围绕**按需发现、程序化执行、可持续任务、身份与权限治理**改善
Agent 的整体运行方式。

![MCP 与周边 Agent 能力的分层关系](/media/mcp-agent-capability-map.svg)

> **MCP 与周边 Agent 能力的分工**。从图中部看，工具搜索负责找到能力，Code Mode 负责把多步调用组织成程序，运行时管理执行。上方的 Skills 提供任务方法，下方的 MCP 提供标准化的外部能力接入。
>
> 原创分层图，参考 [MCP 官方架构概览](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture)和 [Agent Skills 规范](https://agentskills.io/specification)。

## 二、Tool Search：按需发现工具

### 2.1 要解决的问题

假设一个企业 Agent 接入了 GitHub、邮件、日历、客户关系管理系统（CRM，Customer Relationship Management）、工单、数据库等多个
MCP Server，总计有 100 个工具。

用户只是要求“查一下某封邮件”，但如果 Host 每次都把 100
个工具的完整描述和参数 Schema 一起交给模型，就会产生两个问题：

- **上下文开销：** 大量当前任务用不到的工具说明占据输入
  Token，挤压真正的任务上下文。
- **工具选择干扰：**
  模型需要在大量相似工具中选择，工具数量和描述质量会影响选择准确性。

Tool Search
的思路是：**先让模型看到工具搜索入口，再根据当前任务搜索工具目录，只把命中的工具定义加载给模型。**

### 2.2 基本工作流程

一种典型的客户端实现方式：

1.  MCP Client 从各 Server 获取工具目录，例如通过 `tools/list`。
2.  Client 保存工具名称、描述、参数 Schema
    等元数据，可建立关键词索引或向量索引。
3.  模型遇到任务时，先调用工具搜索入口，表达当前需要的能力。
4.  Client 在目录中检索相关工具，筛选、排序并返回少量工具定义。
5.  Host 将这些工具定义提供给模型。
6.  模型选择具体工具，Host/Client 再按正常 MCP `tools/call` 流程执行。

例如用户要求“搜索邮件”，工具搜索只需要向模型加载 `search_email` 和
`get_email`
的定义，而不是把邮件、日历、CRM、联系人等所有工具全部塞进上下文。

``` mermaid
flowchart LR
    A[完整工具目录：100 个] --> B[工具搜索入口]
    U[用户任务：搜索邮件] --> B
    B --> C[检索与排序]
    C --> D[只加载相关的 2 个工具定义]
    D --> E[模型选择工具]
    E --> F[MCP tools/call]
    F --> G[Server 执行并返回结果]
```

### 2.3 Tool Search 是客户端能力还是服务端能力？

不能简单规定 Tool Search 只能在客户端或服务端实现。

**客户端搜索：**

- MCP Server 仍通过 `tools/list` 提供完整工具目录，通过 `tools/call`
  执行工具；
- Client 获取并维护工具目录，在客户端做关键词或向量检索；
- 只把检索命中的工具定义暴露给模型；
- 优点是通常不需要修改已有 MCP Server；
- 代价是 Client 仍然要获取、存储和维护完整目录。

**服务端或模型平台提供搜索：**

- 工具目录由平台或服务端维护；
- 模型通过专门的 Tool Search 入口搜索；
- 搜索结果按平台机制动态加载为可调用工具；
- 可以把搜索、权限过滤、目录索引等能力集中管理；
- 具体行为取决于模型平台和 MCP Connector 的实现。

例如 Anthropic 的 Tool Search 支持正则表达式（Regex）和基于词频等信号的关键词相关性排序（BM25），并使用
`defer_loading` 延迟加载工具定义。官方文档说明，工具搜索可以由 Anthropic
服务端执行，也可以由开发者实现自定义客户端搜索。它是模型平台的工具上下文管理能力，不是
MCP 核心协议规定的唯一实现方式。

### 2.4 Tool Search 的收益与代价

| 维度     | 收益                                   | 代价或风险                           |
|----------|----------------------------------------|--------------------------------------|
| 上下文   | 不必一次加载所有工具定义               | 搜索结果仍然要占用 Token             |
| 工具选择 | 减少无关工具干扰                       | 搜索召回不足会导致找不到正确工具     |
| 兼容性   | 可保留原有 MCP Server 和 `tools/call`  | 需要维护目录、索引和缓存             |
| 延迟     | 适合工具规模大、工具不常同时使用的场景 | 多一次搜索过程，可能增加首轮延迟     |
| 权限     | 可以在搜索阶段过滤不可见工具           | 调用阶段仍必须由 Server 再次校验权限 |

![全量加载工具定义与按需工具搜索的上下文占用](/media/mcp/anthropic-tool-search-context.png)

> **全量加载与工具搜索的上下文开销**。条形图的白色部分表示剩余上下文。Anthropic 的 20 万 Token 示例中，全量加载后剩余 122,800，改用工具搜索后剩余 191,300。原图下半部分同时计入了搜索入口和发现的工具定义，两组数值对应这一次设置。
>
> 据 [Anthropic 原图图注及 Tool Search 小节](https://www.anthropic.com/research/advanced-tool-use#tool-search-tool) 整理。原图用于本地预览。

### 2.5 Tool Search 与 MCP `server/discover` 不是一回事

这是一个很容易在面试中混淆的点。

| 机制                  | 解决的问题                             | 发现对象                 |
|-----------------------|----------------------------------------|--------------------------|
| `server/discover`     | 了解 Server 支持的协议版本、能力和扩展 | MCP Server 的协议能力    |
| `tools/list`          | 获取 Server 提供的工具目录             | 工具定义                 |
| Tool Search           | 从大量工具中找出当前任务需要的工具     | 与当前任务相关的工具子集 |
| Progressive Discovery | 先暴露小入口，再逐步揭示更细的能力     | 能力目录的渐进式展开     |

MCP 2026-07-28 版本提供了
`server/discover`，并为工具列表等结果增加缓存提示；但它不等于语义化工具搜索。MCP
官方在 2026-08-22 路线图中还把 Progressive Discovery
列为后续重点方向：希望 Server
可以先提供一个较小的入口，再随着任务逐步揭示更完整的工具目录。

**面试时的准确表达：** Tool Search 是按需加载工具定义的一类实现模式；MCP
提供工具发现和调用的基础协议，但具体的搜索算法、索引和加载策略由
Client、模型平台或中间层实现。

## 三、Code Mode：让模型写流程，由程序执行

### 3.1 为什么需要 Code Mode

Tool Search
解决了“模型一开始需要看多少工具定义”的问题，但它并不能完全解决执行阶段的多轮往返。

例如：

> 查询 100 家门店的订单，找出消费总额超过 1 万元的客户，最后汇总名单。

传统工具调用可能是：

1.  模型调用查询客户列表；
2.  等待结果返回；
3.  模型决定查询第一个客户的订单；
4.  等待结果返回；
5.  模型继续决定是否查询下一页；
6.  重复上述过程；
7.  模型拿到大量订单后，再计算、筛选和汇总。

其中循环、求和、筛选、分页等工作本来就是确定性的程序逻辑，却让模型反复参与决策和中间结果处理。

这会产生三类开销：

- **等待多：**
  每次工具调用都可能需要模型生成、工具执行、结果回传和再次推理；
- **上下文长：** 大量中间数据反复进入模型上下文；
- **计算不划算：** 循环、聚合、排序等工作通常更适合程序执行。

Code Mode 的核心思想是：

**模型负责生成处理流程，运行环境负责执行流程，只把必要的最终结果返回模型。**

### 3.2 传统工具调用与 Code Mode

| 维度       | 传统逐步工具调用             | Code Mode                        |
|------------|------------------------------|----------------------------------|
| 工具入口   | 多个业务工具                 | 通常提供少量代码搜索与执行入口   |
| 流程组织   | 模型逐步选择下一步工具       | 模型生成一段完整处理脚本         |
| 循环与分页 | 模型多轮判断和调用           | 程序循环、分页和聚合             |
| 中间结果   | 频繁返回模型上下文           | 尽量留在执行环境                 |
| 模型往返   | 任务越长，往返通常越多       | 多个操作可以在一次执行脚本中完成 |
| 执行风险   | 主要治理各工具的参数和副作用 | 还需要治理生成代码的执行环境     |

### 3.3 Cloudflare 的 `search` / `execute` 实现

Cloudflare 在 2026-02-20 发布的 Code Mode 实践中，采用两个主要入口：

- `search`：让模型通过代码探索可用 API、操作定义和参数信息；
- `execute`：让模型提交一段 JavaScript，在受控运行环境中调用对应能力。

其基本流程：

1.  模型调用 `search`，根据任务检索需要的 API 或工具定义；
2.  模型根据返回的类型和参数信息编写 JavaScript；
3.  模型调用 `execute`，提交完整脚本；
4.  服务端在受控沙箱中执行脚本，脚本可以调用授权的 API；
5.  脚本完成循环、分页、过滤、计算和错误处理；
6.  只把必要结果返回给模型。

``` mermaid
sequenceDiagram
    participant U as 用户
    participant A as Agent
    participant M as MCP Server
    participant S as Search
    participant E as Execute
    participant X as 受控运行环境
    U->>A: 查询 100 家门店并筛选高消费客户
    A->>M: search（需要哪些 API？）
    M->>S: 检索能力与参数
    S-->>A: 返回相关 API / 类型定义
    A->>M: execute（提交完整脚本）
    M->>E: 交给受控执行环境
    E->>X: 循环查询、分页、计算、筛选
    X-->>E: 返回汇总结果
    E-->>A: 只返回名单与必要证据
    A-->>U: 输出最终结果
```

这并不是把 MCP Server 取消了。模型仍然通过 MCP 调用 `search` 和
`execute`，改变的是工具暴露方式和执行组织方式。

### 3.4 一个具体例子

模型生成的脚本逻辑可以是：

``` javascript
const customers = await api.listCustomers();

const qualified = [];

for (const customer of customers) {
  let total = 0;
  let page = 1;

  while (true) {
    const result = await api.listOrders({
      customerId: customer.id,
      page
    });

    total += sum(result.items);

    if (!result.hasNextPage) break;
    page += 1;
  }

  if (total > 10000) {
    qualified.push({
      customerId: customer.id,
      total
    });
  }
}

return qualified;
```

这里的重点不是让模型生成复杂代码，而是把稳定、可程序化的步骤交给执行环境。

模型不需要提前知道最终有多少页，也不需要每查完一个客户就重新推理一次。它只需要定义筛选规则和最终输出要求。

### 3.5 Code Mode 的安全边界

Code Mode 不能简单理解为“允许模型随便执行代码”。

因为它把一部分工具调用逻辑变成了模型生成的程序，安全边界必须更严格。

至少需要：

1.  **隔离执行：**
    在沙箱或隔离运行时执行生成代码，不能直接获得宿主机任意权限。
2.  **能力受限：** 代码只能调用本次任务授权的
    API/工具，不能自行扩大权限。
3.  **凭据隔离：** 不把长期
    Token、环境变量、数据库密码直接暴露给生成代码或模型。
4.  **网络约束：** 默认限制任意出站访问，只允许受控的目标和请求。
5.  **资源限制：**
    设置执行超时、内存、CPU、循环或调用预算，防止死循环和资源耗尽。
6.  **操作审计：**
    记录脚本摘要、调用了哪些工具、使用了哪些资源、执行结果和耗时。
7.  **高风险确认：**
    对删除、写入、付款、发送等操作保留独立的授权与确认机制。

Cloudflare 的实现使用 Dynamic Workers
隔离运行生成代码，文档描述其运行环境默认不提供文件系统和环境变量访问，外部
Fetch 也默认关闭，需要通过受控 Handler 开放。

这属于 Cloudflare 的具体实现，不代表所有 Code Mode
系统天然具备这些安全能力。

### 3.6 Code Mode 的收益与局限

**收益**

- 减少模型逐步参与机械操作的次数；
- 减少中间数据回传造成的上下文膨胀；
- 将循环、分页、聚合和筛选交给程序；
- 对大型 API 或大量 MCP 工具尤其有价值。

**局限**

- 需要安全、可靠的代码执行环境；
- 模型生成代码可能出现语法错误、逻辑错误和边界遗漏；
- 脚本失败后的定位与恢复需要专门设计；
- 权限和副作用控制不能只依赖模型生成的代码；
- 对少量简单工具而言，额外引入代码执行层可能得不偿失。

Cloudflare 在自己的 API 场景中报告了显著的 Token
节省，但这是特定工具规模、定义方式和测量口径下的结果，不应直接当作所有项目都能达到的性能指标。

## 四、Agent Skills：把任务方法和资料封装起来

### 4.1 Skill 解决什么问题

MCP 解决的是：

> Agent 怎样以统一方式接入外部工具和数据？

Agent Skills 解决的是：

> Agent 面对某类任务时，应该按照什么方法、步骤和规范完成？

例如，企业 Agent 需要生成月度经营报告。MCP Server 可以提供：

- 查询订单；
- 查询退款；
- 查询客户；
- 查询产品数据。

但它并不天然知道：

- 应该使用哪套统计口径；
- 哪些异常数据需要排除；
- 指标应该怎样计算；
- 报告应该采用什么结构；
- 哪些结论必须附带证据。

这些更适合由 Skill 说明。

### 4.2 Skill 的基本结构

Agent Skills 是一种开放的技能封装格式。一个 Skill
通常是一个目录，至少包含 `SKILL.md`：

``` text
monthly-business-report/
├── SKILL.md
├── scripts/
│   ├── calculate_metrics.py
│   └── validate_report.py
├── references/
│   ├── metric_definitions.md
│   └── reporting_rules.md
└── assets/
    └── report_template.md
```

`SKILL.md` 通常包含 YAML 元数据和 Markdown 指令：

``` yaml
---
name: monthly-business-report
description: Generate a monthly business report using approved metrics and evidence. Use when preparing monthly operating reviews.
---

# Monthly Business Report

1. Query the approved business data sources.
2. Apply the metric definitions in references/metric_definitions.md.
3. Validate missing data and abnormal values.
4. Generate the report using assets/report_template.md.
5. Cite the source for each key conclusion.
```

一个 Skill
可以附带脚本、参考资料和模板，但这些文件是否能执行、由谁执行、允许调用哪些工具，仍然取决于
Agent Runtime 和宿主环境。

### 4.3 渐进式加载（Progressive Disclosure）

Agent Skills
的重要设计是按需加载，避免把所有任务指导和参考资料始终塞进上下文。

典型分为三层：

1.  **元数据层：** 启动时读取 Skill 的名称和描述，帮助 Agent
    判断何时使用。
2.  **指令层：** Skill 被激活后，加载完整
    `SKILL.md`，读取操作步骤和约束。
3.  **资源层：** 只有任务确实需要时，再读取 references、scripts、assets
    等文件。

官方规范建议主 `SKILL.md` 控制在 500 行以内，详细资料拆到引用文件中。

这与 Tool Search 的思路有相似之处：都希望按需加载信息，但加载对象不同。

- Tool Search：按需加载工具定义；
- Agent Skills：按需加载任务方法和参考资源。

### 4.4 Skills 与 MCP 的区别

| 对比维度 | Agent Skills                         | MCP                                         |
|----------|--------------------------------------|---------------------------------------------|
| 核心问题 | 这类任务应该怎么做                   | 外部能力如何标准化接入                      |
| 主要内容 | 指令、步骤、脚本、参考资料、模板     | Server、Tools、Resources、Prompts、协议消息 |
| 执行方式 | Agent 读取指令，再调用已有工具或脚本 | Client 按协议请求 Server 执行能力           |
| 复用对象 | 任务方法和知识资产                   | 外部服务能力和接口                          |
| 依赖关系 | 依赖运行环境已有的工具与权限         | 可以为多个兼容应用提供统一服务              |

### 4.5 为什么 Skill 有时可以替代 MCP 接入？

如果 Agent 已经有可用的 CLI、脚本或
SDK，就不一定需要为了某个固定任务再包装一个 MCP Server。

例如：

- 任务是读取本地 Markdown；
- 已经有可用的文件读取命令；
- 只需要一份 Skill 说明读取、整理和生成报告的方法。

这时直接使用 Skill 加现有工具，可能比新建 MCP Server 更简单。

### 4.6 为什么 Skill 又不能完全替代 MCP？

Skill 只是告诉 Agent
如何完成任务，并不会自动获得外部业务系统的数据访问能力。

例如公司内部订单系统：

- 数据库不允许员工电脑直接访问；
- 没有可用 CLI 或 SDK；
- 只能通过经过身份验证和权限控制的服务端接口查询订单。

即使写了 Skill，Agent 也无法凭空得到订单数据。仍然需要 MCP Server
或其他受控 API 提供访问入口。

**关键边界：Skill 提供操作方法；MCP 提供标准化能力接入。接入了 MCP
不代表自动获得完整业务权限；写了 Skill 也不代表自动获得数据访问能力。**

## 五、MCP 2026 年的演进：长任务、渐进发现、身份委托

下面区分已进入规范的能力、仍在推进的路线图，以及厂商实现。

### 5.1 长任务：从一次请求到可持续任务

传统工具调用一般是请求后等待结果返回。对于耗时较长的操作，例如批量数据处理、深度分析或大规模任务，长时间占用一个请求并不理想。

MCP 2026-07-28 版将 Tasks 从此前的实验性核心能力调整为独立扩展
`io.modelcontextprotocol/tasks`。

典型流程：

1.  Client 在请求元数据中声明支持 Tasks 扩展。
2.  Client 发起 `tools/call`。
3.  Server 根据任务情况决定是否返回 Task
    Handle，而不是直接返回最终结果。
4.  Client 使用 `tasks/get` 查询任务状态。
5.  如果 Server 要求补充输入，Client 可以通过 `tasks/update` 提供响应。
6.  任务完成后，Client 获取最终结果或错误。
7.  Client 可以调用 `tasks/cancel` 表达取消意图。

``` mermaid
sequenceDiagram
    participant C as MCP Client
    participant S as MCP Server
    participant W as 后台 Worker
    C->>S: tools/call
    S->>W: 创建后台任务
    S-->>C: 返回 taskId
    loop 任务未结束
      C->>S: tasks/get(taskId)
      S-->>C: working / input_required
    end
    W-->>S: 任务完成
    C->>S: tasks/get(taskId)
    S-->>C: completed + result
```

相关方法：

| 方法                   | 作用                       |
|------------------------|----------------------------|
| `tasks/get`            | 查询任务状态和结果         |
| `tasks/update`         | 向执行中的任务提供所需输入 |
| `tasks/cancel`         | 请求取消任务               |
| `subscriptions/listen` | 订阅任务状态等通知         |

**重要边界：**

- Task Handle 是对某次长时间操作的引用，不等于整个 Agent
  的多轮任务管理系统；
- 任务状态和结果需要 Server 侧持久化或由可靠的任务系统承载；
- `tasks/cancel` 是取消意图，不保证后台操作一定立即停止；
- 每次查询、更新和取消都必须重新校验身份和权限；
- Tasks 是协议扩展，不是所有 MCP Server 和 Client 都默认支持。

### 5.2 按需发现：从一次性暴露目录到渐进式能力发现

随着 Agent 连接的 MCP Server 越来越多，工具目录可能达到几百甚至几千个。

如果每次都把全部工具描述传给模型，既浪费上下文，也可能降低工具选择准确性。

演进方向是：

- 初始只暴露一个较小的能力入口；
- Agent 根据任务检索相关能力；
- 再加载命中工具的完整定义；
- 任务深入后继续发现更具体的工具。

这里要区分三种不同机制：

1.  `server/discover`：了解 Server 的协议版本、能力和扩展；
2.  Tool Search：搜索工具目录，选择当前任务需要的工具；
3.  Progressive
    Discovery：更广义的渐进式能力发现设计，先给入口，再按需展开能力目录。

2026-07-28 已经落地的相关基础包括 Server
能力发现、工具列表缓存提示等；MCP 官方 2026-08-22 路线图则明确把
Progressive Discovery 作为后续改进方向。因此不能把所有按需搜索能力都说成
MCP 核心协议已经统一规定。

### 5.3 身份与权限委托：从用户授权到 Agent 身份

早期交互式 Agent 通常由用户在浏览器中授权，然后使用用户授权的 Token
访问业务系统。

但当 Agent 变成后台运行的工作负载，情况就复杂了：

- Agent 可能在用户不在线时运行；
- Agent 可能代表用户完成一项工作；
- 主 Agent 可能把部分工作交给子 Agent；
- 子 Agent 不应该继承主 Agent 的全部权限。

未来需要明确区分：

| 概念       | 要回答的问题                                  |
|------------|-----------------------------------------------|
| 用户身份   | 最终是谁授权了这项操作？                      |
| Agent 身份 | 当前执行请求的是哪个 Agent？                  |
| 委托关系   | Agent 是否有权代表用户或其他 Agent 执行？     |
| 权限范围   | 当前 Agent 被允许访问哪些资源、执行哪些操作？ |
| 委托期限   | 这份权限何时失效？                            |
| 审计信息   | 谁发起、谁执行、代表谁执行？                  |

一个合理的权限委托模型是：

1.  用户授权主 Agent 完成特定任务；
2.  主 Agent 获得受限的任务权限；
3.  主 Agent 创建子任务时，只委托完成子任务所需的权限；
4.  子 Agent 使用自己的工作负载身份和受限凭据；
5.  MCP Server 验证 Token 的签发方、受众、权限范围和有效期；
6.  所有操作保留调用链与委托链审计信息。

例如，主 Agent
获得“查询并生成报告”的权限，可以把“只读查询某个项目的工单”委托给子
Agent，但不应把“删除工单”权限一并交出去。

### 5.4 哪些已经落地，哪些仍在推进？

截至 2026-12-04，按官方规范与路线图区分：

| 方向                  | 当前状态                                     | 面试时应该怎么说                                   |
|-----------------------|----------------------------------------------|----------------------------------------------------|
| 无状态协议核心        | 已进入 2026-07-28 规范                       | 可以作为当前协议变化介绍                           |
| Server 能力发现       | `server/discover` 已进入规范                 | 用于发现协议能力，不是语义工具搜索                 |
| 列表结果缓存          | `ttlMs`、`cacheScope` 等缓存提示已进入规范   | Client 可根据缓存提示减少重复拉取                  |
| 长任务 Tasks          | 已作为独立扩展发布；详细扩展文档仍标注 Draft | 说明扩展机制、任务句柄与状态轮询，并核实 SDK 支持  |
| Progressive Discovery | 已列入官方路线图重点方向                     | 不要说所有细节已经成为核心协议                     |
| Agent 身份与权限委托  | 官方路线图正在推进                           | 说明身份、委托和最小权限方向，不要宣称已全面标准化 |
| Code Mode             | 已有 Cloudflare 等工程实现                   | 属于调用和执行组织模式，不是新的 MCP 协议          |
| Agent Skills          | 已形成开放标准                               | 属于任务方法封装，与 MCP 互补                      |

MCP 2026-07-28 还强化了 HTTP
授权安全，例如授权服务器签发者校验、客户端凭据与签发方绑定，以及逐步从
动态客户端注册（DCR，Dynamic Client Registration）转向客户端标识元数据文档（CIMD，Client ID Metadata Documents）。这些是当前规范已经推进的安全改进，不应与更远期的
Agent 身份委托能力混为一谈。

## 六、这些技术到底是什么关系？如何组合？

最重要的结论是：**Tool Search、Code Mode、Agent Skills
并不是三个相互竞争、只能选一个的 MCP
替代协议。它们解决的是不同层面的问题。**

| 技术           | 解决的核心问题               | 关注点                   | 与 MCP 的关系                    |
|----------------|------------------------------|--------------------------|----------------------------------|
| MCP            | 外部能力如何标准化接入       | 协议与服务接口           | 基础接入协议                     |
| Tool Search    | 当前任务需要哪些工具         | 工具发现与定义加载       | 可建立在 MCP 工具目录之上        |
| Code Mode      | 多个工具如何高效组合执行     | 程序化编排与执行         | 可通过 MCP 暴露 search/execute   |
| Agent Skills   | 某类任务应该怎样完成         | 指令、方法、脚本和资料   | 可指导 Agent 使用 MCP 工具       |
| Tasks 扩展     | 一次工具操作如何异步持续执行 | 任务状态、结果获取和取消 | MCP 的长任务扩展                 |
| 身份与权限委托 | 谁能代表谁执行哪些操作       | 身份、授权、委托与审计   | MCP 授权和企业身份体系的演进方向 |

### 一个组合使用的例子

假设用户要求：

> 生成本月经营报告：查询订单、退款和客户数据，计算指标，分析异常，最后输出报告。

可以这样组合：

1.  **Agent Skill：** 规定统计口径、异常处理规则、报告模板和证据要求。
2.  **Tool Search：** 从订单、退款、客户等大量工具中找出当前需要的接口。
3.  **MCP：** 通过统一协议访问订单、退款、客户等业务系统。
4.  **Code Mode：** 将查询、分页、聚合、筛选等机械步骤组织成脚本执行。
5.  **Tasks：**
    如果整项工作耗时较长，使用任务句柄持续查询状态和获取结果。
6.  **身份委托：** 如果任务由后台 Agent 或子 Agent
    执行，确保每个执行主体只获得完成当前任务所需的权限。

这种组合的价值是：让模型把注意力集中在真正需要判断的部分，而不是反复读取无关工具说明、搬运中间数据和决定机械步骤。

## 七、面试中应避免的几个错误判断

1.  **“MCP 已经被 Skills 淘汰。”** 错。Skill
    是任务方法封装，不能凭空提供业务系统访问能力。
2.  **“Tool Search 就是 MCP 新协议。”**
    错。它是工具发现和延迟加载模式；MCP 提供基础工具目录和调用协议。
3.  **“Code Mode 不再需要 MCP Server。”** 错。Cloudflare 的实现仍然通过
    MCP 提供 `search` 和 `execute`，只是把业务操作组合放进代码执行环境。
4.  **“Code Mode 一定比 Tool Search 好。”** 错。两者解决的问题不同；Tool
    Search 仍可能是 Code Mode 的前置步骤。
5.  **“模型生成代码就能安全执行。”**
    错。必须有受控沙箱、权限隔离、网络限制、资源配额和审计。
6.  **“MCP Tasks 就是 Agent 的长期记忆或工作流引擎。”**
    错。它管理的是协议请求对应的异步任务生命周期。
7.  **“MCP 已经完整解决 Agent 身份委托。”** 错。2026 年官方路线图仍把
    Agent 身份和委托列为重点推进方向。

## 八、官方资料与延伸阅读

### MCP 官方资料

- [MCP 2026-07-28
  Specification](https://modelcontextprotocol.io/specification/2026-07-28)
- [The 2026-07-28 Specification Release
  Notes](https://blog.modelcontextprotocol.io/posts/2026-07-28/)
- [The New MCP
  Roadmap（2026-08-22）](https://blog.modelcontextprotocol.io/posts/mcp-roadmap/)
- [MCP Tasks
  Extension](https://tasks.extensions.modelcontextprotocol.io/specification/2026-07-28/tasks)

### Tool Search

- [Anthropic — Tool Search
  Tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool)
- [Anthropic — Manage Tool
  Context](https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-tool-context)

### Code Mode

- [Cloudflare — Code Mode: give agents an entire API in 1,000
  tokens（2026-02-20）](https://blog.cloudflare.com/code-mode-mcp/)
- [Cloudflare — Scaling MCP adoption: enterprise reference
  architecture](https://blog.cloudflare.com/enterprise-mcp)

### Agent Skills

- [Agent Skills — Specification](https://agentskills.io/specification)
- [Agent Skills — GitHub
  Repository](https://github.com/agentskills/agentskills)

## 关联资料与问答

- [MCP：协议原理与 Server 工程实践](#/doc/mcp-protocol-server-practice)
- [MCP 解决什么问题？Host、Client、Server 如何协作？](#/doc/q-mcp-role)
- [MCP 有哪些局限性？](#/doc/q-mcp-limitations)
- [有没有了解过替代传统 MCP 调用形式的方案？](#/doc/q-mcp-alternative-invocation)
- [Tool Search 和 MCP 2026 的 `server/discover` 有什么区别？](#/doc/q-mcp-tool-search-vs-discover)
- [Code Mode 为什么能减少模型往返？它的主要风险是什么？](#/doc/q-mcp-code-mode-tradeoffs)
- [MCP Tasks 扩展和 Agent 的长任务有什么关系？](#/doc/q-mcp-tasks-lifecycle)
- [MCP 为什么需要 Agent 身份和权限委托？](#/doc/q-mcp-agent-identity-delegation)
