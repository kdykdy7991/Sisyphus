{"id": "q-mcp-version-compat", "title": "第三方 MCP Server 与客户端版本不一致，怎样判断能否接入？", "type": "question", "category": "工具调用与能力扩展", "date": "2026-12-01", "summary": "对比握手版与请求级版本声明，验证实际能力与降级路径。", "tags": ["MCP", "工具接入"], "related": ["mcp-transport-versioning"], "stage": "异常与边界", "status": "initial", "factStatus": "通用原理", "source": "K028、外部面经 12 第 156 题，按 MCP 官方版本规范核对", "parent": "q-mcp-transport-choice"}

## 参考回答

我先确认双方真正实现的协议版本和传输类型。以 2025-11-25 为例，客户端通过 initialize 提议一个版本，Server 回应一个它支持的版本。客户端确认能用这个版本后完成初始化，并按能力声明调用。2026-07-28 把版本和客户端能力放到每个请求里，也可以先通过 server/discover 获取服务端支持情况。如果回退到握手版，走对应的初始化流程。

然后用实际请求验证需要的方法。比如能列出工具，未必支持应用还依赖的额外功能。可选功能缺失就关闭对应入口，核心功能不能用就明确报不兼容。排查时分别记录传输、版本、能力和授权结果。
