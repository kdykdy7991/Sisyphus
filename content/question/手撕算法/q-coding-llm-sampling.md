{"id":"q-coding-llm-sampling","title":"如何实现 Temperature、Top-K、Top-P 采样？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"实现 LLM 解码采样：先对 logits 做温度缩放（temperature=0 退化为贪心 argmax），再做 Top-K 掩码与 Top-P 核过滤（保留累计概率刚好达到阈值的跨越 token），过滤位置置 0 后重新归一化，用可注入随机源抽样索引；保留原词表下标不张冠李戴。","tags":["手撕算法","大模型原理","LLM 解码策略"],"related":["q-llm-sampling","q-coding-stable-softmax","q-alert-agent-sampling-config"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 77 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（过滤 logits 后重新归一化并采样，处理温度和阈值边界）取自原题面；纯 Python 标准库实现，支持注入 random.Random 实例保证可复现。","updatedAt":"2026-12-29T05:50:31.000Z"}

## 题目信息

- **题目 ID**：`q-coding-llm-sampling`
- **对应原题**：无，大模型推理策略手写题
- **考点**：LLM 解码策略
- **优先级**：S
- **练习要求**：过滤 logits 后重新归一化并采样；处理温度和阈值边界。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/03_sampling.py)

### 题目描述

给定模型最后一步输出的未归一化 `logits`（长度为 `V` 的一维浮点列表），实现 `apply_sampling_filters` 与 `sample` 两个函数：

- `apply_sampling_filters(logits, temperature=1.0, top_k=0, top_p=1.0)`：按 `temperature` 缩放 → `top_k` 截断 → `top_p`（核采样阈值）过滤的顺序处理，返回长度为 `V` 的**最终概率分布列表**（被过滤掉的位置概率严格为 `0.0`，其余位置之和为 `1.0`，且**数组下标仍对应原词表 token ID**）。
- `sample(logits, temperature=1.0, top_k=0, top_p=1.0, rng=None)`：调用上面的过滤函数得到概率分布，按概率随机抽取并返回一个**原词表 token 下标**（整数）；`rng` 可传入 `random.Random(seed)` 实例使结果可复现，不传则用全局 `random`。
- 边界约定：`temperature == 0` 表示贪心解码（直接返回 argmax 对应 one-hot 分布，`sample` 返回 argmax 下标）；`temperature < 0`、`top_k < 0`、`top_p <= 0` 或 `top_p > 1` 抛 `ValueError`；`top_k == 0` 或 `top_k >= V` 表示不做 Top-K 限制；`top_p == 1.0` 不做 Top-P 限制。空 `logits` 抛 `ValueError`。

## 题目分析

### 1. 三个旋钮分别在调什么

把 logits 记为 $z$：

- **Temperature（温度 $T$）**：把 logits 除以 $T$ 后再做 Softmax，即 $p_i(T) = \frac{e^{z_i / T}}{\sum_j e^{z_j / T}}$。
  - $T = 1$ 是原样分布（示例 `logits = [2.0, 1.0, 0.5, -0.5]` 的概率约为 `[0.5977, 0.2199, 0.1334, 0.0491]`）；
  - $T = 0.5$ 拉大差距，最大项概率升到 **0.8390**，分布更尖锐、更自信；
  - $T = 2.0$ 缩小差距，最大项降到 **0.4228**，分布更平坦、更发散；
  - $T \to 0$ 极限就是 argmax（贪心解码）。工程代码里对 `temperature == 0` 直接特判走 argmax，避免 `0 / 0`。
