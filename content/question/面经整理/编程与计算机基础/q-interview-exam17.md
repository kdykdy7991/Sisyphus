{"id":"q-interview-exam17","title":"给定字符串 s 和单词列表，如何高效统计其中作为 s 子序列的单词数量？重复单词按出现次数统计。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从逐词双指针推到等待桶，手写 Python 一次扫描主串，按出现次数统计匹配子序列，并解释同一位置不能重复消费。","tags":["算法","字符串","子序列","哈希表","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T08:42:58.277Z","source":"《17_阿里夸克千问》面经，原条目 exam17，对应 LeetCode 792。","factStatus":"题设参照面经及 LeetCode 对应题目，代码为教学参考实现，已与朴素解对拍。"}
## 题目信息

原问「Leetcode 792」。给定字符串 `s` 和单词列表 `words`，统计其中有多少个单词是 `s` 的子序列。子序列允许跳过字符，但匹配位置必须递增。相同的单词每出现一次就计一次。下面的实现也支持空串和空单词，空单词总能匹配。

## 参考回答

先对每个单词单独扫一遍 `s`，每次匹配到它下一个需要的字符就向前一步。同一个列表元素只计一次。这个办法容易写对，但大量单词会反复扫描同一个 `s`。

```python
def count_matching_brute(s, words):
    matched = 0
    for word in words:
        index = 0
        for char in s:
            if index == len(word):
                break
            if word[index] == char:
                index += 1
        if index == len(word):
            matched += 1
    return matched
```

我会反过来只扫描一遍 `s`。每个未完成的单词按「下一个需要的字符」加入等待桶。扫描到字符 c 时，只推进正在等待 c 的状态。推进后如果已经匹配完整单词，就按该词的出现次数计入答案；否则，把状态放入下一字符的桶。

关键是先用 `pop` **整个取出旧桶**，再处理它的状态。这样新放回同名桶的状态只能等到 `s` 里下一次出现该字符。

```python
from collections import Counter, defaultdict


def count_matching(s, words):
    frequencies = Counter(words)
    waiting = defaultdict(list)
    matched = frequencies.pop("", 0)

    for word, count in frequencies.items():
        waiting[word[0]].append((word, 0, count))

    for char in s:
        current = waiting.pop(char, ())
        for word, index, count in current:
            index += 1
            if index == len(word):
                matched += count
            else:
                waiting[word[index]].append((word, index, count))

    return matched
```

## 深入理解

### 为什么可以看到能匹配的字符就立即使用

对某个单词而言，当前只关心下一个字符。若当前位置能匹配，选它比选更靠后的同一字符留出了至少一样多的后续位置；如果当前字符不匹配，就保留状态继续等。等待桶只是把所有单词的这套贪心扫描合在一起，避免重复遍历主串。

![主串 aba 上的等待桶逐步推进，两个 aa 按出现次数计入答案](/media/matching-subsequences-buckets-trace.svg)

> **一次扫描只推进对应等待桶**。例中 `aa` 出现两次。第一次读到 a 时，它从等待第一个 a 变成等待第二个 a，进入新的 a 桶。读到最后一个 a 时才匹配完成并加 2。
>
> 本题绘制。等待桶做法参考 [LeetCode Wiki 的 792 题解](https://leetcode.doocs.org/en/lc/792/)。

图中 `s = "aba"`，`words = ["aa", "aa", "ab", "b", "aaa"]`。第一次读 a 时若一边遍历旧 a 桶、一边往同一个列表追加新状态，就可能用同一个 a 把 `"aa"` 提前匹配完。取出旧桶后再入队可以避免这类错误。最后两份 `"aa"`、一份 `"ab"` 和一份 `"b"` 匹配成功，答案是 4。

### 复杂度与适用场景

设 $n$ 为主串长度，$m$ 为输入单词数，$L$ 为所有输入单词的总字符数，$u$ 为不同单词数。逐词扫主串的最坏时间为 $O(m(n+1))$。等待桶方案计入字典哈希初始化后，平均时间为 $O(n+m+L)$。每个不同单词的状态推进次数最多等于它的长度，等待桶与计数表共占 $O(u)$ 额外空间，直接引用原单词。

## 可能追问

- **为什么不把剩余后缀切下来入桶？** Python 切片会复制字符；每次都切剩余后缀，一个长度为 $k$ 的单词可能复制 $O(k^2)$ 个字符。存下一个待匹配的下标即可。
- **主串固定，单词持续到来呢？** 可以预先按字符存主串中的位置列表。每个单词独立查询，用二分找严格大于上一匹配位置的第一个下标，无需对每批查询重扫主串。
- **为什么对重复词先计数？** 相同词每次都以相同方式推进，可以共用一个状态，完成时再按次数计入。若题目要求返回每个原始条目的位置，还要保留它们的索引。

## 来源

- 用户提供的面经 `17_阿里夸克千问.md:51`，原条目 `exam17`。
- [LeetCode 792 · Number of Matching Subsequences](https://leetcode.com/problems/number-of-matching-subsequences/)。
