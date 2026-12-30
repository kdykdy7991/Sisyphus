{"id":"record-company-b-1","title":"某公司 B 一面","type":"record","category":"技术一面","date":"2026-12-18","summary":"某公司 B AI Agent 开发一面真实面经：项目经历、Harness 上下文管理与评测指标、工具权限、RAG 召回与模型微调对比。","tags":["面经","AI Agent","上下文管理","RAG","模型微调"],"related":["q-refold-vs-handoff","q-refold-evidence-safety","q-refold-batch-prefix","q-prefix-rewrite-miss","q-context","q-ctx-handoff","q-ctx-prefix-fold","q-cache","q-harness-tool-permissions","q-agent-completion-vs-usability","q-agent-sandbox-permission-layers","rag-hybrid-rrf","q-rag-evidence-integrity","q-llm-agent-model-eval","q-lc2390-remove-stars","q-project-progress-ownership","q-pi-harness-selection","q-task-session-decoupling"],"answerRefs":[{"id":"q-project-progress-ownership","questions":[1,3,4]},{"id":"q-pi-harness-selection","questions":[6,7]},{"id":"q-task-session-decoupling","questions":[8,9]},{"id":"q-refold-vs-handoff","questions":[10]},{"id":"q-refold-evidence-safety","questions":[11]},{"id":"q-refold-batch-prefix","questions":[12]},{"id":"q-prefix-rewrite-miss","questions":[13]},{"id":"q-harness-tool-permissions","questions":[14]},{"id":"q-agent-completion-vs-usability","questions":[15]}],"company":"某公司 B","role":"AI Agent 开发","round":"一面","result":"未记录","updatedAt":"2026-12-22T07:28:44.978Z"}

## 面试概况

2026-12-18 某公司 B 一面，岗位为 AI Agent 开发，面试约 63 分钟。前半段围绕候选人经历与两个项目展开，随后追问 Harness 平台的上下文管理、工具权限与评测指标，以及 RAG 召回、模型微调对比。面试反馈与结果未记录。

本篇依据面试转写稿整理，收录技术问答第 1–20 题及现场算法题，问题按面试顺序编号，括号内为录音时间点；反问环节与薪资沟通未收入本篇。

## 原始问答

### 经历与项目背景

1. 先做一个自我介绍。（01:04）
2. 看简历你毕业先做产培，然后做安卓，再到高精定位，去年底转 AI，这条线是怎么过来的？为什么现在才转 AI？（03:44）
3. 两个项目一个 3 月开始、一个 8 月开始，现在都还在做吗？（04:42）
4. 两个项目各自投了多少精力？团队大概怎么分工？（04:55）
5. 简历上没写 Python，平时 Python 写到什么程度？项目里的 vLLM 自动服务、数据清理脚本都是谁写的？（05:48）
6. 没有用 LangChain、LlamaIndex、Dify 这些框架，是用自建 Agent 是吧？（06:22）
7. 如果重新选，你还会这么做吗？（07:37）

### Harness 平台与卫星物联网故障诊断 Agent

8. 你写了任务与 session 解耦。如果不解耦会有什么问题？当时是怎么做解耦的？（07:47）
9. 具体是怎么做解耦的？实现方式是怎么做的？（10:24）
10. 上下文管理里，渐进式的局部折叠和跨轮次的 handoff 分别解决什么问题？（12:12）
11. 折叠的时候怎么保证模型不会丢失关键信息？（14:29）
12. 通过分块压缩减少前缀改写次数来降低 prefix cache 的影响，这里面的机制能不能说明一下？（15:34）
13. 为什么前缀改写会让 cache 失效？（17:27）
14. 工具权限是怎么控制的？如果某个工具会写数据库、会重启设备，Agent 自己决定调用，怎么保证它不出事情？（17:58）
15. 简历写到可用率 78.3%、任务完成率 98%，这两个指标分别代表什么含义？为什么会有差异？（19:57）
    - 追问：可用率是 200 条里有 78% 可用是吧？（22:05）
    - 追问：任务完成率呢？（22:23）
    - 追问：任务完成率是指在可用率里面还有一部分没完成任务，是这意思吗？（22:27）
16. 长工具轨迹的累计 token 降到基线 60%–67%，这个降低的相对基线是怎么算的？（23:30）

### RAG 与模型对比

17. RAG 用 BM25 加向量双路召回，再用 RRF 融合，为什么不用加权求和？（23:58）
18. RRF 的 K 值取的是多少？为什么这么取？默认的是多少还记得吗？（24:52）
19. 保留知识片段来源来提高诊断可追溯性，如果检索回来的片段相互矛盾怎么办？比如两个文档对同一个故障给出不同的处理建议。（25:58）
20. 千问 0.8B 做到 93%，比 27B 的 87% 还高，0.8B 怎么可能打败 27B？这个对比公不公平？你是怎么做的这个对比？（27:39）

### 现场算法题

21. **LeetCode 2390：从字符串中移除星号（Removing Stars From a String）。**（28:54–54:46）
    - 面试官通过会议聊天发送题目，要求共享屏幕在 LeetCode 完成；求职者完成并通过后口述思路，提到用左右标记遍历并把字符写入结果字符串，遇到星号时删除结果中的一个字符。
    - 面试官点评“能做出来就行，但可能想复杂了”，并提示用栈更简单：字符入栈，遇到星号就弹出栈顶，最后剩下的字符就是答案。
    - 详细解析见 [从字符串中移除星号](#/doc/q-lc2390-remove-stars)。

## 后续补充

- 面试反馈：未记录。
- 面试结果：未记录。
- 待补充：各题当时的实际回答要点、复盘与优化答法。
