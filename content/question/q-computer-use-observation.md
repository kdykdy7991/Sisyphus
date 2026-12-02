{"id":"q-computer-use-observation","title":"Computer Use 什么时候读无障碍树，什么时候看截图？","type":"question","category":"Agent 工程","date":"2026-12-02","summary":"比较语义表示和视觉观测的盲区，并避免在过期画面上操作。","tags":["Computer Use","无障碍树"],"related":["agent-ui-operation"],"stage":"技术选型","status":"initial","source":"本地面试问答 Q126–Q129；技术知识 K206–K213","factStatus":"通用原理"}

## 参考回答

有可信无障碍结构时先读树，按控件角色、名称、状态定位，较容易排除隐藏或禁用目标。对画布、自绘表格、视觉遮挡或缺标注控件再读截图。Web 里还可以用 DOM 检查结构和属性，但仍需验证元素可见且可操作。

截图定位时记录裁剪、缩放和坐标系。动作绑定当前快照，界面状态变化后重新观察。关键提交后核对页面状态或业务结果，不能仅以点击请求返回成功为准。
