{"id": "q-agent-skill-eval-loop", "title": "怎么判断一个 Skill 真的有用？如何设计 Skill 的评测与迭代流程？", "type": "question", "category": "Agent 工程", "date": "2026-12-05", "summary": "评测驱动开发：先建 eval 再写指令。讲清 eval 结构、baseline、Claude A/B 双实例、官方内置评测能力的时间线与三个测试维度。", "tags": ["Agent Skill", "评测", "eval", "迭代"], "related": ["agent-skill"], "stage": "实验评测", "status": "initial", "source": "用户提供的《3 SKILL》章节截图；补充 Anthropic skill-creator 的 Evaluation and Iteration 指引、2026-03-03 官方博客（经第三方翻译转述）；核验日期 2026-12-05", "factStatus": "eval 结构与评测流程来自官方指引；官方内置能力的时间线经第三方翻译转述；用例分类与触发测试规模来自第三方整理", "updatedAt": "2026-12-05T23:58:00.000Z"}

## 考察知识点

- 「触发了」不等于「做对了」；缺 baseline 无法判断增益
- 评测驱动开发五步：识别缺口、建 eval、建 baseline、写最小指令、迭代对照
- eval 的四字段结构与 `expected_behavior` 的写法要求
- 最小三类用例（basic / edge / error）与三类无效用例
- Claude A / Claude B 双实例模式与「必须用全新会话」的原因
- 官方内置评测能力的时间线（2026-03 起）
- 三个测试维度：触发、功能、性能
- 常见误区：凭感觉判断、用作者会话测、只看输出不读轨迹

## 参考回答

最常见的错误认知是：看到 Skill 被触发、输出看起来像样，就认为它有效。这条路上有三个陷阱。触发只说明 `description` 起了作用，输出质量完全是另一回事。效果全凭感觉受确认偏见影响——人天然倾向于看到自己想看到的结果。没有 baseline 就无法判断 Skill 带来的是增益还是只改变了风格。

我的做法是评测驱动开发，官方强调的一句话是「在写大段文档之前先建评测」。流程是五步。第一，不加载 Skill 让模型裸跑代表性任务，记录它在哪里吃力、缺什么信息、重复做了什么。第二，针对这些缺口构建至少 3 个场景作为 eval。第三，测不加载 Skill 时的表现，建立 baseline。第四，只写刚好能补上缺口、通过评测的最小指令，克制过度规范化。第五，执行评测、与 baseline 对比、精炼。

eval 的结构是四个字段：`skills` 指定被测 Skill，`query` 是用户会真实发送的任务提示，`files` 是提供的测试文件路径，`expected_behavior` 是具体且可验证的预期行为列表。**关键在 `expected_behavior` 必须可核对**——官方示例写的是「读完全部页面」「把提取结果保存到 `output.txt`」「格式清晰可读」，写成「正确处理 PDF」等于没写。

最小用例集覆盖三类：basic case 是最常见的使用场景，edge case 是棘手或不常见的场景，error case 是输入非法或异常时。同时要主动避免三类无效用例：基础模型本来就能答对的（测不出 Skill 价值）、需要 Skill 之外信息的（测的是基础模型）、预期输出会随时间变化的（很快失效）。难度也要分层，至少包含一条 Skill 不太可能完美处理的用例，否则评测集只会给出虚高的通过率。

迭代方式用 Claude A / Claude B 双实例。A 是协作者，帮你设计与精炼 Skill；B 是加载了 Skill 的全新实例，在真实任务中执行并暴露缺口。**必须用全新实例**——如果用写 Skill 的那个会话去测，它脑子里还残留着作者上下文，会自动脑补指令里的漏洞，那些你在对话里说过但没写进 `SKILL.md` 的信息会被它当成已知。反馈必须是具体观察，不能说「它没 work」，要说「Claude B 在区域报告里忘了过滤测试账号，尽管 skill 里提到了过滤」。

官方能力有变化，引用旧材料必须标注时间。2026-03 之前确实没有内置评测工具；之后 skill-creator 已支持 eval 编写辅助、benchmark 模式（跟踪 eval 通过率、耗时、token 用量三个指标，数据存本地可接 dashboard 或 CI）、多 agent 并行评测（每个 agent 有干净上下文与独立统计，避免上下文交叉污染）、comparator agent 盲评（两个版本或 Skill 与无 Skill，由不知道哪个是哪个的评判 agent 打分）、description 优化建议。

