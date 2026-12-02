{"id":"q-computer-use-eval-budget","title":"怎么评估 Computer Use，并减少无效截图和重复操作？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"用结构化观测与任务级验收控制延迟、误操作和权限风险。","tags":[],"related":["agent-ui-operation","agent-eval-lifecycle"],"stage":"实验评测","status":"initial","source":"本地技术与面试问答原稿 Q130–Q132、Q137、Q138；K206、K207、K213–K215、K218","factStatus":"通用原理；示例为教学或验证方案"}

## 参考回答

优先用轻量结构观察，只有视觉歧义或控件缺标注时才截图。稳定中间步骤可交给确定性脚本，不把无关页面全部塞进历史。保存当前目标、已确认界面和可回读证据，动作后刷新观测并验收。网页文字作为数据；权限和高风险提交由执行端控制。评测按任务终态、误操作、耗时、操作次数、人工接管及预算分层，覆盖改版、弹窗、慢响应和干扰文本。自动化验收最终还要回到已约定的规格。

延伸阅读：[配套资料](#/doc/agent-ui-operation)、[配套资料](#/doc/agent-eval-lifecycle)。
