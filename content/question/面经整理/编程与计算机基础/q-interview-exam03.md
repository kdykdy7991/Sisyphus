{"id":"q-interview-exam03","title":"给定若干字符串，如何求包含所有字符串作为子串的最短超串？说明适用输入规模及重复、包含关系的处理。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从枚举拼接顺序推到状态压缩 DP，说明如何去重、删除被包含的串，以及如何回溯得到答案。","tags":["算法","字符串","状态压缩","动态规划","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:16:57.532Z","source":"《03_字节一面》面经，原条目 exam03，记录为 LeetCode 943 的改编。","factStatus":"原题改编的完整限制未记录。本文按返回任意最短超串，并显式处理重复、包含与空输入的口径展开。"}

## 题目信息

给定一批字符串，返回一个最短的字符串，让每个输入串都能在里面**连续出现**。多个答案一样短时，返回任意一个。空输入返回空串。面经只记录了它是 LeetCode 943 的改编，下面把重复串、短串包含在长串里的情况也处理掉。

## 参考回答

**我先想成拿几个词来拼，能贴在一起的地方就少写几个字符。** 比如 `"abc"` 后面接 `"bcd"`，前一个的结尾 `"bc"` 正好等于后一个的开头，所以只用补一个 d，得到 `"abcd"`。同一个串出现多次，只要在结果里出现一次就够了。短串如果整个都在另一个串里面，比如 bc 已经在 abc 里，也可以先删掉。剩下的串很少时，我可以把所有顺序试一遍，挑拼出来最短的。

**枚举顺序慢在，好几条路走到一半其实可以合起来。** 比如两条拼法已经用了同一批串，最后都停在 `"bcd"`。接下来再接一个新串，两条路都用 `"bcd"` 的尾巴去接。那我只留目前更短的拼法就够了。于是用一个位掩码 `mask` 记用了哪些串，再用 `last` 记最后一个串。表里存当前最短长度，另外记它是从哪个串接过来的，最后就能把顺序倒着找回来。

```python
def shortest_superstring(words):
    unique = list(dict.fromkeys(words))
    kept = [
        word for i, word in enumerate(unique)
        if not any(i != j and word in other for j, other in enumerate(unique))
    ]
    n = len(kept)
    if n == 0:
        return ""

    overlap = [[0] * n for _ in range(n)]
    for i, left in enumerate(kept):
        for j, right in enumerate(kept):
            if i == j:
                continue
            size = min(len(left), len(right))
            while size and not left.endswith(right[:size]):
                size -= 1
            overlap[i][j] = size

    full = (1 << n) - 1
    dp = [[float("inf")] * n for _ in range(full + 1)]
    parent = [[-1] * n for _ in range(full + 1)]
    for i, word in enumerate(kept):
        dp[1 << i][i] = len(word)

    for mask in range(1, full + 1):
        for last, length in enumerate(dp[mask]):
            if length == float("inf"):
                continue
            for nxt in range(n):
                bit = 1 << nxt
                if mask & bit:
                    continue
                next_mask = mask | bit
                candidate = length + len(kept[nxt]) - overlap[last][nxt]
                if candidate < dp[next_mask][nxt]:
                    dp[next_mask][nxt] = candidate
                    parent[next_mask][nxt] = last

    last = min(range(n), key=dp[full].__getitem__)
    order = []
    mask = full
    while last != -1:
        order.append(last)
        previous = parent[mask][last]
        mask ^= 1 << last
        last = previous
    order.reverse()

    parts = [kept[order[0]]]
    for left, right in zip(order, order[1:]):
        parts.append(kept[right][overlap[left][right]:])
    return "".join(parts)
```

## 深入理解

### 每次就挑重叠最多的一对，为什么不一定最短

拿 `["aaa", "aabb", "bbaab"]` 试试。眼前最长的重叠是 `"bbaab"` 尾巴上的 aab 和 `"aabb"` 开头的 aab。先拼成 `"bbaabb"`，剩下的 `"aaa"` 放前放后都贴不上，最终长 9。先接 `"aaa" → "aabb"`，再接 `"bbaab"`，两次各省 2 个字符，得到长度为 8 的 `"aaabbaab"`。

![最短超串的局部贪心结果长 9，与另一种顺序得到的长度 8 对照](/media/shortest-superstring-overlap-trace.svg)

> **两次略短的重叠，可以拼得更短**。上方先取最长的一次重叠，接剩余串时反而没有重叠。下方两次各省 2 个字符。
>
> 本题绘制。重叠图和贪心拼接的计算方式参考 [Johns Hopkins University 课程讲义](https://www.cs.jhu.edu/~langmea/resources/lecture_notes/16_assembly_scs_v2.pdf#page=47)。

### 为什么只记最后一个串就够了

在一个最短答案里，给每个保留下来的词选一次出现的位置，按起点从左到右排。去掉包含关系以后，后开始的词也一定后结束；否则它就落在上一个词里面了。于是对固定的排列，可以逐个让相邻词的后缀和前缀尽量重叠。下一步要补多少字符，只看最后一个词和将接上的词就能算出来。位掩码还记着哪些词没有用过，所以同一批词、同一个结尾的两条路，保留目前较短的那条即可。

设去重和去包含后剩 $n$ 个串，最大长度为 $L$。这份代码的两两重叠预处理最坏用 $O(n^2L^2)$，另外还要计入前面的去包含检查。DP 有 $O(n2^n)$ 个状态，每个最多试 $n$ 个后继，总时间 $O(n^2 2^n)$、空间 $O(n2^n)$。这是适合十来个串时使用的精确解法，输入规模上去后，状态表会很快变大。

## 可能追问

- **为什么重叠要算两个方向？** `"abc"` 接 `"bcd"` 能重叠 bc，倒过来接却不能。`overlap[i][j]` 和 `overlap[j][i]` 是两回事。
- **只问最短长度呢？** 保留长度表就够了。现在题目要返回字符串，所以我多存一张前驱表来找拼接顺序。
- **要求字典序最小的最短串呢？** 目前并列时保留先到的方案。要保证字典序，还得在相同长度的状态转移及最终结尾之间比较相应的拼接结果。

## 来源

- 用户提供的 `03_字节一面.md:119`，原条目 `exam03`。
- [LeetCode 943 · Find the Shortest Superstring](https://leetcode.com/problems/find-the-shortest-superstring/)。
- [LeetCode Wiki 943 题解](https://leetcode.doocs.org/en/lc/943/)，用于核对状态压缩与回溯思路。
