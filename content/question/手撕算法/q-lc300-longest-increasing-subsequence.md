{"id":"q-lc300-longest-increasing-subsequence","title":"LeetCode 300：最长递增子序列","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 300 最长递增子序列：主解法 O(n²) DP，dp[i] 表示以 i 结尾的 LIS 长度，向前找更小元素转移；另解法贪心 + 二分维护 tails 数组做到 O(n log n)，两张图分别展示 dp 转移与 tails 替换过程。","tags":["手撕算法","LeetCode","LC 300","动态规划","二分查找","子序列"],"related":[],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 19 题","updatedAt":"2026-12-31T08:55:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc300-longest-increasing-subsequence`
- **对应原题**：LeetCode 300. 最长递增子序列（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/longest-increasing-subsequence/)｜[英文站](https://leetcode.com/problems/longest-increasing-subsequence/)
- **考点**：动态规划、二分查找、子序列
- **优先级**：A · 中等

### 题目描述

给定整数数组 `nums`，找出其中**最长严格递增子序列**（LIS）的长度。子序列可以跳过某些元素但不能改变剩余元素的相对顺序。

**LeetCode 方法名**：`lengthOfLIS`，传入数组 `nums`，返回长度。数组长度范围为 $1 \leq n \leq 2500$，$-10^4 \leq nums[i] \leq 10^4$。进阶要求给出 $O(n \log n)$ 做法。

| 输入 | 输出 | 原因 |
| --- | --- | --- |
| `nums = [10,9,2,5,3,7,101,18]` | `4` | 如 `[2,3,7,101]` 或 `[2,5,7,101]` |
| `nums = [0,1,0,3,2,3]` | `4` | `[0,1,2,3]` |
| `nums = [7,7,7,7]` | `1` | 严格递增，相等不算 |

## 题目分析

先明确「子序列」与「子数组」的区别：元素可以不连续，但相对顺序不变，所以排序后取前 k 个是不行的。

**DP 定义**：`dp[i]` = **以 `nums[i]` 结尾**的最长递增子序列长度。「以 i 结尾」这个限制是转移的关键——它让相邻状态之间有了确定的关系：所有能接在 `nums[i]` 前面的元素 `nums[j]` 必须满足 $j < i$ 且 $nums[j] < nums[i]$，此时 `dp[i] = dp[j] + 1`。取所有合法 `j` 的最大值，没有合法 `j` 时 `dp[i] = 1`（自己单独成序列）。答案不是 `dp[n-1]`——LIS 可能以任何位置结尾，要取 `max(dp)`。

![LC 300 DP 转移过程：示例数组每个位置显示 dp 值与最优转移来源，5、3、7、101、18 的转移箭头展示「向前找更小元素」的规则](/media/q-lc300-longest-increasing-subsequence-dp.svg)

图 1　`nums = [10,9,2,5,3,7,101,18]` 的 dp 计算结果。每个格子上方的箭头指向该位置的最优转移来源：7 的 dp 值 3 来自 5（或 3，取先算到的最大值），101 和 18 的 dp 值 4 都来自 7。

**另一种解法：贪心 + 二分，$O(n \log n)$**

维护数组 `tails`：`tails[k]` 是「长度为 k+1 的递增子序列中，**结尾元素的最小可能值**」。逐个处理元素：

- 若 `x` 大于 `tails` 末尾，直接追加，LIS 长度加一；
- 否则在 `tails` 中找到第一个 `>= x` 的位置，用 `x` **替换**它——让同长度的序列结尾更小，给后面留更多接续机会。

`tails` 始终有序，所以替换位置可以二分查找。注意 `tails` 本身**不是**某个具体的 LIS，但它的长度始终等于当前 LIS 长度。

![LC 300 贪心 + 二分过程：tails 数组逐元素的追加与替换快照，替换时用二分定位第一个大于等于当前值的位置](/media/q-lc300-longest-increasing-subsequence-tails.svg)

图 2　同一示例的 `tails` 演进。绿色是追加（LIS 变长），橙色是替换（长度不变、结尾变小）。最终 `tails = [2, 3, 7, 18]`，长度 4 即答案；注意 18 替换的是 101，它对应的是另一条 LIS `[2, 3, 7, 18]`。

## 参考回答

主解法 DP：

```python
def length_of_lis(nums):
    n = len(nums)
    dp = [1] * n                 # 以 nums[i] 结尾的 LIS 长度

    for i in range(1, n):
        for j in range(i):
            if nums[j] < nums[i] and dp[j] + 1 > dp[i]:
                dp[i] = dp[j] + 1

    return max(dp)
```

另一种解法，贪心 + 二分：

```python
import bisect

def length_of_lis(nums):
    tails = []

    for x in nums:
        pos = bisect.bisect_left(tails, x)  # 第一个 >= x 的位置
        if pos == len(tails):
            tails.append(x)                 # x 比所有结尾都大，LIS 变长
        else:
            tails[pos] = x                  # 替换，让同长度结尾更小

    return len(tails)
```

DP 版双循环直接对应转移定义，适合面试先讲清状态设计；二分版代码更短、复杂度更低，`bisect_left` 保证严格递增（相等元素会走替换分支）。提交 LeetCode 时将函数名改为 `lengthOfLIS`。

## 复杂度分析

| 指标 | DP | 贪心 + 二分 | 依据 |
| --- | --- | --- | --- |
| 时间 | $O(n^2)$ | $O(n \log n)$ | DP 每个位置向前扫一遍；二分版每元素一次二分，$\log(\text{tails 长度}) \leq \log n$ |
| 空间 | $O(n)$ | $O(n)$ | 分别是 `dp` 数组与 `tails` 数组 |

## 关键知识点与面试追问

### 为什么「以 i 结尾」而不是「前 i 个元素中的 LIS」？

若定义为「前缀中的 LIS」，状态之间没有必然联系：前 i 个的最优解不一定能延伸到第 i+1 个元素，转移无从下手。「以 i 结尾」给状态加了一个可衔接的锚点，是子序列类 DP 的通用套路（如编辑距离、最大子数组和的前缀版本同理）。

### `tails` 为什么始终有序？替换会不会破坏它？

`tails` 有序由归纳保证：初始为空；追加发生在 x 大于末尾时，有序不变；替换发生在 `tails[pos] >= x` 且 `tails[pos-1] < x` 处，新值仍然夹在两侧之间。所以每次替换后仍有 `tails[pos-1] < x <= tails[pos]`，严格有序成立。也正因为有序，二分才合法——这是「维护一个单调数组 + 二分加速」的典型模式，同款思路还出现在逐层重构、最长非递减子序列等变体上。

**参考资料**：[LeetCode 300. 最长递增子序列](https://leetcode.cn/problems/longest-increasing-subsequence/)。
