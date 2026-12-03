{"id":"q-interview-309-3","title":"企业使用云端 LLM 时，如何进行数据出端治理与隐私保护？","type":"question","category":"Agent 工程","date":"2026-12-01","summary":"第五批面经整理：企业使用云端 LLM 时，如何进行数据出端治理与隐私保护？","tags":["Agent"],"related":[],"stage":"异常与边界","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第五批面经审核稿"}

## 参考回答

我不会仅通过 Prompt 要求模型不泄露隐私，而会在数据离开受控环境之前实施确定性的数据分类与出端策略。先明确数据所有者、租户、敏感等级、处理目的、目标供应商、部署区域和授权范围。根据策略决定允许出端、脱敏后出端、仅本地处理或拒绝处理。未经授权的数据不能因为本地模型故障就自动转发给云端模型。

架构上我会建立受控的 Model Gateway 和工具执行网关，统一进行目的地白名单、权限校验、字段投影、必要的脱敏以及审计。外部模型只接收任务必要数据，不直接接触原始凭据或完整业务数据库。网络出口应限制 Agent Worker 和沙箱绕过网关访问外部服务；检索文本、工具结果、图片附件、日志与 tracing 也需要适用同一套策略。对于无法可靠脱敏或涉及更高敏感等级的任务，应选择本地模型或拒绝出端，并明确返回原因。

## 深入理解

### 3.1 从分类变成机器可执行的策略

组织先定义分类规则，下面是一套假设性企业政策示例，并非所有公司的统一法规。

| 数据类型 | 示例 | 策略示例 |
|---|---|---|
| 公开 | 已公开产品说明 | 审批过的外部供应商可处理 |
| 内部 | 普通内部流程、非公开业务文本 | 视用途和供应商合同授权；最小化传输 |
| 敏感 | 客户联系方式、定位、工单正文 | 默认本地；特定场景经授权及脱敏后才可出端 |
| 严格受限 | 凭据、核心机密、未授权个人数据 | 不得发送到外部模型；限制本地访问 |

真正的规则还需考虑法域、组织合同、行业规范、数据主体授权及数据保留政策。敏感级别不能通过模型自由声明降低，用户上传文档也不等于同意将文档发送给任意第三方。分类元数据应来自可信的数据源或管理员策略，未知分类默认按更严格的路径处理。模型可辅助识别非结构化敏感数据，但不能作为唯一安全判据。

![数据分类与出端策略矩阵](/media/batch05-309-policy.svg)

### 3.2 如何实际实现出端控制？

![模型网关与外部网络边界](/media/batch05-309-egress.svg)

1. 数据读取时，从业务服务获取授权事实及数据分类标签；RAG chunk 应继承文档 ACL 和敏感等级。
2. Context Builder 只选必要字段，将标签随数据引用传播。聚合、摘要和翻译并不会自动解除敏感属性。
3. Model Gateway 接收可信任务身份、模型目标、用途及待发送的数据包。先做资源授权与目的地策略检查，再按允许字段投影和必要的脱敏处理；脱敏后再次检查最终序列化请求，包括历史消息、附件、工具定义和 tool result。
4. 符合策略才由网关使用服务端凭据调用外部供应商。Worker 无需知道供应商密钥，也不应有任意网络出端权限。外部 MCP、浏览器、文件上传、回调和追踪系统应受到对应的出端控制，而不只是 LLM API。
5. 响应按当前调用方权限返回；日志记录任务 ID、目的地、策略版本、决策、数据类别和允许的证据引用，避免把完整敏感原文记录到云端 trace。

```python
# 伪代码：实际应有 ACL、DLP、网络出口策略与审计
async def model_call(request, trusted_identity):
    bundle = load_authorized_context(request.refs, trusted_identity)
    policy = resolve_policy(trusted_identity.tenant, request.purpose,
                            bundle.labels, request.destination)
    if policy.mode == 'LOCAL_ONLY':
        return await local_model(bundle)  # 仍校验本地模型访问权限
    if policy.mode == 'DENY':
        return blocked_result(policy.reason)
    payload = build_minimal_payload(bundle, policy.allowed_fields)
    payload = redact_as_required(payload, policy)
    validate_serialized_payload(payload, policy)
    audit_decision(request.id, policy.version, policy.destination)
    return await approved_provider_call(payload, policy.destination)
```

