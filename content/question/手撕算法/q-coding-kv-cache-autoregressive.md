{"id":"q-coding-kv-cache-autoregressive","title":"如何手写带 KV Cache 的自回归推理？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写带 KV Cache 的自回归推理：把因果注意力封装成支持外部 kv_cache 字典的前向函数，Prefill 一次处理全部 prompt 并填充 K/V 缓存，Decode 每步只输入最新 1 个 token 的新 K/V 追加进缓存、Q 只对缓存做注意力；对比无缓存重算路径，验证输出 token 序列完全一致且 QK 点积数大幅减少。","tags":["手撕算法","大模型原理","Prefill","Decode","Cache"],"related":["q-llm-kv-cache","q-kv-cache-memory-formula","q-coding-scaled-dot-product-attention"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 78 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（缓存并追加 K/V，对比无缓存输出和计算量）取自原题面；纯 Python 标准库玩具模型演示，支持贪心生成两条路径对比。","updatedAt":"2026-12-29T05:50:31.000Z"}

## 题目信息

- **题目 ID**：`q-coding-kv-cache-autoregressive`
- **对应原题**：无，LLM 推理核心机制手写题
- **考点**：Prefill、Decode、Cache
- **优先级**：S · ★
- **练习要求**：缓存并追加 K/V；对比无缓存输出和计算量。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/06_kv_cache.py)

### 题目描述

实现一个最小的因果自注意力语言模型（含 token 嵌入表 `E`、投影矩阵 `W_q / W_k / W_v`、输出头 `lm_head`），支持两种自回归生成方式（为便于验证采用贪心 argmax 选下一个 token）：

- `generate(prompt_ids, max_new_tokens, use_cache=True)`：
  - `use_cache=True`：先对 prompt 做一次 **Prefill**（预填充），把各位置的 `K, V` 存进缓存；之后每次 **Decode** 只把刚生成的 **1 个新 token** 送入模型，计算它自己的 `K, V` 并**追加**到缓存末尾，与完整缓存做注意力后预测下一个 token；
  - `use_cache=False`：每生成一个 token，都把当前完整序列从头算一遍（不缓存任何 K/V）；
  - 返回 `(new_tokens, stats)`：`new_tokens` 是长度为 `max_new_tokens` 的新生成 token ID 列表，`stats` 记录本次生成累计计算的 `qk_dots`（QK 点积次数，不计掩码位置细分、按实际计算的 `Lq × Lk` 矩阵元素数计）和 `proj_tokens`（做 QKV 投影的 token 次数）。

**要求验证**：同一模型、同一 prompt、同一 `max_new_tokens` 下，两种模式的 `new_tokens` **完全一致**，且 `use_cache=True` 的计算量显著更小。

## 题目分析

### 1. 为什么自回归推理会重复劳动

自回归生成的本质是「根据前 $t$ 个 token 预测第 $t+1$ 个」：第 $t+1$ 个 token 的预测，只取决于**最后一个位置的输出向量**经过 `lm_head` 后得到的 logits。

但因果注意力有个性质：位置 `0..t-1` 的表示**不会因为后面新增了位置 `t` 而改变**（因为因果掩码禁止前面的位置看后面的 token！）。既然如此：

- 每生成一个新 token 就把整句话重新跑一遍 QKV 投影和注意力，算出来的前 $t$ 个 `K`、`V` 跟上一轮**一模一样**——纯属白费力气；
- 这些已经算好的 `K`、`V` 完全可以存下来复用，这就是 **KV Cache**。

### 2. Prefill 和 Decode 两个阶段

把生成过程拆成两段理解，代码结构就清楚了：

**阶段一：Prefill（预填充，并行处理 prompt）**
- 输入：全部 prompt token（假设 $P$ 个）。
- 动作：算这 $P$ 个位置的 `Q, K, V`，把 `K, V` 写入空缓存（形状变为 `P × d`）；做正常因果注意力（第 `i` 个 token 只能看 `0..i`），只取**最后一个位置**的输出算 logits，选出第 1 个新 token $y_1$。
- 计算量：算 $P$ 个 token 的投影（$O(P \cdot d^2)$）和 $P \times P$ 的 QK 点积（$O(P^2 \cdot d)$）。

**阶段二：Decode（增量解码，每次只处理 1 个新 token）**
- 输入：只有上一轮刚生成的那个 token $y_s$（形状 `[1, d]`，不是整句话！）。
- 动作：只给它算 1 行 `q`、`k`、`v`；把新 `k`、`v` 追加到缓存末尾，此时缓存长度变成 `Lk = P + s`；用这个 `q`（`Lq = 1`）去和**整个缓存**的 `K` 做点积、Softmax、加权求和 `V`，再过 `lm_head` 选出下一个 token。
- 因果掩码怎么加：解码步 `Lq = 1`、`Lk = 缓存长度`，新来的 token 在全局序号上位于**最末尾**，它可以看到所有历史 KV（即全部 `0 .. Lk-1`）。通用写法是可见上界 `j <= i + (Lk - Lq)`（右下对齐，跟 [Scaled Dot-Product Attention](#/doc/q-coding-scaled-dot-product-attention) 里讲的一致）——当 `Lq = 1` 时 `i = 0`，上界恰好是 `Lk - 1`，自然看得到全部缓存，不会误把自己屏蔽掉！
- 循环终止与次数：Prefill 已经产出了第 1 个新 token，要总共生成 `max_new_tokens`（记为 $N$）个，Decode 循环只需要跑 **`N - 1` 次**（最后一次产出的 token 不需要再喂回模型跑下一步前向了——这也是新手常多算一轮的地方）。

### 3. 无缓存 vs 有缓存的计算量对比（手算个数）

设 prompt 长度 $P = 4$，要生成 $N = 6$ 个新 token：

- **无缓存**：第 1 次前向序列长 4，第 2 次长 5，……第 6 次长 9。每次算完整 $t \times t$ 的 QK 矩阵，总 QK 点积次数为：
  $$4^2 + 5^2 + 6^2 + 7^2 + 8^2 + 9^2 = 16+25+36+49+64+81 = \mathbf{271}\ \text{次}$$
  做 QKV 投影的 token 次数为 $4+5+6+7+8+9 = \mathbf{39}$ 次。
- **有缓存**：Prefill 算一次 $4 \times 4 = 16$ 次 QK 点积（投影 4 个 token）；随后 5 次 Decode 各只有 1 个 query，面对长度依次为 `5, 6, 7, 8, 9` 的缓存，各算 `5+6+7+8+9 = 35` 次 QK 点积。合计 **`16 + 35 = 51` 次** QK 点积（约为无缓存的 **1/5.3**），投影 token 次数仅 $4 + 5 = \mathbf{9}$ 次！

序列越长、生成 token 越多，差距越夸张：无缓存随 $N$ 呈 $O(N^3)$ 增长，有缓存注意力部分只有 $O(N \cdot P + N^2)$ 的线性主导项。同时要注意：**KV Cache 是用显存换时间**，缓存本身会随序列长度线性占用显存（公式见 [KV Cache 显存计算](#/doc/q-kv-cache-memory-formula)）。

![上下两条时间线对比无缓存自回归与 KV Cache 自回归：上方无缓存每步把前缀所有 token 重新算 QKV 和 t×t 注意力，P=4 N=6 共 271 次 QK 点积和 39 次 token 投影；下方先 Prefill 4 个 token 建缓存，随后每步只输入 1 个新 token（绿色），K/V 只追加 1 格，Q 只算 1×Lk 注意力，共 51 次 QK 点积和 9 次投影，输出序列与上方完全一致](/media/q-coding-kv-cache-autoregressive.svg)

图 1　无缓存重算 vs KV Cache（Prefill + Decode）的流程与计算量对比（P=4、生成 N=6 个新 token）。

## 参考回答

```python
import math
import random


def _matmul(a, b):
    # a: [n, k]，b: [k, m] -> [n, m]
    cols = list(zip(*b))
    return [[sum(x * y for x, y in zip(row, col)) for col in cols] for row in a]


def _softmax_row(row):
    m = max(row)
    exps = [math.exp(v - m) for v in row]
    s = sum(exps)
    return [e / s for e in exps]


class ToyCausalAttentionLM:
    """最小单头因果注意力 LM：嵌入表 -> Q/K/V 投影 -> 因果注意力 -> lm_head"""

    def __init__(self, vocab_size, d_model, seed=0):
        self.vocab_size = vocab_size
        self.d_model = d_model
        rng = random.Random(seed)

        def mat(r, c):
            return [[rng.gauss(0, 1.0 / math.sqrt(c)) for _ in range(c)] for _ in range(r)]

        self.embed = mat(vocab_size, d_model)     # [V, d]
        self.w_q = mat(d_model, d_model)          # [d, d]
        self.w_k = mat(d_model, d_model)          # [d, d]
        self.w_v = mat(d_model, d_model)          # [d, d]
        self.lm_head = mat(d_model, vocab_size)   # [d, V]

    def forward(self, tokens, kv_cache=None):
        # tokens: 本次新输入的 token ID 列表
        #   - 无缓存 / Prefill：传完整序列，Lq = Lk_new = 缓存长度
        #   - Decode：只传 1 个新 token，Lq = 1
        # kv_cache: None 表示不缓存；否则是字典 {"k": [...], "v": [...]}，本函数就地追加
        if not tokens:
            raise ValueError("tokens 不能为空")

        x = [self.embed[t] for t in tokens]       # [Lq, d]
        lq = len(tokens)

        # 只给「新输入的 token」算 Q、K、V（Decode 时这里只投影 1 个 token）
        q_new = _matmul(x, self.w_q)              # [Lq, d]
        k_new = _matmul(x, self.w_k)              # [Lq, d]
        v_new = _matmul(x, self.w_v)              # [Lq, d]

        if kv_cache is not None:
            kv_cache["k"].extend(k_new)           # 追加新 K 到缓存末尾
            kv_cache["v"].extend(v_new)           # 追加新 V 到缓存末尾
            k_all, v_all = kv_cache["k"], kv_cache["v"]
        else:
            k_all, v_all = k_new, v_new

        lk = len(k_all)
        offset = lk - lq                          # 右下对齐：Lq=1 时可见全部 lk 个缓存位置
        q_cols = q_new
        v_cols = list(zip(*v_all))
        out_rows = []

        for i in range(lq):
            scores = []
            for j in range(lk):
                if j <= i + offset:
                    scores.append(sum(a * b for a, b in zip(q_cols[i], k_all[j])) / math.sqrt(self.d_model))
                else:
                    scores.append(float("-inf"))
            probs = _softmax_row(scores)
            # 加权求和 V
            out_rows.append([
                sum(p * row_v for p, row_v in zip(probs, v_col)) for v_col in v_cols
            ])

        # 只取最后一个位置的隐藏状态算下一个 token 的 logits
        last_h = out_rows[-1]
        logits = [sum(h * w for h, w in zip(last_h, col)) for col in zip(*self.lm_head)]

        stats = {"qk_dots": lq * lk, "proj_tokens": lq}
        return logits, stats


def _argmax(values):
    return max(range(len(values)), key=lambda i: values[i])


def generate(model, prompt_ids, max_new_tokens, use_cache=True):
    generated = list(prompt_ids)
    total_stats = {"qk_dots": 0, "proj_tokens": 0}

    def step(input_tokens, cache):
        logits, st = model.forward(input_tokens, kv_cache=cache)
        total_stats["qk_dots"] += st["qk_dots"]
        total_stats["proj_tokens"] += st["proj_tokens"]
        next_id = _argmax(logits)
        generated.append(next_id)
        return next_id

    if use_cache:
        cache = {"k": [], "v": []}
        step(generated, cache)                        # Prefill：一次吃全部 prompt，得到第 1 个新 token
        for _ in range(max_new_tokens - 1):
            step([generated[-1]], cache)              # Decode：只喂刚生成的 1 个 token
    else:
        step(generated, None)                         # 第 1 次：跑当前完整序列
        for _ in range(max_new_tokens - 1):
            step(generated, None)                     # 每次从头重算完整序列

    return generated[len(prompt_ids):], total_stats


if __name__ == "__main__":
    model = ToyCausalAttentionLM(vocab_size=20, d_model=8, seed=7)
    prompt = [3, 14, 15, 9]

    new_cached, st_cached = generate(model, prompt, max_new_tokens=6, use_cache=True)
    new_plain, st_plain = generate(model, prompt, max_new_tokens=6, use_cache=False)

    print("有缓存生成:", new_cached, st_cached)
    print("无缓存生成:", new_plain, st_plain)
    print("生成结果完全一致:", new_cached == new_plain)
```

几个说明：

- **KV Cache 挂在哪一层、什么结构**：本玩具模型只有一层注意力，缓存是单个 `{"k": [...], "v": [...]}`。真实多层模型要给**每一层各维护一对 K/V 缓存**（比如长度为 `num_layers` 的列表，每项存 `[B, H, S, d_head]` 的张量），因此 `forward` 输入一个 `token` 会一路穿过所有层，每层各自读写自己的缓存。上面把缓存作为参数传入并**就地 `extend`**，模拟了工程里跨 step 持有缓存对象的效果（也便于外部观察缓存长度变化）。
- **缓存的是 K/V，不缓存 Q**：因为因果注意力里「未来的 token 查询过去的 Q」是被禁止的（未来只拿自己的 Q 去查过去的 K/V），过去的 `q` 算完本步输出后就再也没人用了——这正是问题「为什么不缓存 Q」的答案，更多原理见 [KV Cache 加速原理](#/doc/q-llm-kv-cache)。
- **缓存里 K 的位置编码顺序**：如果模型用 RoPE，要在 `k_new` 算出来之后、**写入缓存之前**用位置 `past_len` 旋转 `k_new`（`past_len = len(kv_cache["k"])`），这样缓存里存的一直是带正确绝对位置旋转后的 K（见 [RoPE 旋转位置编码](#/doc/q-coding-rope-position-encoding)）。
- **生产环境的显存优化**：上面用 Python 列表 `extend` 是动态扩容写法，好读且容易验证；工业实现通常按最大上下文预分配 `[max_seq_len, ...]` 连续缓冲区，用游标记录当前长度做原地写入（减少频繁内存重分配），或用 PagedAttention 按块管理显存。

## 复杂度分析

设 prompt 长度为 $P$，共生成 $N$ 个新 token，隐藏维度为 $d$（单头模型中注意力头维与隐藏维同为 $d$）。

| 阶段 / 模式 | 时间复杂度（QKV 投影 + 注意力） | KV 缓存空间占用 | 计算量手算依据 |
| --- | --- | --- | --- |
| 无缓存自回归 | $O\!\left(\sum_{t=P}^{P+N-1}(t \cdot d^2 + t^2 \cdot d)\right) = O\big(N(P+N)d^2 + (P+N)^3 d\big)$ | $O(1)$（不跨步保留缓存，单步临时矩阵 $O(L^2)$） | 每步都对长度 $t=P..P+N-1$ 的全部 token 重新算 QKV 和 $t \times t$ 注意力，投影 token 数总计 $O(NP + N^2)$，注意力 $t^2$ 累加为立方阶 |
| 有缓存 Prefill（1 次） | $O(P \cdot d^2 + P^2 \cdot d)$ | $O(P \cdot d)$ | 只对 $P$ 个 prompt token 算一次 QKV，算 $P \times P$ 注意力 |
| 有缓存 Decode（$N-1$ 次） | $O\big((N-1)d^2 + d \cdot \sum_{s=1}^{N-1}(P+s)\big) = O\big(N d^2 + N P d + N^2 d\big)$ | 随步增长至 $O((P+N) \cdot d)$ | 每步只投影 1 个新 token（$d^2$ 投影开销），Q 只有 1 个，对长度 $Lk$ 的缓存做 $1 \times Lk$ 注意力 |

把完整序列生成长度记为 $L = P + N$：长序列下无缓存的重算总投影开销约为 $O(L^2 d^2)$，而 KV Cache 把每个 token 的 K/V **一辈子只算一次**，投影总开销降到 $O(L \cdot d^2)$（少了整整一个 $L$ 因子），只有注意力部分的 $O(L^2 d)$ 仍随总长度平方增长。

## 关键知识点与面试追问

### 1. 为什么 Prefill 适合计算密集型（compute-bound），Decode 适合显存带宽密集型（memory-bound）？

- **Prefill** 一次并行算 $P$ 个 token：矩阵乘法形状是 `[P, d] × [d, d]`，$P$ 很大时 GEMM 计算密集，GPU 的 Tensor Core 能被打满，瓶颈在**浮点算力**。
- **Decode** 每步只算 1 个 token，矩阵乘法退化成**向量乘矩阵（GEMV）**：计算量很小，但为了算这 1 个 token，必须把**全部模型权重**（几十 GB）以及**整个 KV Cache** 从显存（HBM）读一遍到计算单元。大部分时间在等数据搬运，因此瓶颈是**显存带宽**。这也是多用户并发推理（continuous batching 把多个请求的 Decode 合成 batch 一起跑）能大幅提高吞吐的原因——权重只读一次、摊给多条请求一起算。

### 2. KV Cache 和 Prefix Cache（前缀缓存）有什么区别？

- **KV Cache** 是一次自回归请求内部跨 Decode 步骤复用已算过的历史 token K/V，解决「本句内不重复算前缀」。
- **Prefix Cache（前缀缓存 / Radix Cache）** 是跨不同请求复用相同开头 prompt（比如固定的系统提示词、工具定义 schema、长文档上下文）已经算好的 KV 缓存块。Agent 应用系统提示词往往几千字，命中 Prefix Cache 能直接把这部分的 Prefill 延迟省掉。区别与命中优化见 [Prefix Cache 与 KV Cache 区别](#/doc/q-llm-prefix-cache)。

### 3. 对话历史越积越长、超出最大上下文窗口怎么办？

KV Cache 长度和训练上下文窗口直接挂钩，常见处理策略：

1. **直接截断/滑窗（Sliding Window Attention）**：只允许关注最近 $W$ 个 token，超出窗口的旧 KV 丢弃（或只保留开头几个 sink token + 最近窗口，即 StreamingLLM 思路）；
2. **定期摘要压缩（上下文压缩）**：让模型把早期多轮对话总结成一段摘要，替换原始长历史重新 Prefill（用新 KV 替换旧 KV），保留语义但摘要部分要重算一次 Prefill；
3. **PagedAttention / Radix 管理**：解决多请求下 KV 显存碎片问题，属于显存分配层面的优化（和逻辑截断正交），见 [FlashAttention 与 PagedAttention 区别](#/doc/q-llm-flash-paged-attention)。

### 4. Beam Search 下 KV Cache 要怎么配合？

Beam Search 每一步会保留多条候选序列（比如 `beam_width = 4`），不同候选分支共享前面相同的前缀、后面分叉不同。维护 KV Cache 时不能只追加，还要在选出新的 top-beam 后**按对应的父 beam 下标重排（reorder / gather）整个 batch 的 KV Cache**（PyTorch 里常见的 `index_select` 操作），保证保留下来的每一条候选序列后面挂的是自己对应前缀的 KV。这也是 Beam Search 在工程实现上比纯贪心/采样麻烦的地方之一。

**参考资料**：[KV Cache 加速原理](#/doc/q-llm-kv-cache)、[KV Cache 显存计算公式](#/doc/q-kv-cache-memory-formula)、[参考实现](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/06_kv_cache.py)。
