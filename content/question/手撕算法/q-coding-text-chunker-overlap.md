{"id":"q-coding-text-chunker-overlap","title":"如何实现文本分块器（支持 Overlap）？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"用滑动窗口实现支持重叠（overlap）的文本分块器：校验 chunk_size > 0 与 0 <= overlap < chunk_size 防止死循环，按步长 chunk_size - overlap 切分并在最后一块覆盖到文末时停止，避免产生只含重叠内容的冗余尾巴块；附精确索引示例与分块边界优化追问。","tags":["手撕算法","AI 工程","Chunking","滑动窗口"],"related":["q-rag-chunk-strategy","rag-chunking","q-coding-minimal-rag-pipeline"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 63 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（限制块长，支持重叠，校验 overlap 与 chunk size 的关系）取自原题面。","updatedAt":"2026-12-29T05:24:00.000Z"}

## 题目信息

- **题目 ID**：`q-coding-text-chunker-overlap`
- **对应原题**：无，工程实现题
- **考点**：Chunking、滑动窗口
- **优先级**：S
- **练习要求**：限制块长，支持重叠，校验 overlap 与 chunk size 的关系
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/09_text_chunking.py)

### 题目描述

实现 `chunk_text(text, chunk_size, overlap)`，把字符串 `text` 按固定窗口切分成子串列表：

- 每一块长度不超过 `chunk_size`；
- 相邻两块重叠 `overlap` 个字符，即下一块的起点比上一块前进 `chunk_size - overlap` 个字符；
- **参数校验**：`chunk_size <= 0` 或 `overlap < 0` 或 `overlap >= chunk_size` 时抛出 `ValueError`；
- 空字符串返回 `[]`；最后一块覆盖到文本末尾就结束，**不要**多切出一个只含上一块重叠部分的尾巴块。

**示例**：`text = "0123456789abcdefghij"`（共 20 个字符，索引 0~19），`chunk_size = 8`，`overlap = 3`，返回：

```text
["01234567", "56789abc", "abcdefgh", "fghij"]
```

对应切片下标依次是 `[0:8]`、`[5:13]`、`[10:18]`、`[15:20]`（最后一次起点 15，结束下标 15+8=23 超过总长 20，Python 切片自动截到 20）。相邻块分别重叠 `"567"`、`"abc"`、`"fgh"`，各 3 个字符。

## 题目分析

### 1. 为什么要有 Overlap

文档分块是为了让每一块能独立做成向量、塞进 LLM 上下文窗口。但如果硬切不切重叠，一句话或一个关键定义刚好卡在切点上，就会被劈成两半，两半各自的语义都不完整。

Overlap 让相邻块共享一小段上下文，检索命中后一块时还能看到前一块末尾的铺垫。代价是**索引冗余**：重叠部分会被嵌入两次、存两次。所以 `overlap` 一般取 `chunk_size` 的 10%~20%，不能太大。

### 2. 滑窗三要素：起点、终点、步长

设文本总长为 $n$，把切分过程写成起点 `start` 的移动：

- 第 1 块从 `start = 0` 开始；
- 每切一块，终点取 `end = start + chunk_size`（切片 `text[start:end]` 超界会自动截断，不会报错）；
- **步长** $\text{step} = \text{chunk\_size} - \text{overlap}$：起点每次前进 `step`，所以本块末尾的 `overlap` 个字符会落在下一块的开头。

用示例数据 $n=20$、`chunk_size=8`、`overlap=3`（$\text{step}=5$）走一遍：

| 轮次 | `start` | `end = start + 8` | 切出的块 | `end >= 20`？ | 下一步动作 |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | 8 | `text[0:8]` = `"01234567"` | 否 | `start` 变为 5 |
| 2 | 5 | 13 | `text[5:13]` = `"56789abc"` | 否 | `start` 变为 10 |
| 3 | 10 | 18 | `text[10:18]` = `"abcdefgh"` | 否 | `start` 变为 15 |
| 4 | 15 | 23 | `text[15:20]` = `"fghij"` | **是** | **追加后直接 `break`** |

第 4 轮就是关键的终止点。如果不写 `if end >= n: break` 而是无条件 `start += step`，下一轮 `start = 20`（恰好等于长度，切出空串），或者当 overlap 更大时 `start` 还没到 20 但又切出一个纯重叠短块（比如第 4 轮若在 `end >= n` 前停住会多出一个 `"hij"` 之类没有新信息的尾巴）。

### 3. 参数校验不是走过场，是在防死循环

题目专门要求「校验 `overlap` 与 `chunk size` 的关系」，原因是 `overlap` 一旦不满足 `0 <= overlap < chunk_size`，程序可能直接卡死：

- `overlap == chunk_size` → `step = 0` → `start` 永远不变，`while` 循环无限执行；
- `overlap > chunk_size` → `step < 0` → `start` 越来越小（负数），`text[负数:end]` 变成负索引切片，返回一堆错乱结果且永不终止；
- `overlap < 0` → 相邻块之间反而出现空洞，漏掉正文。

所以在做任何切片之前先一次性把这三个条件拒掉，比循环里补救干净得多。

![上方 20 个字符格子依次标出 0 到 9 和 a 到 j，下方四条横向色条展示 [0:8]、[5:13]、[10:18]、[15:20] 四个窗口的位置，重叠 3 格的部分错开排列一目了然，第四条色条到达末尾即停止](/media/q-coding-text-chunker-overlap.svg)

图 1　`chunk_size=8, overlap=3`（步长 5）的滑窗轨迹：前 3 块满长 8，第 4 块覆盖到末尾即停止。

## 参考回答