- **Top-K**：只保留 logit 最大的前 $K$ 个候选 token，其余全部置 `-inf`（概率变 0）。比如 `top_k = 2` 只剩 `[2.0, 1.0]` 两个候选，归一化后概率变成 **`[0.7311, 0.2689, 0, 0]`**——分母里其他项都没了，概率总和重新等于 1。特点是候选数量固定，但如果前 K 名里有一个概率极低，它仍会被保留分走权重。
- **Top-P（核采样，Nucleus Sampling）**：把剩余候选按概率从高到低排序，从最高的开始累加，**凑够累计概率 $\ge p$ 就停止**，尾巴上那一长串低概率小词全部砍掉。比如 `top_p = 0.85`，累加过程是：
  - 第 0 个：`p = 0.5977`，累计 `0.5977 < 0.85` → 保留；
  - 第 1 个：`p = 0.2199`，累计 `0.8176 < 0.85` → 保留；
  - 第 2 个：`p = 0.1334`，累计 `0.9509 >= 0.85` → **保留并停止**（它是让累计值跨过 0.85 的那个「临界 token」，不能把它也扔掉）；
  - 第 3 个：丢弃。
  
  保留下来的 3 个候选重新归一化后概率约为 **`[0.6285, 0.2312, 0.1402, 0]`**。Top-P 的好处是候选池大小随分布形状自适应：分布尖锐时只留 1~2 个词，分布平坦时多留几个词。

### 2. 执行顺序与三个最容易踩的坑

固定顺序：**温度缩放 → Top-K → Top-P → 重新归一化 → 抽样**。先 Top-K 把候选砍到 K 个再算 Top-P 的累计概率，比先 Top-P 再 Top-K 更符合「先粗筛再核截断」的常见实现（HuggingFace 的 `LogitsProcessorList` 默认顺序也是 temperature → top_k → top_p）。

**坑 1：温度除在 softmax 之后的概率上**。错误写法是 `probs = softmax(logits); probs = [p / temperature for p in probs]`——概率整体除同一个常数再归一化后约掉了，温度完全没起作用！正确做法是在 **logits 上除温度**（或者对已归一化的概率取 `p ** (1/T)` 再归一化，数学上等价，但直接在 logits 上缩放更简洁稳定）。

**坑 2：Top-P 把「跨过阈值的那个词」排除了**。错误写法是 `if cum > top_p: keep_mask[i] = False`——这会导致第一个累计值就超过阈值的 token 反而被删掉。还有种写法把所有 `cum >= top_p` 的全置 False，也可能在某些浮点边界下删掉临界词。**先加入集合再累加判断 `>= top_p` 并 `break`**（见下面代码），天然保证临界词被保留且集合非空。

**坑 3：排序后忘了映射回原 token ID**。如果直接 `sorted(logits)` 后抽样，抽到下标 `0` 并不代表原词表的第 0 号 token！下面的实现**从不改变返回概率数组的位置**：所有掩码都按原下标写回 `probs` 对应位置（被屏蔽位置赋 `0.0`），只在找候选时对「下标列表」排序，彻底避免张冠李戴。

### 3. 怎么抽样（轮盘赌 / 逆 CDF）

得到非负概率分布 `probs`（总和为 1）后，生成一个均匀随机数 $u \in [0, 1)$，沿数组依次累加概率，找到第一个使累计概率超过 $u$ 的下标：

`u = 0.25` 落在 `[0, 0.6285)` 区间里 → 返回下标 `0`；若 `u = 0.80` 落在 `[0.6285, 0.8597)` → 返回下标 `1`。循环跑完还没 break 时兜底返回最后一个非零位置，防止浮点累加少了一点点导致越界。

![顶部展示 logits=[2,1,0.5,-0.5] 在温度 T=0.5/1/2 下的概率条形对比；下方依次展示 Top-K=2 保留前两名重归一化为 0.7311/0.2689、Top-P=0.85 保留累计到 0.9509 的前三个 token（突出第 3 个为必须保留的临界 token）再归一化为 0.6285/0.2312/0.1402 的过程](/media/q-coding-llm-sampling.svg)

图 1　温度缩放改变分布尖锐度；Top-K 固定名额截断，Top-P 按累计概率自适应截断（保留跨线临界词），最后重归一化。

## 参考回答

