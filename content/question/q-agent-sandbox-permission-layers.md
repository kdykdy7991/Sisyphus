{"id":"q-agent-sandbox-permission-layers","title":"沙箱、工具权限和人工审批分别保护什么？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"分清进程隔离、服务授权和用户确认，并验证拒绝确实生效。","tags":[],"related":["agent-sandbox-review"],"stage":"核心原理","status":"initial","source":"本地技术与面试问答原稿 Q035–Q040、Q122、Q136、Q210–Q212；K081–K090","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

工具授权决定身份能调用什么和读写哪些对象；人工审批确认此次用途和后果；沙箱限制进程可见资源与资源消耗。Namespace 隔离部分资源视图，cgroups 控制资源用量。Bubblewrap 可用于构造受限进程环境，Docker 还提供镜像与容器交付方式，实际隔离强度取决于挂载、网络、权限及宿主配置。远端服务和浏览器会话另有数据及授权边界。验证用测试身份、假凭据和隔离资源检查应该允许与拒绝的路径，审计也要核对下游真的没有副作用。

延伸阅读：[配套资料](#/doc/agent-sandbox-review)。