```python
def chunk_text(text, chunk_size, overlap):
    if chunk_size <= 0:
        raise ValueError("chunk_size 必须大于 0")
    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("overlap 必须满足 0 <= overlap < chunk_size")

    n = len(text)
    if n == 0:
        return []

    chunks = []
    step = chunk_size - overlap  # 通过上面的校验，step 保证 >= 1
    start = 0

    while start < n:
        end = start + chunk_size
        chunks.append(text[start:end])
        if end >= n:
            # 这一块已经覆盖到文末，结束；不再切纯重叠的尾巴块
            break
        start += step

    return chunks
```

几个细节：

- **为什么循环条件写 `while start < n` 而不是 `start + chunk_size < n`**：因为最后不足 `chunk_size` 的那截尾巴也要作为一块收进结果，只有 `start` 到达或越过 `n` 才彻底没内容可切了。
- **为什么空文本提前返回 `[]`**：虽然 `while start < n` 对 `n=0` 本来也不会进入，但显式写出来意图更清楚，也避免阅读者误以为会产出一个 `[""]`。
- **Python 切片超界安全**：`text[15:23]` 不会抛 `IndexError`，而是返回 `text[15:]`（即 `"fghij"`），省去了手写 `min(end, n)` 的麻烦（写上 `min` 也完全可以）。
- **超长文本想边切边处理**：可以把 `chunks.append(...)` 改成 `yield text[start:end]` 并删掉 `chunks` 列表，变成生成器函数，调用方用 `list(chunk_text(...))` 或 `for chunk in ...` 消费，省去一次性存所有子串的内存。

## 复杂度分析

设文本长度为 $n$，块大小为 $c = \text{chunk\_size}$，步长为 $s = \text{chunk\_size} - \text{overlap}$，切出的块数为 $m$（当 $n > c$ 时 $m = \lceil (n - c) / s \rceil + 1$，数量级为 $n / s$）。

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间复杂度 | $O(m \cdot c)$ | 共 $m$ 轮循环，每轮切片 `text[start:end]` 复制至多 $c$ 个字符（Python 字符串切片是新建子串，拷贝 $c$ 个字符花 $O(c)$），外加常数次循环判断。因为 $m \cdot c \approx n \cdot \frac{c}{s}$，重叠比例越大，常数因子越大 |
| 空间复杂度（列表版） | $O(m \cdot c)$ | 返回的列表里所有子串字符总和约为 $m \cdot c$；若重叠很少，约为 $O(n)$ |
| 空间复杂度（生成器版） | $O(c)$ | 每次只在内存里保留当前这一块切片，调用方逐块消费或编码后即可释放 |

## 关键知识点与面试追问

### 1. overlap 是不是越大越好？设多少合适？

不是越大越好。设 `overlap` 会带来两个直接代价：

- **存储与索引开销膨胀**：相邻块重叠越多，同样一篇原文产生的向量数越多。重叠比例高时，块数大约按 $\frac{c}{c - \text{overlap}}$ 放大——`overlap = 0.2c` 时约 1.25 倍，`overlap = 0.5c` 时直接翻倍。
- **检索结果挤占 TopK**：两个相邻块有 50% 内容一模一样，向量高度相似，很可能同时挤进 TopK，把其他相关文档挤出结果列表，白白浪费上下文窗口。

实践上中文 RAG 常取块大小的 **10%~20%** 作为起点，再通过检索评测看「加 overlap 是否真的提高了答案命中率」来调。若重复内容挤压严重，可在召回后做相邻块合并或近似去重。

### 2. 按字符数硬切会把单词、句子或表格行切两半，怎么改进？

固定字符滑窗是本题的标准答案，但工程里切在句子中间会损伤语义。常见改进是**递归按分隔符切分（Recursive Character Text Splitting）**：

1. 准备一组优先级从高到低的候选分隔符，如 `["\n\n", "\n", "。", "！", "？", "；", " ", ""]`（段落 → 换行 → 句末标点 → 空格 → 字符硬切）；
2. 优先用当前最高级的分隔符把长文本切开，再把相邻小段**贪心合并**到不超过 `chunk_size`；
3. 只有当某一个小段本身超过 `chunk_size`（比如一整段没有标点的长文或一个超大表格块）时，才递归降级用下一级分隔符，最后才退化为本题这种字符硬切；
4. 在块之间按 overlap 保留上一块末尾的几个完整小单元，而不是直接截字符串尾巴。

另外要注意**按字符数 ≠ 按 token 数**：LLM 和 Embedding 模型限制的是 token 上限。中文 1 个汉字在不同分词器下约 1~2 个 token，按字符定的 `chunk_size` 要用目标模型的 tokenizer 实测换算，留足余量。更多分块粒度取舍见 [RAG 文档分块](#/doc/rag-chunking) 和 [分块策略问答](#/doc/q-rag-chunk-strategy)、[语义分块](#/doc/q-rag-chunking-strategy-semantic)。

### 3. chunk_size 本身怎么定？

`chunk_size` 是在「检索匹配精度」和「上下文完整性」之间权衡：

- **切太小**：一个完整的因果逻辑被拆散，命中的块只有结论没有条件，模型拿到碎片答不全；
- **切太大**：一块里混了好几个主题，Embedding 向量变成多个语义的「平均」，跟具体查询的余弦相似度被稀释；同时塞进上下文的内容变长，增加推理成本与中间信息被忽略（lost in the middle）的风险。

常见起点是 200~500 个 token（中文约 300~600 字），并按文档类型调整：FAQ 一问一答可以一条一块不切，技术手册按小节标题切。分块在 RAG 全流程里的位置见 [最小 RAG Pipeline](#/doc/q-coding-minimal-rag-pipeline)。