```python
import math
import random


def _softmax_masked(logits):
    m = max(logits)
    exps = [math.exp(x - m) if x != float("-inf") else 0.0 for x in logits]
    total = sum(exps)
    return [e / total for e in exps]


def apply_sampling_filters(logits, temperature=1.0, top_k=0, top_p=1.0):
    if not logits:
        raise ValueError("logits 不能为空")
    if temperature < 0:
        raise ValueError("temperature 不能为负数")
    if top_k < 0:
        raise ValueError("top_k 不能为负数（0 表示不限制）")
    if not (0 < top_p <= 1.0):
        raise ValueError("top_p 必须满足 0 < top_p <= 1")

    n = len(logits)
    # 1. temperature == 0 特判贪心解码：直接输出 argmax 的 one-hot 分布
    if temperature == 0:
        best = max(range(n), key=lambda i: logits[i])
        probs = [0.0] * n
        probs[best] = 1.0
        return probs

    # 在 logits 上除温度，不改动原列表
    z = [v / temperature for v in logits]

    # 2. Top-K：只屏蔽超出前 K 名的下标，其余不动
    if 0 < top_k < n:
        ranked_idx = sorted(range(n), key=lambda i: z[i], reverse=True)
        for idx in ranked_idx[top_k:]:
            z[idx] = float("-inf")

    # 先算一次 Softmax 供 Top-P 计算累计概率
    probs = _softmax_masked(z)

    # 3. Top-P：按概率从高到低累加，保留到刚好跨过 top_p 的那个 token
    if top_p < 1.0:
        ranked_idx = sorted(range(n), key=lambda i: probs[i], reverse=True)
        keep = set()
        cum = 0.0
        for idx in ranked_idx:
            keep.add(idx)          # 先加入集合：保证非空，且保住临界 token
            cum += probs[idx]
            if cum >= top_p:
                break
        probs = [p if i in keep else 0.0 for i, p in enumerate(probs)]

    # 4. 重新归一化（仍保持原词表下标位置）
    total = sum(probs)
    return [p / total for p in probs]


def sample(logits, temperature=1.0, top_k=0, top_p=1.0, rng=None):
    if rng is None:
        rng = random  # random 模块本身也有 .random() 方法，接口兼容 Random 实例

    probs = apply_sampling_filters(logits, temperature, top_k, top_p)
    r = rng.random()
    cum = 0.0
    last_nonzero = 0
    for idx, p in enumerate(probs):
        if p > 0:
            last_nonzero = idx
        cum += p
        if cum > r and p > 0:
            return idx
    return last_nonzero  # 浮点精度兜底，绝不会越界


if __name__ == "__main__":
    logits = [2.0, 1.0, 0.5, -0.5]
    print("T=0.5:", [round(p, 4) for p in apply_sampling_filters(logits, temperature=0.5)])
    print("top_k=2:", [round(p, 4) for p in apply_sampling_filters(logits, top_k=2)])
    print("top_p=0.85:", [round(p, 4) for p in apply_sampling_filters(logits, top_p=0.85)])
    print("T=0 贪心:", apply_sampling_filters(logits, temperature=0))

    rng = random.Random(42)
    draws = [sample(logits, temperature=1.0, top_p=0.85, rng=rng) for _ in range(20)]
    print("固定种子抽 20 次结果:", draws, "都在前 3 名内:", all(d < 3 for d in draws))
```

几个说明：

- **为什么 `sample` 里判断条件写 `cum > r and p > 0`**：当 `r` 非常接近 `0`（比如 `0.0`）而前面被过滤位置 `p == 0` 时，若不加 `p > 0` 判断，`cum = 0` 且 `0 > 0` 虽然为 False，但若写 `>=` 就会把 0 概率位置抽中！严格写 `p > 0 and cum > r` 能保证**返回的 token 概率必然大于 0**。
- **同分并列处理**：`temperature == 0` 的 argmax 用 `max(range(n), key=...)`，Python 对相同最大值返回**第一个出现的下标**，结果完全确定；Top-K 排序同理稳定取前 K 个。
- **频率惩罚 / 重复惩罚（Frequency / Presence Penalty）的位置**：在调本函数之前对 `logits` 做惩罚调整（出现过的 token logit 减去固定值或除以惩罚系数），再传入采样函数；OpenAI 等 API 也是先算 penalty 再进 temperature/top_p。

## 复杂度分析

