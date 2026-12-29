{"id":"q-coding-agent-eval-metrics","title":"如何实现 Agent 评测指标计算器？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 EM、token F1 与 pass@k 评测指标：EM 支持 SQuAD 风格文本归一化与多参考答案取最大；token F1 用 Counter 多重集交集按 2c/(N+M) 计算并正确处理空集；pass@k 采用 HumanEval 组合数无偏估计 1-C(n-c,k)/C(n,k) 按任务宏平均，并明确数据集、解码温度、判定器与 pass^k 的指标口径。","tags":["手撕算法","AI 工程","F1","Exact Match","Pass@K"],"related":["q-agent-eval-repeated-runs","q-agent-eval-system-metrics","q-tool-call-eval"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 69 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（实现 EM、token F1、pass@k；说明数据与指标口径）取自原题面；EM 与 token F1 采用 SQuAD 归一化与多重集重叠口径，pass@k 采用 Chen et al. 2021 (HumanEval) 无偏估计公式。","updatedAt":"2026-12-29T05:48:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-agent-eval-metrics`
- **对应原题**：无，工程实现题
- **考点**：F1、Exact Match、Pass@K
- **优先级**：A
- **练习要求**：实现 EM、token F1、pass@k；说明数据与指标口径
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/12_eval_metrics.py)

### 题目描述

实现三个基础指标函数和对应的数据集平均函数（纯 Python 标准库）：

1. `exact_match(pred, gold)`：精确匹配（EM）。先把文本做归一化（转小写、标点替换为空格、去英文冠词 `a/an/the`、连续空白压缩为单个空格），归一化后完全相等返回 `1`，否则返回 `0`。`gold` 支持传字符串或**多个参考答案列表**，只要命中任意一个参考答案就记 1。
2. `token_f1(pred, gold)`：Token 级 F1。用归一化后的文本按空格切成 token（默认分词口径），统计预测与参考答案共有的 token 数，计算精确率 P、召回率 R 及 F1，取值 $[0, 1]$。`gold` 同样支持多参考答案（取其中 F1 最高分）。
3. `pass_at_k(tasks_trials, k)`：数据集级 `pass@k`。`tasks_trials` 是列表的列表，外层每项代表一道评测任务，内层是该任务跑 $n$ 次得到的布尔结果列表（`True` 表示这次通过），要求每道题的采样次数 $n \ge k$（否则抛 `ValueError`）。按 **HumanEval 无偏估计公式**先算每道题的 pass@k，再对所有任务取平均（宏平均）。若任务集为空也抛 `ValueError`。
4. 附带数据集级平均函数 `mean_exact_match(preds, golds)` 和 `mean_token_f1(preds, golds)`，对 $N$ 个样本分别求指标再除以 $N$（`preds` 与 `golds` 长度不一致或为空抛 `ValueError`）。

**示例**：

- `exact_match("The cat.", "cat")` → `1`；`exact_match("cats", "cat")` → `0`（词形不同 EM 不容忍）。
- `token_f1("quick brown fox jumps", "the quick brown fox")` → `6/7 ≈ 0.8571`（下面手算）。
- 两道题的采样结果 `[[True, True, False, False, False], [True, False, False, False, False]]`（每题 $n=5$，$c$ 分别为 2 和 1）：`k=1` 时 `pass@1 = 0.3`，`k=2` 时 `pass@2 = 0.55`。

## 题目分析

### 1. EM 和 token F1：一个「全对才算对」，一个「沾边给部分分」

短答案问答（如 RAG 抽取答案、事实问答）最常拿来给标准答案比对的是这两个指标：

- **EM（Exact Match）**：非 0 即 1。为了防止大小写、末尾句号、英文冠词这种表面差异把正确答案判成错，比对前先做**归一化**。本题归一化规则固定为 4 步：小写 → 标点替换为空格（替换成空格而不是删掉，避免 `"hello-world"` 粘连成 `"helloworld"`）→ 去掉独立单词 `a`/`an`/`the` → 空白压缩。
  - 注意 EM 的严格性：`"cats"` 和 `"cat"` 归一化后不相等，EM 记 0。它很适合「答案必须是某个特定实体/编号」的场景，对自然语言改写的容忍度很低。
  - **多个参考答案**：一个问题可能有多个正确表述（如 `"北京"` 和 `"北京市"`），取 `max`（命中任一即 1）是 SQuAD 的标准做法。
- **Token F1**：把预测和答案各看成「词的袋子（多重集）」，算重合度。设预测有 $N$ 个 token，参考答案有 $M$ 个 token，两边共同拥有的 token 数（重复词按两边最小出现次数算）为 $c$，则：

  $$
  P = \frac{c}{N}, \qquad R = \frac{c}{M}, \qquad F1 = \frac{2PR}{P + R} = \frac{2c}{N + M}
  $$

  注意最右边化简出的 $\frac{2c}{N+M}$ 和 $\frac{2PR}{P+R}$ 完全等价，代码里直接写 `2 * common / (len(p_tokens) + len(g_tokens))` 最简洁，还少算两次除法。

手算例题：预测 `"quick brown fox jumps"`（4 个 token），参考答案 `"the quick brown fox"`（去掉冠词 `the` 后剩 `"quick brown fox"`，3 个 token）。共同 token 为 `quick`、`brown`、`fox`，$c = 3$。

- $P = 3/4 = 0.75$，$R = 3/3 = 1.0$；
- $F1 = 2 \times 3 / (4 + 3) = 6/7 \approx 0.8571$。

两个边界细节：

- **为什么共同词数要用 `Counter` 交集而不是 `set`**：如果模型车轱辘话重复刷 `"cat cat cat cat"` 而答案只有 `"cat"`，用 `set` 交集算出来 $c=1$，但若分母不小心处理就会给高分；用 `Counter(p) & Counter(g)` 会对每个词取 `min(预测次数, 答案次数)`，重复刷词既多占分母（$N$ 变大）也不多拿分子（$c$ 被压在 `min`），F1 自然掉下去。
- **空输入一律记 0 分**：只要预测或参考答案有一边的 token 列表为空，直接返回 `0.0`。这样既避免了除以 0，又守住「空预测绝不能白捡分」的底线——注意英文冠词 `"a"` 被归一化删掉后也会变成空列表，所以更不能写成「两边都空就给 1 分」。

### 2. pass@k：给 k 次机会，「至少成功一次」的概率

Agent 和大模型都有随机性，同一个任务跑 $k$ 次可能过也可能不过。`pass@k` 的定义是：**每道题允许独立采样 $k$ 个结果，只要其中至少 1 个通过测试，这道题就算通过**，最后对所有题取平均通过率。

先推一道具体题（$n$ 次独立采样里已知有 $c$ 次正确、$n-c$ 次错误）的估算公式——HumanEval 论文的无偏估计：

$$
\text{pass@}k = 1 - \frac{\binom{n-c}{k}}{\binom{n}{k}}
$$

这个公式在说什么？它在算 **$1 - P(\text{随机抽 } k \text{ 个，全部抽错})$**：

- 从总共 $n$ 个结果里**不放回地**随机抽 $k$ 个，总抽法数是组合数 $\binom{n}{k}$；
- 只从 $n-c$ 个错误结果里抽 $k$ 个（全抽错）的抽法数是 $\binom{n-c}{k}$；
- 两者相除就是「一次都蒙不对」的概率，用 1 减掉就是「至少蒙对一次」的概率。

举个 $n=5, c=2$ 的例子手算各档 pass@k：

- $k=1$：$1 - \frac{3}{5} = 0.4$（就是单次成功率 $c/n$）；
- $k=2$：$1 - \frac{\binom{3}{2}}{\binom{5}{2}} = 1 - \frac{3}{10} = 0.7$（抽 2 个全错的概率只有 $3/5 \times 2/4 = 0.3$）；
- $k=5$：错误结果总共只有 3 个（$n-c=3$），抽满 5 个不可能全错，直接得 **$1.0$**（代码里遇到 `n - c < k` 直接返回 `1.0`，既省循环又避开组合数分子为 0 的边界）。

把组合数比值写成循环连乘 `Π_{i=0}^{k-1} (n - c - i) / (n - i)` 还有一个好处：不用真的去算巨大的阶乘整数，纯浮点乘 $k$ 次就能得出概率。

最后数据集层面：**每道题先各自算出 pass@k，再对题目数求算术平均**（宏平均 macro average）。不要把所有题目的样本混在一起算总成功率，否则样本量大的题会绑架整体分数。

### 3. 数据与指标口径（题目明确要求说明）

跑出来一个小数不代表什么，只有把口径固定并写进报告，数字才有可比性。评测报告至少要交代这 5 件事：

1. **数据集口径**：测试集名称与版本、题目总数 $N$、难度/场景分层分布（如简单单步工具调用 vs 多步复杂推理占比）、是否剔除了训练数据污染；不要悄悄删掉失败的脏样本来美化通过率。
2. **采样与解码口径**：每题采样次数 $n$ 必须固定且各题一致（本题 `pass_at_k` 检查 `n >= k`），**解码温度 `temperature`、top-p、最大 Token 数必须写明**——`temperature=0`（贪心）和 `temperature=0.8` 的 pass@1 相差很大，混着报等于造假；Prompt 模板与可用工具列表也要固定版本。
3. **判定口径（怎么算 True）**：EM/F1 的文本归一化与分词规则必须写清（比如中文按空格切分在没分词时等同于整句一个 token，必须注明分词器或按字切口径）；pass/fail 的判定器是什么（跑单元测试？校验数据库最终状态？LLM-as-Judge 打分？）以及判定器自身的版本。
4. **pass@k 公式的口径**：明确报告用的是 **HumanEval 无偏估计** `1 - C(n-c,k)/C(n,k)`，而不是「只跑一遍随机抽 k 个看有没有中」的单次蒙特卡洛经验值（方差大很多），也不是「同 prompt 跑 k 次重试取最好成绩再算 0/1」（没有除以组合概率平滑）。
5. **区分 `pass@k` 和 `pass^k`**：这两个符号长得像但含义相反！`pass@k` 是「给 k 次机会**至少过一次**」的概率（越高说明兜底/抽卡能力强）；而一致性指标（常写作 pass^k 或 all-pass rate）是「连跑 k 次**每一次都过**」的概率（越高说明模型越稳定可靠）。企业级严肃 Agent 往往更关心后者——一次抽中不够，天天用都得对。

![三栏展示三种指标：左栏 EM 归一化规则与两例得分对比；中栏 Token F1 用韦恩图展示预测 4 个词与答案 3 个词重叠 3 个，公式 2c/(N+M)=6/7；右栏 pass@k 用 5 个圆点（2 绿 3 红）展示无偏公式 1-C(n-c,k)/C(n,k)，列出 n=5,c=2 时 pass@1=0.4、pass@2=0.7、pass@5=1.0 并对比 pass^k 概念](/media/q-coding-agent-eval-metrics.svg)

图 1　三个指标各看什么：EM 看完全一致，Token F1 看重合程度，pass@k 看 k 次机会内至少一次命中的概率。

## 参考回答

```python
import re
from collections import Counter


def normalize_text(text):
    """口径：转小写 -> 标点替换为空格 -> 去英文冠词 a/an/the -> 压缩空白。"""
    text = text.lower()
    # 保留字母、数字、下划线、空白与常用汉字，其余标点字符换成空格避免粘连
    text = re.sub(r"[^\w\s\u4e00-\u9fff]", " ", text)
    text = re.sub(r"\b(a|an|the)\b", " ", text)
    return " ".join(text.split())


def tokenize(text):
    # 默认口径：归一化后按空格分词；中文未分词评测需先换成分词器或按字切
    return normalize_text(text).split()


def exact_match(pred, gold):
    golds = [gold] if isinstance(gold, str) else gold
    pred_norm = normalize_text(pred)
    return int(any(pred_norm == normalize_text(g) for g in golds))


def _single_f1(pred_tokens, gold_tokens):
    if not pred_tokens or not gold_tokens:
        # 空预测一律 0 分（冠词 a 被删掉后也会变空列表），同时避免除零
        return 0.0
    # Counter 的 & 按每个词取 min 出现次数，防止重复堆词刷重叠分
    common = sum((Counter(pred_tokens) & Counter(gold_tokens)).values())
    return 2 * common / (len(pred_tokens) + len(gold_tokens))


def token_f1(pred, gold):
    golds = [gold] if isinstance(gold, str) else gold
    p_tokens = tokenize(pred)
    # 多个参考答案时取最高 F1（SQuAD 惯例）
    return max((_single_f1(p_tokens, tokenize(g)) for g in golds), default=0.0)


def mean_exact_match(preds, golds):
    if not preds or len(preds) != len(golds):
        raise ValueError("preds 与 golds 必须非空且长度一致")
    return sum(exact_match(p, g) for p, g in zip(preds, golds)) / len(preds)


def mean_token_f1(preds, golds):
    if not preds or len(preds) != len(golds):
        raise ValueError("preds 与 golds 必须非空且长度一致")
    return sum(token_f1(p, g) for p, g in zip(preds, golds)) / len(preds)


def estimate_pass_at_k(n, c, k):
    """单题无偏估计：n 次采样中 c 次正确，估计 pass@k。"""
    if k < 1 or k > n:
        raise ValueError(f"无偏估计要求 1 <= k <= n，收到 k={k}, n={n}")
    if n - c < k:
        # 错误样本数不够抽满 k 个，任意抽 k 个必有对的
        return 1.0

    # C(n-c, k) / C(n, k) = ∏_{i=0}^{k-1} (n - c - i) / (n - i)
    prob_all_wrong = 1.0
    for i in range(k):
        prob_all_wrong *= (n - c - i) / (n - i)
    return 1.0 - prob_all_wrong


def pass_at_k(tasks_trials, k):
    """tasks_trials: 每题一组布尔采样结果，如 [[True, False, ...], ...]。宏平均。"""
    if not tasks_trials:
        raise ValueError("任务集不能为空")

    scores = []
    for trials in tasks_trials:
        n = len(trials)
        c = sum(1 for x in trials if x)
        scores.append(estimate_pass_at_k(n, c, k))  # 某题 n < k 会在此抛 ValueError
    return sum(scores) / len(scores)
```

几个容易写错的点：

- **`gold` 兼容字符串或列表**：用 `isinstance(gold, str)` 先判断再包列表，千万别直接 `for g in gold:`——如果传进来的是字符串 `"cat"`，迭代出来的会是 `'c'`、`'a'`、`'t'` 三个单字符。
- **无偏公式为什么要求所有题 `n >= k` 且不足时报错**：如果第 1 题跑了 $n=5$、第 2 题只跑了 $n=2$，而你偷偷对第 2 题用 `min(n, k)` 按 $k=2$ 算，两题报的就不是同一个 `pass@k` 指标了。宁可抛 `ValueError` 暴露样本量不足，也不悄悄改口径。
- **连乘组合概率而不是直接算 `math.comb`**：虽然 Python 的 `math.comb` 支持大整数不会溢出，但写成 `(n - c - i) / (n - i)` 连乘在 `n` 很大（比如上万次仿真采样）时避免了大整数运算开销，数学上也完全等价。

## 复杂度分析

设文本平均 token 数为 $M$，样本数为 $N$，评测任务数为 $T$，每题采样次数为 $n$，要求的 $k \le n$。

| 函数 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `normalize_text` / `tokenize` | $O(L)$ | $O(L)$ | $L$ 为文本字符长度：正则扫描与 `split` 各一遍；生成新字符串与 token 列表 |
| `exact_match`（单个 gold） | $O(L)$ | $O(L)$ | 归一化预测与参考答案后做一次字符串相等比较（字符串比较本身最坏 $O(L)$，相等前缀才逐字符比） |
| `_single_f1` | $O(M)$ | $O(U)$ | 建两个 `Counter` 各扫 $O(M)$ 个 token；`&` 遍历较小 Counter 的 $O(U)$ 个不同键（$U \le M$），空间为哈希表大小 |
| `estimate_pass_at_k` | $O(k)$ | $O(1)$ | 循环连乘 $k$ 次浮点乘法，无额外列表分配（`n - c < k` 提前返回是 $O(1)$） |
| `pass_at_k`（数据集级） | $O(T \cdot (n + k))$ | $O(1)$ 额外空间 | 对 $T$ 道题各统计一次 $n$ 个布尔值里的 `True` 个数（$O(n)$），再跑 $O(k)$ 连乘并累加平均；`scores` 列表虽长 $T$，但也可改成累加变量做到严格 $O(1)$ 额外空间 |

## 关键知识点与面试追问

### 1. Token F1 拿满分就一定代表答对了吗？

不一定，它有明显的结构性盲区，面试时能举反例最直观：

- **完全不看词序（Bag-of-Words）**：预测 `"猫 吃 鱼"`，参考答案 `"鱼 吃 猫"`——两边 token 多重集一模一样，F1 算出 **1.0 满分**，但意思南辕北辙！同样地，`"A 公司收购 B 公司"` 和 `"B 公司收购 A 公司"` 的 token F1 也是 1.0。
- **不认同义词与改写**：参考答案写 `"轿车"`，模型答 `"小汽车"`，一个字都不重合时 Token F1 是 0，但人看意思完全对。EM 对改写更是 0 容忍。

所以 EM 和 Token F1 只适合**答案形态高度收敛的短答案抽取任务**（如人名、日期、具体数值实体抽取）。对于开放式总结、长文本报告或多步骤任务结果，通常要用规则断言（检查关键字段/数据库状态）、 embedding 语义相似度辅助，或经过人工校验的 LLM-as-Judge 来评，不能指望 Token F1 一把尺子量到底。

### 2. 为什么不用更直觉的 `1 - (1 - p̂)^k` 估 pass@k，非要用组合数公式？

直觉公式 `1 - (1 - p̂)^k`（其中 $\hat{p} = c/n$）假设每次试验都以固定成功率 $\hat{p}$ **独立同分布**抽取。问题在于：我们手里并没有真实成功率 $p$，只有从这 $n$ 次试验里估出来的样本比例 $\hat{p}$。用这个有噪声的 $\hat{p}$ 去代入非线性函数 $f(\hat{p}) = 1 - (1 - \hat{p})^k$，算出来的期望**会系统性偏低**（$f(p)$ 关于 $p$ 是凹函数，按 Jensen 不等式 $E[f(\hat{p})] \le f(E[\hat{p}])$）。

看一个极端直观的例子：某题真实跑 $n=5$ 次，过了 1 次（$c=1$），估 $k=5$ 时的 pass@5：

- **无偏公式**：$n - c = 4 < 5$，抽满 5 个必然抽到那唯一对的 1 个 → `pass@5 = 1.0`（确实符合「不放回抽 5 个」的事实）；
- **朴素公式**：$1 - (1 - 1/5)^5 = 1 - 0.8^5 \approx 0.672$——明明样本池里就有正确答案、全抽出来必中，它却报只有 67% 概率能中！

当样本量 $n$ 非常大且 $k \ll n$ 时（接近有放回抽样），两个公式结果会越来越接近；样本量不大时务必用无偏组合公式，这也是 HumanEval 论文专门指出并推广它的原因。

### 3. 为什么评测 Agent 时，光有 EM 和 pass@k 往往不够？

传统问答指标把输出当成「一段静态文本」看，但 Agent 的核心价值是**调用工具改变外部环境完成任务**，这带来三个新维度：

1. **答案对 ≠ 过程对**：模型最终回答跟标准答案一模一样（EM=1），但中间可能调了未授权的高危接口、绕了 30 步冤枉路、烧了 10 倍 Token，或者试图删库只是运气好没删成。反过来，生成一份总结报告的任务每次措辞都不同，EM 接近 0 但任务完成得很好。
2. **需要轨迹与工具维度指标**：工具选择正确率（该调搜索还是查库）、工具参数正确率（参数是否合规匹配意图）、步骤效率（实际步数 / 最优步数）、单任务平均 Token 与费用、人工接管率。这些在 [工具调用能力评估](#/doc/q-tool-call-eval) 里有更细的拆解。
3. **需要稳定性与任务级成功判定**：业务更关心「环境最终状态对不对」（比如工单状态是否已变为 resolved、退款单是否只生成了一笔），这靠**执行结果状态校验**而不是字符串匹配；同时因为 Agent 有随机性，企业发布门禁不仅看 pass@1 均值，还看多次重复运行的可靠性与置信区间，可延伸参考 [Agent 重复运行评估](#/doc/q-agent-eval-repeated-runs)、[Agent 系统评测指标](#/doc/q-agent-eval-system-metrics)。

### 4. 只跑了 n=20 次采样，能顺手报一个 pass@100 的数吗？

绝对不能。无偏估计公式的前提是 $n \ge k$——只观测了 20 个样本，组合数 $\binom{n}{k} = \binom{20}{100}$ 在数学上根本不存在（抽取数超过样本总数）。HumanEval 等基准常见配置是跑 $n=20$ 或 $n=200$：若只跑 $n=20$，最多只能报 `pass@1`、`pass@5`、`pass@10` 或 `pass@20`；想报 `pass@100` 就必须每道题真的采样 $n \ge 100$ 次。

另外还要注意 $k$ 接近 $n$ 时估计值容易顶到天花板（就像 $k=n$ 时全对概率趋于 1）导致题目之间区分度消失——`pass@k` 并不是 $k$ 越大越能说明模型强，选型对比时要把 `pass@1`（日常直接使用的真实水平）和较大的 `pass@k`（探索/重试上限能力）分开解读。构建有代表性的评测集与样本量设计见 [Agent 评测采样](#/doc/q-agent-eval-sampling)。

**参考资料**：[SQuAD 评测脚本（normalize_answer 与 F1 口径）](https://github.com/google-research-bert/SQuAD/blob/master/evaluate-v1.1.py)、[Chen et al., Evaluating Large Language Models Trained on Code (HumanEval, 2021)](https://arxiv.org/abs/2107.03374)。
