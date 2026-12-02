{"id":"q-pi-session-recovery-compaction","title":"Pi 的会话分支和上下文压缩解决什么问题？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"区分会话历史的保存、当前分支选择和模型可见摘要。","tags":[],"related":["ctx-compaction","agent-framework-evaluation"],"stage":"实现机制","status":"initial","source":"本地技术与面试问答原稿 Q186、Q187；K257–K259、K263","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

Pi 文档描述压缩时为早期消息生成摘要并保留最近消息。会话记录保存用于回读的历史，切换分支会改变新一轮取用的历史路径；分支摘要可以提供离开的分支背景。会话的回退或分支不意味着文件、数据库和远端工具副作用也恢复了。需要恢复工作区时，另核对版本控制和实际资源状态。

验收可在一个临时会话放入很早的一条约束，分别比较压缩后与换分支后模型可见消息及原历史能否回读。细节按安装版本核对，不背默认阈值。[Pi 压缩文档（2026-12-02 查阅）](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/compaction.md)。

延伸阅读：[配套资料](#/doc/ctx-compaction)、[配套资料](#/doc/agent-framework-evaluation)。