设词表大小（候选 token 数）为 $V$，抽出的样本个数为 $S$。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `apply_sampling_filters` | $O(V \log V)$ | $O(V)$ | 温度缩放和 Softmax 各是 $O(V)$；Top-K 和 Top-P 各对 $V$ 个下标做一次 `sorted` 排序（$O(V \log V)$） |
| `sample`（单次抽样） | $O(V \log V)$（含过滤） | $O(V)$ | 过滤后做一次 $O(V)$ 的线性轮盘赌扫描，最多扫 $V$ 个元素 |

补充：Top-K 若不想全排序，可用 `heapq.nlargest(top_k, ...)` 把这一步降到 $O(V \log k)$，但 Python 常数下小 `top_k` 时收益有限，且 Top-P 本身就需要按概率全排序才能算累计和（除非用计数/桶近似）。大规模 GPU 服务里 Top-P 在 GPU 上用排序 kernel 并行完成，单步耗时也在微秒级。

## 关键知识点与面试追问

### 1. 贪心解码（Greedy）和 Beam Search（束搜索）跟采样是什么关系？

- **贪心解码（`temperature=0` 或 `do_sample=False`）**：每一步只选当前概率最高的 1 个 token。优点是确定、快；缺点是容易陷入局部最优（前面一个词选错后面一路歪下去），以及开放式生成容易陷入重复啰嗦。
- **Beam Search**：维护 `num_beams` 条候选序列，每步扩展后按**整句累计 log 概率**（常除以长度惩罚 `length_penalty` 防止偏爱短句）保留前 `num_beams` 条。适合机器翻译、摘要这种有标准答案倾向的任务；在开放式对话里容易生成死板重复文本，现在聊天模型普遍不用纯 Beam Search，而是用小温度采样。
- **采样（Sampling）**：从概率分布中随机抽，带来多样性。Agent 工具调用 / JSON 输出等对格式严格要求的场景，通常把温度调得很低（0~0.2）甚至贪心，保证参数稳定；头脑风暴、文案创作才调高温度。具体业务参数选择可参考 [告警研判 Agent 采样参数配置](#/doc/q-alert-agent-sampling-config) 和 [Temperature、Top-K、Top-P 参数影响](#/doc/q-llm-sampling)。

### 2. Top-K 和 Top-P 一起开（比如 `top_k=50, top_p=0.9`）会发生什么？

两者是**叠加收窄**关系（先取 Top-50，再在这 50 个里按概率从高到低砍到累计 0.9 的核），而不是取并集放宽！所以同时开 `top_k=50, top_p=0.9` 时最终候选一定不超过 50 个（通常还更少）。这样搭配很实用：用 Top-K 兜住「最坏情况下最多只考虑 50 个词」，用 Top-P 在模型特别自信时把候选池进一步收缩到 1~5 个高概率词。

### 3. 如果 Top-P 设得很小（比如 `top_p=0.01`），或者分布极度平坦，会怎样？

因为代码里是**先 `keep.add(idx)` 再累加并检查 `>= top_p`**，哪怕 `top_p = 0.01`，也至少会保留概率最大的那一个 token（argmax），返回的分布是干净的 one-hot，不会出现「全部被过滤光、分母为 0」的情况。这就是为什么边界处理里 `keep` 永远非空。

### 4. 流式生成时，每一步的采样输入 logits 来自哪里？

每步前向（配合 [KV Cache](#/doc/q-coding-kv-cache-autoregressive)）只输出**最后一个位置**的 logits，形状是 `[V]` 的一维向量。把这 `[V]` 个原始分数（模型没做任何 softmax）传给 `sample(...)` 抽出一个 token ID，拼到上下文末尾，继续下一步解码——直到抽到特殊的结束 token（`eos_token_id`，比如 `<|im_end|>` 或 `<|endoftext|>`）就停止循环。`eos_token_id` 不应该被常规过滤永久屏蔽掉（否则模型说完话也停不下来，只能靠 `max_tokens` 硬截断）。

**参考资料**：[The Curious Case of Neural Text Degeneration（Top-P 原论文，arXiv:1904.09751）](https://arxiv.org/abs/1904.09751)、[参考实现](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/03_sampling.py)。