官方给出 eval 的两个核心用途正好对应生命周期管理：捕捉质量回退（模型与基础设施演进后上个月跑得好的 Skill 今天可能表现不同）；判断模型能力是否已超越 Skill（基础模型不加载 Skill 也能通过 eval，说明技巧已被吸收）。

三个测试维度：触发测试看是否在正确时机加载；功能测试看输出是否符合预期、API 是否正确调用、错误处理与边界是否覆盖；性能测试对比有无 Skill 时用户介入次数、API 调用失败次数、Token 消耗是否下降。性能测试最容易跳过，也最能暴露「看起来有用其实没用」的 Skill。

## 深入理解

### eval 结构示例

```json
{
  "skills": ["pdf-processing"],
  "query": "Extract all text from this PDF file and save it to output.txt",
  "files": ["test-files/document.pdf"],
  "expected_behavior": [
    "Successfully reads the PDF file using an appropriate PDF processing library or command-line tool",
    "Extracts text content from all pages in the document without missing any pages",
    "Saves the extracted text to a file named output.txt in a clear, readable format"
  ]
}
```

### 三类最小用例

| 类型 | 目的 | PDF Skill 示例 |
| --- | --- | --- |
| basic case | 最常见的使用场景 | 「提取这个 PDF 的文本」→ 正确返回全部文本 |
| edge case | 棘手或不常见的场景 | 「提取这份扫描件 PDF 的文本」→ 使用 OCR 或明确报告这是图片型文档 |
| error case | 输入非法或异常时 | 「提取这份损坏的 PDF」→ 优雅报错，不崩溃 |

### 官方内置能力（2026-03 起）

| 能力 | 作用 |
| --- | --- |
| eval 编写辅助 | 定义测试提示（可附文件）并描述好的输出，自动判定是否达标 |
| benchmark 模式 | 跟踪 eval 通过率、耗时、token 用量；数据存本地，可接 dashboard 或 CI |
| 多 agent 并行评测 | 每个 agent 有干净上下文与独立统计，避免上下文交叉污染 |
| comparator agent | 盲评两个版本或 Skill 与无 Skill，消除确认偏见 |
| description 优化建议 | 分析描述与样本提示，减少假阳性与假阴性 |

官方案例：PDF Skill 在处理非可填写表单时表现很差，模型需要在没有字段引导的情况下把文本放到精确坐标，基本靠猜。eval 定位到失败点后，修复方案是把定位锚定到提取出的文本坐标上。

### 官方检查清单中的测试项

至少创建 3 个 eval；用所有目标模型测试（Haiku、Sonnet、Opus）；在真实使用场景中测试，而不只是理想环境；收集并整合团队反馈。

## 可能追问

**Q1：为什么需要 comparator agent 盲评？**

因为人评价自己优化后的 Skill 时会不自觉带偏见——「我改了肯定更好吧」。盲评让评判 agent 在不知道哪个是哪个的情况下打分，能给出更诚实的结论。这也是为什么 benchmark 的三个指标要一起看：只通过率提升但 token 翻倍，同样是回退。

**Q2：eval 多久要重跑？**

把它当持续回归的基础设施，不是一次性验收。触发点是：换模型、改 Skill、升级依赖、流程变更。另外 eval 本身会陈旧，预期输出会随时间变化的用例要定期清理，否则评测集会逐渐失去判别力。

**Q3：只看最终输出够不够？**

不够。读执行轨迹才能揭示 Skill 是在帮忙还是在帮倒忙。典型信号包括：模型在多个方案间反复尝试（指令太笼统）、照做了不适用的规则（章节范围太宽）、引用文件从未被读或被反复读（引用组织有问题）、在选项间花大量 token 权衡（并列选项太多）。

## 参考来源

- Anthropic skill-creator 的 Evaluation and Iteration 指引
- [Improving skill-creator: Test, measure, and refine Agent Skills](https://www.anthropic.com/news)（2026-03-03，经第三方翻译转述）
- [Anthropic — Equipping agents for the real world with Agent Skills](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)
- 第三方整理的用例分类与触发测试实践（已标注为非官方标准）

> 公开资料核查日期：2026-12-05。官方内置评测能力的具体功能描述来自第三方对官方博客的翻译转述，未直接核验官方原文。
