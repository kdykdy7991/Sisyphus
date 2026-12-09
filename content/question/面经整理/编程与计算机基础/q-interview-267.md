{"id":"q-interview-267","title":"给定二维 0/1 网格，如何统计按上下左右连通的岛屿数量？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"遇到没走过的陆地就加一，迭代 DFS 标完整座岛。解释四向连通、提前标记与原地改网格的取舍。","tags":["算法","网格","深度优先搜索","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:11:26.462Z","source":"《21_盛大AI》面经，原条目 267，对应 LeetCode 200。","factStatus":"按矩形网格、四向连通编写，参考代码保留原网格并兼容整数和题库字符表示。"}

## 题目信息

在矩形网格里，1 是陆地，0 是水。两格陆地上下或左右挨着就算连通，斜着碰到不算。返回连通的陆地块数。代码接受整数 `0` / `1`，也接受 LeetCode 题面的字符 `"0"` / `"1"`。

## 参考回答

**我会把网格从左上到右下扫一遍。** 碰到水就跳过。碰到一格还没走过的陆地，我就给岛屿数加一。接着把跟它上下左右连起来的陆地走完，全部标成来过。这样下次扫到同一座岛的另一块陆地时，我看到标记就跳过去。

比如第一行前两格都是陆地，我只在第一格加一。第二格虽然也是 1，但刚才从第一格走过去时已经标过了。代码里我用一个栈存接下来要走的格子，放进栈的那一刻就做标记。

```python
def count_islands(grid):
    if not grid or not grid[0]:
        return 0

    rows, cols = len(grid), len(grid[0])
    visited = set()
    islands = 0
    steps = ((1, 0), (-1, 0), (0, 1), (0, -1))

    for r in range(rows):
        for c in range(cols):
            if grid[r][c] not in (1, "1") or (r, c) in visited:
                continue

            islands += 1
            visited.add((r, c))
            stack = [(r, c)]

            while stack:
                row, col = stack.pop()
                for dr, dc in steps:
                    nr, nc = row + dr, col + dc
                    if (0 <= nr < rows and 0 <= nc < cols
                            and grid[nr][nc] in (1, "1")
                            and (nr, nc) not in visited):
                        visited.add((nr, nc))
                        stack.append((nr, nc))
    return islands
```

## 深入理解

### 为什么一发现新陆地就能加一

一次搜索会把能从起点走到的陆地全标上。下一次还碰得到没标过的陆地，就说明刚才那座岛走不到这里。拿下面的图看，蓝色和橙色虽然有地方斜角相碰，上下左右没有路，所以得分开算。`rows × cols` 个格子里每个最多入栈一次，时间为 $O(RC)$，额外空间最坏也是 $O(RC)$。

![四乘五网格里三个岛分别着色，斜角相碰的陆地分属不同岛](/media/number-of-islands-flood-trace.svg)

> **只给新遇到的岛加一**。从左上角出发先标完左侧三格，继续扫时分别找到右上和右下的岛。图中的颜色表示一轮搜索能走到哪些格。
>
> 本题绘制。逐格扫描和整岛标记的思路参考 [LiveFireDev 的岛屿遍历演示](https://livefiredev.com/number-of-islands-leetcode-explained-with-animations-visualizations/)。

### 为什么要进栈就标记

想象一块陆地左边和上边都能走到它。要是等到出栈才标，两边在它真正被处理前都可能把它放进栈。进栈时记下来，就等于告诉后面的格子「它已经排队了」。

## 可能追问

- **能不能省掉 visited？** 如果可以改输入，走到陆地就把那格写成水，省下独立的标记集合。显式栈最坏仍可能很大，所以总辅助空间最坏仍是 $O(RC)$。
- **换成 BFS 可以吗？** 可以。把栈换成队列，在入队时标记。只统计连通块时，两种遍历的答案相同。
- **为什么不用递归 DFS？** 递归更短，但一条很长的蛇形岛可能超过 Python 的递归深度。显式栈避开了这个限制。
- **如果网格上陆地是慢慢加上来的呢？** 那是另一种输入。每次新增一格，先算一座新岛，再用并查集合并相邻岛。每成功合并一次，数量减一。

## 来源

- 用户提供的 `21_盛大AI.md:127`，原条目 `267`。
- [LeetCode 200 · Number of Islands](https://leetcode.com/problems/number-of-islands/)。
