{"id":"q-coding-bpe-tokenizer","title":"如何手写简化版 BPE Tokenizer？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写简化版字节级 BPE Tokenizer：初始词表为 256 个字节（0~255），训练时反复统计相邻 token 对频率，把最高频对按新 ID 迭代合并，并用 bytes 拼接维护 id→字节串的词表；encode 严格按 merge 学习顺序逐条左到右合并，decode 拼接 bytes 后按 UTF-8 解码。附 4 步手算合并与编码例子。","tags":["手撕算法","大模型原理","Tokenization","词对合并"],"related":["q-llm-tokenizer-embedding"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 79 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（实现词对统计、迭代合并、encode/decode）取自原题面；参考 Karpathy minbpe 思路用纯 Python 标准库实现字节级 BPE（含确定性平局裁决）。","updatedAt":"2026-12-29T05:50:31.000Z"}

## 题目信息

- **题目 ID**：`q-coding-bpe-tokenizer`
- **对应原题**：无，分词算法手写题
- **考点**：Tokenization、词对合并
- **优先级**：A
- **练习要求**：实现词对统计、迭代合并、encode/decode。
- **相关资料**：[开源参考实现（Karpathy minbpe）](https://github.com/karpathy/minbpe)

### 题目描述

实现一个字节级（Byte-level）的简化 `BPE` 类，包含 `train(text, vocab_size)`、`encode(text)`、`decode(ids)` 三个方法：

- 初始基础词表是全部 `256` 个字节值（token ID `0 ~ 255` 各自代表单个字节 `bytes([i])`）；
- `train(text, vocab_size)`：先把训练文本按 UTF-8 编码成字节 ID 列表，然后反复执行「统计所有相邻 token 对的出现次数 → 选频次最高的词对（平局时取字典序最小的词对保证可复现）→ 分配新 ID（从 `256` 开始递增）→ 把整段序列中该词对左到右不重叠地全部合并成新 ID」，直到词表大小达到 `vocab_size`（或文本已无可合并词对）。要求 `vocab_size >= 256`，否则抛 `ValueError`。内部记录 `self.merges`（词对 → 新 ID）和 `self.vocab`（ID → 字节串）。
- `encode(text)`：把输入文本转成 UTF-8 字节 ID 列表后，**严格按照 merge 学习先后顺序**逐条应用合并规则，返回最终 token ID 列表。
- `decode(ids)`：把每个 token ID 通过 `self.vocab` 查出对应的字节串并首尾相接拼起来，再按 UTF-8 解码回字符串。

## 题目分析

### 1. 为什么分词不用「整词表」也不用「纯单字」

- **纯按单词分词**：英文里 `unbelievable`、`unbelievably` 都要单独占一个词表坑位；新词、拼写变体（如 `tokeniztion`）一旦没见过就只能给 `<unk>` 未知标记。中文则需要额外词典分词。
- **纯按单字符/单字节分词**：完全不会遇到未知字符，但序列太长了（一个汉字 UTF-8 占 3 个字节，就要拆成 3 个 token），模型上下文长度大量浪费在拼字上。
- **BPE（Byte Pair Encoding，字节对编码）** 是个折中：**常见组合合并成整词（省 token 数），罕见词拆成已见过的子词或字节片段（永不 OOV）**。比如语料里 `token` 出现很多，它就合并成一个 token；罕见的 `tokenizering` 也能被拆成 `token` + `izer` + `ing` 之类的片段编码出来。

### 2. 训练：贪婪地「谁挨着出现得最多，就把谁粘一起」

拿 `text = "aaabdaaabac"`、`vocab_size = 260`（只允许合并 **4 次**，新 token ID 从 `256` 到 `259`）来走一遍完整过程。初始字节 ID：`a=97`、`b=98`、`c=99`、`d=100`。

初始序列（11 个字节）：

`[97, 97, 97, 98, 100, 97, 97, 97, 98, 97, 99]`（即 `a a a b d a a a b a c`）

- **第 1 轮（新 ID = 256）**：相邻对统计里 `('a', 'a')` 出现 **4 次**最高。注意这里有个「统计重叠、合并去重」的细节：`Counter(zip(ids, ids[1:]))` 数的是**每个相邻位置**，所以 `aaa` 里位置 0-1 和位置 1-2 各算一次 `('a','a')`（前半段 `aaab` 贡献 2 次、后半段同理，合计 4 次）；但真正执行合并时左到右不重叠替换，`aaa` 的前两个字母合成一个 `aa`、第三个 `a` 落单留着。
  - 序列变成：`[256, 97, 98, 100, 256, 97, 98, 97, 99]`（`aa a b d aa a b a c`）。
  - 词表记录：`256` 对应字节串 `b"aa"`。
- **第 2 轮（新 ID = 257）**：在**合并后的新序列**上重新统计相邻对（注意相邻对的双方可以已经是合并过的大 token 了！），此时 `(97, 98)` 即 `('a', 'b')` 出现 **2 次**最高（`(256, 97)` 也出现 2 次，按字典序 `(97, 98) < (256, 97)` 平局裁决胜出，顺便体会我们加确定性排序的好处）。
  - 合并后序列：`[256, 257, 100, 256, 257, 97, 99]`（`aa ab d aa ab a c`）。
  - 词表记录：`257` 对应字节串 `vocab[97] + vocab[98]` = `b"ab"`。
- **第 3 轮（新 ID = 258）**：当前相邻对 `(256, 257)`（即 `'aa' + 'ab'`）出现 **2 次**最高。
  - 合并后序列：`[258, 100, 258, 97, 99]`（`aaab d aaab a c`）。
  - 词表记录：`258` 对应字节串 `vocab[256] + vocab[257]` = `b"aaab"`。**这就是 BPE 能组合出比两字更长 token 的原理：新词的左右两边可以是旧 token，值用字节串拼接得来。**
- **第 4 轮（新 ID = 259）**：剩下可配对的相邻对里 `(97, 99)`（`'a' + 'c'`）等出现 1 次，`(97, 99)` 字典序最小胜出。
  - 合并后序列：`[258, 100, 258, 259]`（`aaab d aaab ac`）。

训练结束时得到 `merges` 字典（插入顺序即学习顺序）：

```text
(97, 97)   -> 256   # 'a'  + 'a'   = 'aa'
(97, 98)   -> 257   # 'a'  + 'b'   = 'ab'
(256, 257) -> 258   # 'aa' + 'ab'  = 'aaab'
(97, 99)   -> 259   # 'a'  + 'c'   = 'ac'
```

### 3. 编码：必须按「学习顺序」重放规则，而不是找最长词匹配

拿到新文本 `'aaabac'`（字节 `[97, 97, 97, 98, 97, 99]`），按 `256 → 257 → 258 → 259` 的顺序依次执行 `merge`：

1. 应用 `256`（合并 `(97, 97)`）：得到 `[256, 97, 98, 97, 99]`（`aa a b a c`）；
2. 应用 `257`（合并 `(97, 98)`）：得到 `[256, 257, 97, 99]`（`aa ab a c`）；
3. 应用 `258`（合并 `(256, 257)`）：得到 `[258, 97, 99]`（`aaab a c`）；
4. 应用 `259`（合并 `(97, 99)`）：得到 **`[258, 259]`**（`aaab ac`）——6 个字母压缩成了 2 个 token！

为什么强调「按顺序重放」而不写「每次选当前序列里 rank 最高的 merge」？在标准 BPE（minbpe 基础版）里，编码时按 merge_id 从小到大逐条扫一遍序列就是标准算法；如果乱序先合并后面的规则，后面的规则可能依赖还没生成的中间 token，或者把本该合并的词对拆开，导致 `encode` 结果跟训练分布不一致。

**decode** 则非常简单：`ids = [258, 259]` → 查 `vocab` 得到 `[b"aaab", b"ac"]` → `b"".join(...)` 拼成 `b"aaabac"` → `.decode("utf-8")` 还原出 `"aaabac"`。

![左半部分展示训练文本 aaabdaaabac 依次执行 4 次合并得到 ID 256=aa、257=ab、258=aaab、259=ac 的词表增长表与最终序列；右半部分展示新字符串 aaabac 严格按 256→257→258→259 顺序逐步合并最终编码为 [258, 259] 再拼回字节串解码的过程](/media/q-coding-bpe-tokenizer.svg)

图 1　BPE 训练 4 次合并的词表演进，以及对新词 `aaabac` 按规则顺序重放编码的过程。

## 参考回答

```python
from collections import Counter


class BPE:
    def __init__(self):
        # 基础词表：0~255 号 token 各对应单个字节
        self.vocab = {i: bytes([i]) for i in range(256)}
        self.merges = {}  # (id_a, id_b) -> 新 id，按学习先后插入（Python dict 保序）

    @staticmethod
    def _merge(ids, pair, new_id):
        # 左到右扫描，不重叠地把相邻 pair 换成 new_id
        out = []
        i = 0
        n = len(ids)
        while i < n:
            if i + 1 < n and ids[i] == pair[0] and ids[i + 1] == pair[1]:
                out.append(new_id)
                i += 2
            else:
                out.append(ids[i])
                i += 1
        return out

    def train(self, text, vocab_size):
        if vocab_size < 256:
            raise ValueError(f"字节级词表最小为 256，收到 vocab_size={vocab_size}")

        # 清空重训，保证多次调用互不污染
        self.vocab = {i: bytes([i]) for i in range(256)}
        self.merges = {}
        ids = list(text.encode("utf-8"))

        num_merges = vocab_size - 256
        for step in range(num_merges):
            if len(ids) < 2:
                break
            # 统计所有相邻位置对（zip 错位配对）
            stats = Counter(zip(ids, ids[1:]))
            # 次数高的优先；次数相同取字节 ID 组合字典序最小者，保证确定性
            best_pair = sorted(stats.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
            new_id = 256 + step

            ids = self._merge(ids, best_pair, new_id)
            self.merges[best_pair] = new_id
            self.vocab[new_id] = self.vocab[best_pair[0]] + self.vocab[best_pair[1]]

    def encode(self, text):
        ids = list(text.encode("utf-8"))
        # 严格按学习顺序（new_id 从小到大）逐条应用合并规则
        for pair, new_id in self.merges.items():
            if len(ids) < 2:
                break
            ids = self._merge(ids, pair, new_id)
        return ids

    def decode(self, ids):
        raw = b"".join(self.vocab[i] for i in ids)
        # errors="replace"：防止调用方单独截取某个子序列时 UTF-8 汉字字节被切断而报错
        return raw.decode("utf-8", errors="replace")


if __name__ == "__main__":
    bpe = BPE()
    bpe.train("aaabdaaabac", vocab_size=260)
    print("训练 merges:", bpe.merges)
    print("训练文本编码:", bpe.encode("aaabdaaabac"))

    ids = bpe.encode("aaabac")
    print("新词 aaabac 编码:", ids)
    print("解码还原:", bpe.decode(ids))
```

几个说明：

- **为什么 `encode` 里对每对规则调一次 `_merge` 就够了，不用 `while` 循环反复合并同一个 pair**：`_merge` 内部 `i += 2` 左到右一次性扫完当前列表，所有**当前相邻且非重叠**的该 pair 在这一趟里就全被替换掉了（例如 `[97,97,97]` 合并 `(97,97)` 后变成 `[256,97]`，剩下的 `97` 已经没有第二个 `97` 跟它配对）。而在一次替换中新产生的相邻元素如果也构成 `(pair[0], pair[1])`，在标准 BPE 里它们是由**更新后的 token** 组成的，是否合并留给**后续的 merge 规则**去处理，所以一趟遍历即可。
- **`vocab` 值存 `bytes` 而不是 `str`**：因为合并的字节片段未必刚好是完整 UTF-8 汉字（比如中文「你」是 3 个字节 `b'\xe4\xbd\xa0'`，训练初期可能只合并了其中 2 个字节）。用 `bytes` 拼接最后一次性 `.decode('utf-8')`，中文英文混合文本都能准确还原，不会把半个汉字硬解成乱码。
- **特殊 token（如 `<unk>`、`<|endoftext|>`、`<pad>`）**：真实 BPE 会在 256 基础字节和合并 token 之外预留特殊 token ID（通常放在词表末尾或保留特定大 ID），`encode` 前先用正则把文本里的特殊标记切出来单独映射成特殊 ID，不参与普通文本合并。简化版按题意省略了这一层。

## 复杂度分析

设训练文本初始字节数为 $L_0$（编码后的 token 数不超过 $L_0$），合并次数为 $M = \text{vocab\_size} - 256$。

| 操作 | 时间复杂度 | 空间复杂度 | 依据 |
| --- | --- | --- | --- |
| `_merge`（单趟合并） | $O(L)$（$L$ 为当前 token 数） | $O(L)$ | 单个 `while` 循环从左到右扫一遍，每个位置要么消耗 1 个要么消耗 2 个 token，新列表长度 $\le L$ |
| `train` | $O(M \cdot L_0 \log L_0)$（最坏上界） | $O(L_0 + \sum_{m=1}^{M} \ell_m)$ 累计字节（词表总字节数） | 每轮：`Counter(zip(ids, ids[1:]))` 生成 $O(L)$ 个相邻对（哈希统计期望 $O(L)$），但代码里用了 `sorted(stats.items(), ...)` 排序全部不同 pair（最坏不同 pair 数 $O(L)$，排序代价 $O(L \log L)$）+ `_merge` $O(L)$；若把平局处理改成 `max(stats, key=...)` 线性扫描（同分后遇大者替换或记录最小 pair），统计这一步就是期望 $O(L)$ 不排序，总时间降为 $O(M \cdot L_0)$ |
| `encode` | $O(M \cdot L)$（$L$ 随合并递减） | $O(L)$ | 对最多 $M$ 条已学规则各扫一遍当前 token 序列；后段规则很多在新文本里根本匹配不到，可用集合预筛「当前序列里存在哪些已知 pair」进一步提速 |
| `decode` | $O\!\left(\sum_{i \in ids} \text{len}(\text{vocab}[i])\right)$（即输出文本总字节数） | $O(\text{输出字节数})$ | 查表拼接 bytes 再 UTF-8 解码 |

补充：上面 `train` 的 `sorted` 是为了清晰实现确定性平局裁决；想强调训练阶段期望线性复杂度时，面试里提一句「把排序换成遍历 `max` 找最大值对，统计这步期望 $O(L)$」即可。

## 关键知识点与面试追问

### 1. 简化版直接对全文字节做 BPE，GPT-2 / GPT-4 为什么要先做「正则预切分（Pre-tokenization）」？

如果全文不做任何边界切分直接跑 BPE，跨单词甚至跨语言/符号的词对一旦在训练语料里高频出现（比如英文里句尾的 `t` 和下句开头的 `a` 常挨着），就会被合并成一个无意义的跨词 token（如 `'t a'`），污染词表。GPT-2 起采用一个正则表达式先把文本切成「带前导空格的词、标点串、数字块、缩进空白」等片段，**只在每个片段内部做 BPE 合并，绝不跨片段边界合并**。

效果：像 `' dog'`（前面带空格的 dog）和 `'dog'` 会成为词表里两个独立 token，同根词的形态关系更清晰，编码新文本时也不会出现跨句子的怪 token。这也是 minbpe 里 `RegexBPETokenizer` 在 `BasicBPETokenizer` 基础上加的核心改进。

### 2. 字节级 BPE 是怎么做到「任何语言、任何生僻字符都不会 OOV」的？

因为最底层的 `256` 个基础 token 穷尽了**所有可能的字节值（`0x00` 到 `0xFF`）**。任何 Unicode 字符串都能编码成一串 UTF-8 字节序列，而每个字节都有对应的 token ID，根本不存在「字节值不在词表里」的情况。遇到罕见汉字或 Emoji 时，哪怕它的 UTF-8 多字节序列从来没被合并成高级 token，`encode` 也只会退回最基础的若干单字节 token（1 个汉字最坏拆成 3 个单字节 token），`decode` 后照样无损还原原文。

代价是：**没学过的高级 token 覆盖得越少，编码同一文本需要的 token 数越多**。中文语料训练不足的英文 BPE 分词器处理中文时经常一个字拆成 2~3 个 token，上下文消耗大、生成也慢，这也是国产模型训练专用大词表中文友好分词器的原因。分词与向量表示的衔接见 [Tokenizer 与 Embedding 区别](#/doc/q-llm-tokenizer-embedding)。

### 3. BPE 和 WordPiece、SentencePiece 有什么区别？

- **BPE**：合并标准是「相邻对出现**频次**最高」，贪心合并高频搭配。GPT 系列、LLaMA（字节级 BPE 变体）、Qwen 都用这类方案。
- **WordPiece**（BERT 使用）：合并标准不是纯频次，而是选合并后**使语言模型似然提升最大**（约等于 `score(pair) = freq(pair) / (freq(A) * freq(B))`）的词对——更偏好「两个各自很常见的字凑在一起反而很稀有」的强搭配，而不是两个到处都有的高频字碰巧挨着。且传统 WordPiece 基于 Unicode 字符，词表含 `[UNK]`。
- **SentencePiece**：它不是一种新合并算法，而是一个**分词工具框架**，支持直接在不预分词、不做大小写/空格特殊假设的原始文本（把空格也用特殊符号 `▁` 表示成普通字符）上训练 BPE 或 Unigram 模型，多语言处理方便。

### 4. 训练词表大小 `vocab_size` 设多少合适？太大会怎样？

主流开源模型词表一般在 **3 万 ~ 15 万**之间（如 GPT-2 约 5 万、LLaMA-1 约 3.2 万、现代多语言模型常见 10 万~15 万）。

- **词表太小**：大量单词被拆成碎片 token，同一段文本 token 数膨胀 → 上下文装得少、推理步数变多、注意力更贵。
- **词表太大**：Embedding 矩阵（`vocab_size × d_model`）和 LM Head 权重急剧增大，很多生僻合并 token 在训练语料里只出现一两次、根本学不好向量表示（稀疏冷启动），输出层 softmax 和采样的计算量也跟着变大。

所以词表大小本质是「序列压缩率」与「词表参数量 + 低频 token 学习充分度」之间的权衡。

**参考资料**：[Karpathy minbpe 开源实现](https://github.com/karpathy/minbpe)、[Tokenizer 与 Embedding 的区别](#/doc/q-llm-tokenizer-embedding)。
