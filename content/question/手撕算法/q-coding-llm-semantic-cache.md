{"id":"q-coding-llm-semantic-cache","title":"如何实现 LLM Semantic Cache？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写两级 LLM 语义缓存：先查 O(1) 精确缓存（命中连 Embedding 都不必算），未命中再在限定 namespace 内按余弦相似度与 threshold 匹配；用 OrderedDict 实现 LRU 容量淘汰、用单调时钟与固定 TTL 实现过期失效，支持按 namespace 做租户/模型/知识库版本隔离与主动清空。","tags":["手撕算法","AI 工程","语义匹配","缓存失效"],"related":["q-lc146-lru-cache","q-cache","q-llm-prefix-cache"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 68 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（结合精确缓存与语义阈值，考虑 TTL、LRU 和隔离）取自原题面；时钟使用 time.monotonic 防墙上时间回拨，TTL 采用从写入时刻起的固定过期。","updatedAt":"2026-12-29T05:43:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-llm-semantic-cache`
- **对应原题**：无，工程实现题
- **考点**：语义匹配、缓存失效
- **优先级**：A
- **练习要求**：结合精确缓存与语义阈值，考虑 TTL、LRU 和隔离
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/16_semantic_cache.py)

### 题目描述

实现一个 `SemanticCache` 类，用于缓存 LLM 的回答，避免重复或近义问题反复调用大模型。

**构造参数**：

- `embed_fn(text)`：把文本转成向量的函数（外部传入）；
- `threshold=0.92`：语义命中的最低余弦相似度阈值；
- `ttl=3600`：缓存条目的存活秒数；
- `max_size=1000`：缓存最多保存的条目数（超出按 LRU 淘汰最久未使用的条目）；
- `clock=None`：获取当前时间戳的函数（默认用 `time.monotonic`，测试时可注入假时钟精确推进时间）。

**对外接口**：

1. `get(query, namespace="default")`：查询缓存。命中时返回 `(value, similarity)`（精确命中 `similarity=1.0`，语义命中为实际余弦值），未命中返回 `None`。
2. `set(query, value, namespace="default")`：写入一条缓存。
3. `get_or_compute(query, compute_fn, namespace="default")`：先查缓存，命中直接返回缓存结果；未命中则调用 `compute_fn()` 得到结果，写入缓存后返回。
4. `invalidate(namespace=None)`：缓存主动失效。传入 `namespace` 只清空该命名空间的条目；`namespace=None` 清空全部。

**核心规则**：

- **两级查找**：先查精确匹配（查询文本规整空白后完全相同），O(1) 直接命中；精确未命中才计算 `embed_fn(query)` 去语义匹配；
- **TTL 过期**：自写入时刻起算，超过 `ttl` 秒即失效，不许再命中（即使高度相似）；
- **LRU 淘汰**：每次命中（无论精确还是语义）或写入都算「最近使用过」；容量达到 `max_size` 再写新条目时，淘汰最久没被使用的那一条；
- **隔离（Isolation）**：`namespace` 不同的条目**互相不可见**（例如 `namespace="tenant_a"` 写入的答案，`namespace="tenant_b"` 语义再像也不许命中）。

## 题目分析

### 1. 为什么「精确缓存 + 语义缓存」要搭成两级，而不是只用语义匹配

直接对所有查询都跑语义匹配有两个短板：

- **浪费 Embedding 开销**：用户一模一样的问题连问两遍（比如刷新重试），精确哈希查表就能毫秒级命中，何必先调一次 Embedding 模型再算余弦？先查精确层能省掉一次向量计算，也更准（相似度严格为 1.0）。
- **阈值风险**：语义匹配总有「差一点点相似就误判」的问题，精确匹配则没有歧义。所以逻辑永远是：**先走确定性的精确匹配，兜不住了再走概率性的语义匹配**。

「语义缓存」本身就是把过去某个问题的答案 `(问题向量, 答案文本)` 存下来，新问题来时算它跟历史问题的余弦相似度，如果最高相似度 ≥ `threshold` 就「借用」旧答案——本质上是在拿「一定的答案偏差风险」换「LLM 推理的延迟与 Token 成本」。

### 2. TTL、LRU、隔离分别防的是什么事故

| 机制 | 防什么事故 | 关键设计决策 |
| --- | --- | --- |
| **TTL（过期失效）** | 世界变了缓存没过期：比如「公司年假几天」答案缓存了，半年后制度改了还在返回旧答案 | **固定 TTL**：`created_at` 只在 `set` 时记录一次，命中不续期（理由见追问 3）。比较时间用 `now - created_at >= ttl` 判断过期 |
| **LRU（容量淘汰）** | 缓存只进不出把内存撑爆；久远的冷门问题占着位置，热门问题反而进不来 | 用 `OrderedDict` 存条目：命中时 `move_to_end` 移到队尾，写入新条目也在队尾；超容量时 `popitem(last=False)` 弹出**队首**（最久未使用） |
| **隔离（namespace）** | 跨用户泄露隐私（A 问「我的订单到哪了」命中 B 缓存的物流）、跨模型/Prompt 版本串味 | 每次查找**只跟当前 `namespace` 的条目比**，精确键也带上 `namespace`；需要彻底清缓存时 `invalidate(namespace)` |

TTL 还有一个容易忽视的细节：**用什么时钟**？计算「过了多少秒」应该用单调时钟 `time.monotonic()`，不要用 `time.time()`（墙上时钟）。`time.time()` 会因 NTP 校时、系统管理员改时间或夏令时而突然向前跳或往回倒——往回倒 10 分钟，你的 TTL 就会平白多活 10 分钟。构造函数里把 `clock` 做成可注入参数，既方便测试精确控制时间，也固定了生产用单调时钟的好习惯。

### 3. 结构怎么组织最简洁

内部只维护两份核心结构加一个自增 ID：

- `self.entries = OrderedDict()`：键是自增整数 `entry_id`（保证唯一），值是字典 `{"namespace", "exact_key", "query", "vector", "value", "created_at"}`。它的排列顺序就是 **LRU 顺序**（越靠左越久没被用）。
- `self.exact = {}`：普通字典，键是 `(namespace, 规整后的查询文本)`，值是 `entry_id`，用来 O(1) 找精确记录。

为什么要让 `exact` 的键带上 `namespace`？因为不同 `namespace` 的同一个问题也可能存了不同答案，键里不带 `namespace` 就会互相覆盖。

删条目时要小心**两边同步删**：写一个内部小函数 `_remove(entry_id)`，同时从 `entries` 和 `exact` 里移除（删 `exact` 时先核对它指的确实是自己这个 `entry_id` 再删，避免旧记录把新记录的映射删掉）。这样 TTL 过期清理、重复写入覆盖、LRU 淘汰都走同一个清理出口，不会出现 `exact` 指向已删条目导致 `KeyError` 的悬挂引用。

![两级语义缓存查询与写入流程图：query 先查带 namespace 的精确字典（命中直接返回 similarity=1.0），未命中才调 embed_fn 并在同一 namespace 下过滤掉过期条目计算余弦，最佳分不低于 threshold 则命中并 move_to_end 提升 LRU，否则调用 LLM 计算并 set 写入，超 max_size 时从队首 LRU 端淘汰；底部三卡片解释固定 TTL、namespace 隔离与主动 invalidate](/media/q-coding-llm-semantic-cache.svg)

图 1　两级缓存路径与四个保护机制：精确先行、TTL 拦截过期、LRU 控制内存上限、namespace 隔离作用域。

## 参考回答

```python
import math
import time
from collections import OrderedDict


def cosine_similarity(a, b):
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(x * x for x in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


class SemanticCache:
    def __init__(self, embed_fn, threshold=0.92, ttl=3600, max_size=1000, clock=None):
        self.embed_fn = embed_fn
        self.threshold = threshold
        self.ttl = ttl
        self.max_size = max_size
        self.clock = clock or time.monotonic  # 单调时钟，不受系统改时间影响

        self.entries = OrderedDict()  # entry_id -> 记录（顺序即 LRU 新旧顺序）
        self.exact = {}               # (namespace, 规整query) -> entry_id
        self._next_id = 0

    @staticmethod
    def _norm_query(query):
        return " ".join(query.split())  # 压缩首尾和连续空白

    def _is_expired(self, rec, now):
        # 存活区间为 [created_at, created_at + ttl)，到点即失效
        return now - rec["created_at"] >= self.ttl

    def _remove(self, entry_id):
        rec = self.entries.pop(entry_id, None)
        if rec is None:
            return
        ekey = (rec["namespace"], rec["exact_key"])
        # 确认 exact 指向的确实是这条再删，避免误删同键的新记录
        if self.exact.get(ekey) == entry_id:
            del self.exact[ekey]

    def _touch(self, entry_id):
        self.entries.move_to_end(entry_id)  # 移到末尾表示「刚用过」

    def get(self, query, namespace="default"):
        now = self.clock()
        norm_q = self._norm_query(query)
        ekey = (namespace, norm_q)

        # 1) 精确缓存：O(1)，命中时连 Embedding 都不用算
        exact_id = self.exact.get(ekey)
        if exact_id is not None:
            rec = self.entries.get(exact_id)
            if rec is not None and not self._is_expired(rec, now):
                self._touch(exact_id)
                return rec["value"], 1.0
            self._remove(exact_id)  # 已过期或已失效，顺手清掉

        # 2) 语义缓存：算一次查询向量，只比较同 namespace 且未过期的条目
        q_vec = self.embed_fn(query)
        best_id = None
        best_sim = -1.0
        for entry_id in list(self.entries.keys()):
            rec = self.entries[entry_id]
            if self._is_expired(rec, now):
                self._remove(entry_id)  # 顺手惰性清理过期项，释放内存
                continue
            if rec["namespace"] != namespace:
                continue  # 隔离：不同命名空间互不可见
            sim = cosine_similarity(q_vec, rec["vector"])
            if sim > best_sim:
                best_sim = sim
                best_id = entry_id

        if best_id is not None and best_sim >= self.threshold:
            self._touch(best_id)
            return self.entries[best_id]["value"], best_sim
        return None

    def set(self, query, value, namespace="default"):
        now = self.clock()
        norm_q = self._norm_query(query)
        ekey = (namespace, norm_q)

        # 同一精确问题重复写入：先清掉旧条目，避免旧副本残留占容量
        old_id = self.exact.get(ekey)
        if old_id is not None:
            self._remove(old_id)

        entry_id = self._next_id
        self._next_id += 1
        self.entries[entry_id] = {
            "namespace": namespace,
            "exact_key": norm_q,
            "value": value,
            "vector": self.embed_fn(query),
            "created_at": now,
        }
        self.exact[ekey] = entry_id
        self._touch(entry_id)

        # LRU 容量控制：超出上限就从最久未使用的队首弹出，并同步清理 exact
        while len(self.entries) > self.max_size:
            oldest_id = next(iter(self.entries))
            self._remove(oldest_id)

    def get_or_compute(self, query, compute_fn, namespace="default"):
        hit = self.get(query, namespace=namespace)
        if hit is not None:
            return hit[0]  # 命中直接返回答案文本

        value = compute_fn()
        self.set(query, value, namespace=namespace)
        return value

    def invalidate(self, namespace=None):
        if namespace is None:
            self.entries.clear()
            self.exact.clear()
            return
        for entry_id in list(self.entries.keys()):
            if self.entries[entry_id]["namespace"] == namespace:
                self._remove(entry_id)
```

代码里几个值得记住的设计：

- **`next(iter(self.entries))` 是 O(1) 取队首**：拿到 `OrderedDict` 的第一个键（最久未使用的 `entry_id`），交给 `_remove` 同时把 `entries` 和 `exact` 两处都删干净，不会留下指向不存在记录的 `exact` 悬挂键。
- **为什么不用 `popitem(last=False)` 直接弹**：`popitem` 只删了 `entries`，还得自己去清理 `exact` 里对应的键；统一走 `_remove(oldest_id)` 一处清理更不容易漏。LRU 弹出 + `_remove` 里两次字典删除全是 O(1)。
- **`get_or_compute` 是日常最顺手的调用入口**：`get` 命中返回的是 `(value, similarity)` 元组，而业务代码通常只要答案文本，所以 `get_or_compute` 在命中分支帮你取 `hit[0]`，未命中自动帮你 `compute_fn()` 并落库。

## 复杂度分析

设向量维度为 $d$，当前缓存条目总数为 $S$（受 `max_size` 限制，$S \le max\_size$），当前 `namespace` 下的条目数为 $S_{ns}$。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `get`（精确命中） | $O(q)$（规整查询字符串） | $O(1)$ 额外空间 | `query.split` 生成空格分隔词列表约 $O(q)$ 字符，随后字典一次查找；跳过了 `embed_fn` 和余弦扫描 |
| `get`（语义扫描） | $O(S + S_{ns} \cdot d)$（或记 $O(S \cdot d)$） | $O(d)$ 查询向量空间 | 扫一遍 `entries` 判过期和 `namespace` 花 $O(S)$，对同命名空间内未过期条目各算一次 $O(d)$ 余弦；实际命中在找到 `best_id` 前仍要看完所有候选才能比出最大值 |
| `set` | $O(d + E)$（不含 `embed_fn` 模型推理） | $O(d)$ | 每次 `set` 调一次 `embed_fn` 记 $O(E)$ 外部耗时，内部向量存储 $O(d)$；采用 `_remove` 后 LRU 淘汰和精确键替换都是 $O(1)$ 字典操作 |
| `invalidate(namespace)` | $O(S)$ | $O(1)$ | 遍历一遍条目清理匹配命名空间 |

总体空间占用上限为 $O(\text{max\_size} \cdot d + \text{答案总文本大小})$，因为 `max_size` 卡死了 `entries` 长度，不会出现无界增长。当 `max_size` 到几万以上时，暴力扫余弦的 $O(S_{ns} \cdot d)$ 会成瓶颈，工程上常把向量放进向量索引检索候选、用 Redis 存值和 TTL（类似 GPTCache 的分层架构）。

## 关键知识点与面试追问

### 1. 语义缓存最危险的坑是什么？为什么「相似度 0.97」也可能答错？

**向量相近 ≠ 用户意图相同**。Embedding 模型擅长捕捉主题相关性，但经常弱化局部关键差异：

- **方向与否定词**：「上海飞北京的机票」和「北京飞上海的机票」只差两个字，向量余弦可能高达 0.97，答案却完全相反；「退款政策」和「不退款的情况」同理。
- **数字、日期、型号**：「iPhone 15 售价」和「iPhone 16 售价」向量距离很近，价格却不同；「报销上限 500 元」和「报销上限 800 元」只差一个数字。
- **上下文依赖**：多轮对话里用户问「那它多少钱？」——单独拿这句话去做语义缓存，可能命中别人两小时前问另一件商品「多少钱」的答案。

工程上的缓解办法：

1. 阈值宁高勿低（如 `0.95` 起步，拿真实问答对离线评测**误命中率**与节省成本的曲线来定，而不是拍脑袋写 0.8）；
2. 带个性化上下文的问题直接绕过共享语义缓存（只缓存与具体用户无关的公共 FAQ），或把最近几轮对话摘要拼进用于缓存匹配的 key 文本；
3. 对包含数字、型号、否定词的查询提高匹配严格度（比如额外做关键实体/槽位精确比对），或干脆只走精确缓存。

### 2. 多租户/多用户下，缓存隔离具体要隔离到什么粒度？

`namespace` 是隔离的把手，关键是往里面放什么维度：

- **隐私边界（底线）**：凡是跟「个人数据」沾边的问答，缓存键或命名空间必须带上 `user_id`（甚至干脆不缓存），否则会出现经典的「A 问自己的快递单号，B 问相似问题拿到 A 的单号」的越权泄露事故。只有公司制度、产品通用说明这类**全员公共知识**才适合放进跨用户共享的 namespace。
- **生成配置（防串答案）**：换了大模型版本（GPT-4o → 新版）、改了 System Prompt、换了知识库内容，旧答案就不一定适用了。可以把 `namespace` 拼成 `f"{tenant}:{model_name}:{prompt_version}:{kb_version}"`——版本号一变自动切到新桶，旧桶里的条目自然不会再被查到，等 TTL 到期或 `invalidate(旧桶)` 清掉即可，非常省心。

### 3. TTL 用「命中后滑动续期」还是「固定时间过期」？

本题选的是**固定 TTL**（`created_at` 写入后不变），这在答案缓存里更稳妥：

- **滑动续期**（每次命中都把过期时间往后延 `ttl`）：好处是热门数据一直留在缓存里；坏处是只要一个问题隔几十秒就被人问一次，这个缓存条目就能**永远活下去**，哪怕底层业务规则早已修改，答案成了永远不过期的「僵尸缓存」。
- **固定 TTL**：从写入那一刻算起，到点一定失效重算。它能保证任何缓存答案的「最大陈旧时间」不超过 `ttl` 秒——这对业务方是一个可承诺、可评估的上限（比如客服政策允许最长陈旧 10 分钟，就把 `ttl` 设为 600 秒）。

另外注意测试时间相关逻辑时注入 `clock` 的价值：不用真的 `sleep(61)` 等一分钟，直接把测试时钟变量加 61 就能立刻验证过期行为。

### 4. 语义缓存（Semantic Cache）和 Prefix Cache / KV Cache 是一回事吗？

完全不是一回事，面试被放在一起问时要把「缓存对象」和「对结果的影响」说清：

| 对比维度 | 语义缓存（本题） | KV Cache / Prefix Cache |
| --- | --- | --- |
| 缓存的内容 | 历史问题的**最终答案文本**（应用层） | Transformer 注意力层算出的 **K、V 张量**（模型推理引擎层） |
| 命中后做什么 | **不再调用大模型**，直接把旧文本返回 | **照常调用大模型逐 token 生成**，只是相同前缀的 K/V 不用重算 |
| 对结果的影响 | 返回的是「旧问题的答案」，可能与当前问题有偏差 | 模型计算逻辑完全不变，输出概率分布不变（无损加速） |
| 匹配条件 | 相似度 ≥ threshold（近义也能命中） | 前缀 token 必须**完全一致**才能复用对应 KV |

想深入了解 KV/Prefix Cache 的原理与失效边界，可看 [KV Cache 与 Prefix Cache 原理](#/doc/q-cache) 和 [Prefix Cache 复用](#/doc/q-llm-prefix-cache)。而本题用的 `OrderedDict` 实现 LRU 的思路，正是 LeetCode 经典题的手撕版（见 [LeetCode 146 LRU 缓存](#/doc/q-lc146-lru-cache)）。