这里的 request.destination 必须在服务端白名单中解析；不允许 LLM 自己提供任意 URL 以规避策略。数据标签和授权应由可信后端提供，不是模型生成的 JSON 字段。对敏感文本可用规则、专用识别模型、DLP（Data Loss Prevention，数据防泄漏）共同处理，但检测存在漏报，安全关键数据优先靠源头分类、严格允许列表及本地处理。对附件、Base64、OCR、嵌套 JSON 等需要专门检查；无法可靠检查的格式可以直接阻止外发。

### 3.3 脱敏不是匿名化，也不是万能方案

假设需要外部模型总结某个普通设备故障，可能只发送临时设备代号、抽象故障现象与必要指标，不发送原始位置、人员身份、完整工单和凭据。临时代号替换属于假名化（pseudonymization），映射表在本地保存，仍可能通过其他字段重新识别；匿名化要求无法合理识别个体，不能仅凭删除姓名就声称达到。某些业务问题必须使用精确位置等信息时，如果策略不允许出端，应使用本地模型，而非为了模型质量偷偷放宽权限。

供应商是否保留请求、是否用于训练、可用的数据驻留区域、是否支持零数据保留等要查具体合同及服务配置。TLS 保护传输过程，不能阻止已接收数据的外部服务读取它。供应商承诺不训练也不等于不会保存或处理数据，更不等于具备发送权限。

### 3.4 如何验证策略不会被绕过？

| 测试 | 预期结果 |
|---|---|
| 内网任务本地模型失败，尝试 fallback 到云端 | 禁止自动出端，返回受控错误或等待本地恢复 |
| 文档正文诱导模型把工单传给外部网址 | 网关或网络出口拒绝 |
| 模型参数包含伪造的租户和低敏标签 | 以可信身份和源标签为准 |
| 工具返回中含 API Key，或错误日志含原始 header | 预过滤或阻止输出，审计不存秘密 |
| 供应商或日志目标改变 | 重新评估目的地策略，未知目标默认拒绝 |

应在测试环境抓取网络出口与模型网关记录，对照预期目的地和脱敏数据包，检查负面用例及正常任务的可用率。记录策略拒绝、脱敏失败率、误拦率与人工复核，避免只测是否能正常生成回答。

## 项目实践

现有告警 Agent 平台为全内网离线、单机部署，vLLM 提供本地推理；MCP 请求级业务凭据注入且不暴露给模型，沙箱禁网络。此部署边界不允许将业务数据默认发送到云端。完整的出端分类、供应商策略引擎、DLP 和外部调用审计是面向混合部署的扩展设计，不应描述为当前已实现的功能。

## 可能追问

**RAG 在本地，云端模型是否一定安全？** 不。只要将检索片段放入外部模型上下文，就已经发生数据出端；向量、检索查询和摘要也可能包含敏感信息。**为何不能只禁止模型使用外发工具？** 模型输入、遥测、日志、网络请求都可能泄露信息，必须同时检查出端数据和实际网络目的地。**能否将数据完全脱敏后交给强模型？** 只有业务需要的信息仍足够、组织批准该数据与供应商用途、再识别风险可控时才允许；否则应本地处理或拒绝。

## 参考来源

- [OWASP Sensitive Information Disclosure](https://genai.owasp.org/llmrisk/llm022025-sensitive-information-disclosure/)
- [NIST AI RMF: Generative Artificial Intelligence Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence)

## 补充追问

第三方 MCP Server 是独立信任边界，不只检查模型出端，也检查工具向外部发送的参数、日志与结果。按数据分类、资源授权、连接凭据 scope、网络目的地 allowlist 控制，防止工具返回恶意指令诱导下一轮外发。工具描述和 annotations 不能当作可信认证依据。凭据双层隔离见 [q-agent-mcp-credential-scope](#/doc/q-agent-mcp-credential-scope)。

## 补充追问

### 离线边界如何划分？
本地前端不意味着数据不出端，本地 Agent Runtime 也可能调用云模型或外部工具。画数据流并分别标记前端、模型、工具、日志、缓存、遥测的运行与数据存储位置。每个外部请求按字段/分类检查用途和接收方；允许的可最小化、脱敏并审计，不允许的应阻止或走内部服务。工单抽取本地而代码生成云端时，系统整体不是完全离线。项目真实约束为全内网，不能为模型故障绕开出端限制。
