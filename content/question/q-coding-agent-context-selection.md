{"id":"q-coding-agent-context-selection","title":"代码 Agent 为什么有时用按需搜索，有时需要建索引？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"比较精确查找、语义索引和工作树时效性。","tags":[],"related":["agent-framework-evaluation"],"stage":"技术选型","source":"本地面试问答与技术知识原稿 Q074、Q076、Q101；K189、K275","status":"initial","factStatus":"通用原理"}

## 参考回答

文件路径、符号名、错误串明确时，先用精确搜索定位，再读当前工作树的定义、调用者和测试。它对刚修改的文件有效，也容易追溯。需求只有语义描述、代码库巨大或资料跨仓时，可把语义索引用作候选生成，再回到正确版本核对定义和事实。

索引要处理更新延迟、分支和权限。给改动前后各建一组任务，比较漏找文件、上下文读取量、耗时和实际测试结果。通用取舍不会证明任一特定产品永远采用或拒绝某种检索。

详见[配套文章](#/doc/agent-framework-evaluation)。
