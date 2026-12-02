{"id":"q-computer-use-deployment-boundary","title":"Computer Use 放本地还是云端，什么时候该用 API 或脚本替代？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"比较部署身份和环境边界，选择可验证且成本可控的操作方式。","tags":[],"related":["agent-ui-operation","agent-sandbox-review"],"stage":"技术选型","status":"initial","source":"本地技术与面试问答原稿 Q125、Q133–Q136；K204、K205、K208、K213、K215、K217","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

有稳定、授权明确的接口优先验证 API；固定页面路径可用脚本；只有界面变化且需要观测决定下一步时才考虑模型操作 UI。本地会话可接触真实设备和个人数据，权限边界更依赖本机隔离。云端环境可复制、便于审计，但仍须配置身份、网络和凭据。Shell 沙箱不等同于浏览器会话隔离，远端权限和用户确认独立校验。接入应从只读状态、白名单环境及可验证结果开始。

延伸阅读：[配套资料](#/doc/agent-ui-operation)、[配套资料](#/doc/agent-sandbox-review)。
