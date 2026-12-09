{"id":"q-interview-exam09-2","title":"如何计算两个字符串的编辑距离？允许单字符插入、删除和替换，代价均为 1。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从「最后一步做了什么」推编辑距离的三种转移，再把二维表压缩到两行。","tags":["算法","字符串","动态规划","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:16:57.532Z","source":"《09_京东零售平台算法开发》面经，原条目 exam09-2，题设参照 LeetCode 72。","factStatus":"原面经记录题名，本文按单字符插入、删除和替换各花一步定义。"}

## 题目信息

把字符串 `a` 变成 `b`，可以插入、删除或替换一个字符，每次算一步。返回最少步数。比如 `"cat"` 到 `"cut"` 只需要换掉中间的 a，答案是 1。空串也算正常输入。

## 参考回答

**我会先画张表，问「如果只看两个字符串的前半段，要改几步？」** `dp[i][j]` 存的是把 `a[:i]` 变成 `b[:j]` 的最少步数。比如把 `"ca"` 变成 `"cu"`，我可以先让前面的 c 对上，最后把 a 换成 u。这条路用左上角 `"c" → "c"` 的结果，再加一步。

如果最后一步选删掉 a，就看 `"c" → "cu"` 已经要几步，再加一次删除。如果最后补上 u，就看 `"ca" → "c"` 要几步，再加一次插入。三条路取最便宜的。如果最后两个字符本来一样，沿左上角走时可以直接保留它们，花费是 0。

```python
def edit_distance_table(a, b):
    m, n = len(a), len(b)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        dp[i][0] = i
    for j in range(n + 1):
        dp[0][j] = j

    for i in range(1, m + 1):
        for j in range(1, n + 1):
            change = int(a[i - 1] != b[j - 1])
            dp[i][j] = min(
                dp[i - 1][j] + 1,         # 删除
                dp[i][j - 1] + 1,         # 插入
                dp[i - 1][j - 1] + change # 替换，或原样保留
            )
    return dp[m][n]
```

**只问最少几步的话，不必把整张表都留在内存里。** 填新的一格时，只用得到上一行的上方、左上方，以及这一行刚算过的左边。于是我只保留上一行和当前行。插入与删除代价一样，交换两个字符串不会改变距离，所以我把较短的那个放在列上，行就更短了。

```python
def edit_distance(a, b):
    if len(a) < len(b):
        a, b = b, a

    previous = list(range(len(b) + 1))
    for i, src in enumerate(a, 1):
        current = [i] + [0] * len(b)
        for j, dst in enumerate(b, 1):
            current[j] = min(
                previous[j] + 1,
                current[j - 1] + 1,
                previous[j - 1] + int(src != dst),
            )
        previous = current
    return previous[-1]
```

## 深入理解

### 第一行、第一列和三个邻居怎么看

第一行表示从空串出发，目标有几个字符就得插入几次。第一列表示把原串改成空串，有几个字符就得删几次。填中间格子时，我用「上面删、左边插、左上对齐两个末尾」记方向。

![cat 到 cut 的编辑距离表，在 ca 到 cu 一格，高亮上方、左方和左上方三个前驱](/media/edit-distance-prefix-table.svg)

> **从三个邻居填出 ca 到 cu 的距离**。蓝色左上格已经把 c 和 c 对齐，加一次替换就能完成。另两个候选都要走 2 步。继续填到底，右下角给出 cat 到 cut 的答案 1。
>
> 本题绘制。前缀矩阵和转移规则参考 [Wagner–Fischer 算法说明](https://www.levenshtein.net/wagner-fischer-algorithm)。

对长度为 $m$ 和 $n$ 的两个串，只计算各前缀一次。两套写法时间都为 $O((m+1)(n+1))$，当两串都非空时通常写作 $O(mn)$。整张表用 $O((m+1)(n+1))$ 空间，滚动行只用 $O(\min(m,n)+1)$。

## 可能追问

- **要输出到底改了哪些字符呢？** 保留整张表，从右下角往回找哪一个邻居满足最小值。遇到并列时任选一条最短路径，最后倒过来看操作顺序。只存两行的版本没有留这条回溯路径。
- **能把交换相邻字符也算一步吗？** 这题只允许插入、删除和替换。比如 `"ab"` 到 `"ba"` 要两步。如果题目改成允许相邻交换，状态和转移也要相应调整。

## 来源

- 用户提供的 `09_京东零售平台算法开发.md:265`，原条目 `exam09-2`。
- [LeetCode 72 · Edit Distance](https://leetcode.com/problems/edit-distance/)。
