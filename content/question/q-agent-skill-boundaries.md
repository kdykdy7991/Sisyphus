{"id":"q-agent-skill-boundaries","title":"什么样的工程流程适合做成 Agent Skill？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"将可复用工作方法写成按需加载、可验收的规则。","tags":[],"related":["spec-driven-agent-work"],"stage":"工程实践","source":"本地面试问答与技术知识原稿 Q101、Q102；K140、K143、K145、K255","status":"initial","factStatus":"通用原理"}

## 参考回答

反复出现、已有稳定方法和验收规则的工作适合做成 Skill。写明确触发条件、需要读取的输入、主流程、异常分支和完成条件，把长材料分开放，按需读取。临时偏好留在本次任务，组织级长期规则放在权威说明，强制授权和事务逻辑放在执行器。

做一个应该触发和一个不应触发的任务，验证结果质量、是否误触发以及维护成本。Skill 文件可以解释怎样使用工具，不等于授予工具权限。

详见[配套文章](#/doc/spec-driven-agent-work)。
