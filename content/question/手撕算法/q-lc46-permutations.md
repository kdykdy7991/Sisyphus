{"id":"q-lc46-permutations","title":"LeetCode 46：全排列","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 46 全排列：回溯遍历决策树，每层从未使用的数字中选一个入路径，走到底收录快照再撤销选择换分支；讲清 path[:] 快照、used 标记与回退三件套，时间 O(n·n!)、空间 O(n)。","tags":["手撕算法","LeetCode","LC 46","回溯","递归"],"related":[],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 16 题","updatedAt":"2026-12-31T08:40:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc46-permutations`
- **对应原题**：LeetCode 46. 全排列（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/permutations/)｜[英文站](https://leetcode.com/problems/permutations/)
- **考点**：回溯
- **优先级**：A · 中等

### 题目描述

给定一个**不含重复数字**的整数数组 `nums`，返回它的**所有可能的全排列**，顺序不限。

**LeetCode 方法名**：`permute`，传入数组 `nums`，返回排列列表。数组长度范围为 $1 \leq n \leq 6$，元素互不相同。

| 输入 | 输出 | 原因 |
| --- | --- | --- |
| `nums = [1,2,3]` | `[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]` | 3 个数字共 $3! = 6$ 种排法 |
| `nums = [0,1]` | `[[0,1],[1,0]]` | 两个排列 |
| `nums = [1]` | `[[1]]` | 单元素只有一个排列 |

## 题目分析

生成排列的过程就是一棵**决策树**：第 1 层决定第一个位置放谁（3 种选法），第 2 层在剩下的数字里决定第二个位置（2 种），第 3 层只剩 1 种。走到叶子，路径上累积的数字恰好构成一个完整排列；走完一条路径后**退回上一格，换下一个分支**，就能遍历所有叶子而不重不漏。

![LC 46 全排列回溯决策树：根节点是空路径，每层从未使用数字中选一个，6 条根到叶路径对应 6 个排列，叶子上方的橙色虚线示意走完后回溯](/media/q-lc46-permutations.svg)

图 1　以 `nums = [1,2,3]` 为例的完整决策树。蓝色节点是「当前已选路径」，绿色叶子是完整排列；任何时刻已用过的数字不能再选，所以第二层每支只剩 2 个分支。

「退回换分支」用代码表达就是回溯三件套：进入分支时**记录选择**（`path.append` 加 `used[i] = True`），递归返回后**撤销选择**（`path.pop` 加 `used[i] = False`）。撤销这一步是关键——不撤销，回到上一层时 `used` 里还是占着的位置，剩下的分支就没法选了。

## 参考回答

```python
def permute(nums):
    result = []
    path = []                      # 当前已选路径
    used = [False] * len(nums)     # 每个数字是否已被选

    def backtrack():
        if len(path) == len(nums):
            result.append(path[:])  # 收录快照，不能直接存 path
            return
        for i in range(len(nums)):
            if used[i]:
                continue
            used[i] = True          # 做选择
            path.append(nums[i])
            backtrack()
            path.pop()              # 撤销选择
            used[i] = False

    backtrack()
    return result
```

两处最容易写错：一是收录结果必须用 `path[:]` 复制快照，因为回溯结束后 `path` 会被逐步清空，直接存引用最终得到一串空列表；二是 `pop` 与 `used[i] = False` 必须成对出现在递归调用之后，顺序无所谓，但漏掉任何一个都会漏解或重解。

提交 LeetCode 时将函数名改为 `permute` 即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n \cdot n!)$ | 共 $n!$ 个叶子（排列），每个排列收录时要复制长度为 $n$ 的快照；树中间层的工作量是 $O(1)$ 级别的选择与撤销 |
| 空间 | $O(n)$ | 不计输出时，开销为递归深度 $O(n)$、`path` $O(n)$、`used` $O(n)$；输出本身占 $O(n \cdot n!)$ |

## 关键知识点与面试追问

### 如果数组里有重复数字怎么办？

对应 LeetCode 47「全排列 II」：先排序，让相同数字相邻，再在**同一层**跳过重复候选——`if i > 0 and nums[i] == nums[i-1] and not used[i-1]: continue`。`not used[i-1]` 保证只在「前一个相同数字还没被本层使用」时跳过，避免误砍不同层的合法选择。核心思想是「同层不重、跨层可重」。

### 不用 `used` 数组行不行？

可以，常用替代是**交换法**：把候选元素换到当前位置 `pos` 上，递归处理 `pos + 1`，返回后再换回来。省掉 `used` 数组，但会打乱输入数组的元素顺序（靠换回来恢复），且输出的排列顺序与 used 版不同。面试中说清「两种写法等价、只是候选枚举方式不同」即可。

**参考资料**：[LeetCode 46. 全排列](https://leetcode.cn/problems/permutations/)。
