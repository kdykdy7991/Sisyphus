{"id":"q-lc53-maximum-subarray","title":"LeetCode 53：最大子数组和","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 53 最大子数组和（优先级 S·中等）：把状态定义成「以 nums[i] 结尾的最大连续子数组和」，递推 dp[i] = max(dp[i-1] + nums[i], nums[i])，答案取所有 dp[i] 的最大值而不是 dp[n-1]；dp[i] 只依赖 dp[i-1]，可压成一个变量，空间 O(1)。另给题目进阶要求的分治解法（O(n log n)），并说明起止下标、环形数组等常见变体。","tags":["手撕算法","LeetCode","LC 53","动态规划"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 7 题","factStatus":"LeetCode 53 原题，难度中等，题面、约束与进阶要求取自 LeetCode 中文站；参考实现为纯标准库 Python，已与暴力枚举随机对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T06:40:57.000Z"}

## 题目信息

- **题目 ID**：`q-lc53-maximum-subarray`
- **对应原题**：LeetCode 53. 最大子数组和（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/maximum-subarray/)｜[英文站](https://leetcode.com/problems/maximum-subarray/)
- **考点**：动态规划
- **优先级**：S · 中等

### 题目描述

给定整数数组 `nums`，找出一个具有最大和的**连续子数组**（子数组最少包含一个元素），返回它的最大和。子数组是数组中的一个连续部分。

- $1 \le \text{nums.length} \le 10^5$
- $-10^4 \le \text{nums}[i] \le 10^4$

**LeetCode 方法名**：`maxSubArray`，传入数组，返回最大和。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `nums = [-2,1,-3,4,-1,2,1,-5,4]` | `6` | 连续子数组 `[4,-1,2,1]` 的和最大 |
| `nums = [1]` | `1` | 单元素数组 |
| `nums = [5,4,-1,7,8]` | `23` | 整个数组就是最优解 |

**进阶**：实现 $O(n)$ 解法后，尝试用分治法求解。

## 题目分析

### 1. 暴力为什么不行

枚举起点 `i` 和终点 `j`，把 `nums[i..j]` 加起来取最大值，时间 $O(n^2)$。`n` 到 $10^5$ 时是 $10^{10}$ 量级的加法，必然超时。

### 2. 状态定义：「以 i 结尾」而不是「前 i 个里最好的」

`dp[i]` 表示**以 `nums[i]` 结尾**的最大连续子数组和。

这个限定是整道题的关键。如果定义成「前 `i` 个元素里的最大子数组和」，`dp[i]` 没法从 `dp[i-1]` 推出来——不知道那个最优子数组是否紧挨着 `i`，也就无法判断 `nums[i]` 能不能接上去。限定「以 `i` 结尾」之后，相邻状态天然首尾相接：上一个状态必然以 `i-1` 结尾，`nums[i]` 接上去仍然连续。

### 3. 递推：接上去，还是重新开始

以 `nums[i]` 结尾的子数组只有两种来历：

- 接着前面那段继续：`dp[i-1] + nums[i]`；
- 从 `nums[i]` 自己开始：`nums[i]`。

取大的那个：

$$
dp[i] = \max(dp[i-1] + nums[i],\; nums[i])
$$

`dp[i-1]` 为负时带上它只会拖低总和，第二项胜出；为正时接上去更划算。`dp[0] = nums[0]`，从左到右遍历。

### 4. 手算一遍

`nums = [-2,1,-3,4,-1,2,1,-5,4]`：

| `i` | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `nums[i]` | -2 | 1 | -3 | 4 | -1 | 2 | 1 | -5 | 4 |
| `dp[i]` | -2 | 1 | -2 | 4 | 3 | 5 | **6** | 1 | 5 |
| 选择 | 起点 | 重新开始 | 接上 | 重新开始 | 接上 | 接上 | 接上 | 接上 | 接上 |

`i = 1` 时 `dp[0] = -2` 是负的，带上它不如让 `1` 自己开始；`i = 3` 同理，`4` 甩掉 `-2`；`i = 4` 起 `dp[i-1]` 一直为正，一路累加到 `i = 6` 得到 `6`。

![横向排开 9 个下标：上排是 nums 的值，中排是 dp 的值，下排标注每一步选的是「接上」还是「重新开始」；dp[6] 用绿色实心标出为最大值，下方括号圈出 nums[3..6] 即最大子数组 [4,-1,2,1]；底部给出递推式并提示答案是所有 dp 的最大值而非最后一个](/media/q-lc53-maximum-subarray.svg)

图 1　`dp[i]` 逐步推导：负前缀被丢弃，正前缀被延续，最大值出现在 `i = 6`。

### 5. 答案不是 `dp[n-1]`

最大子数组不一定以最后一个元素结尾。上例 `dp[8] = 5`，答案却是 `dp[6] = 6`。所以遍历时要额外用一个变量记下所有 `dp[i]` 的最大值。

### 6. 两个易错点

- **初始化必须是 `nums[0]`，不能是 0。** 子数组至少包含一个元素，不存在「空子数组」。全负数数组 `[-3,-1,-2]` 的答案是 `-1`，把初值写成 0 会返回错误的结果 0。
- **只需保留上一个状态。** `dp[i]` 只依赖 `dp[i-1]`，整个 dp 数组可以压成一个变量，空间从 $O(n)$ 降到 $O(1)$。

## 参考回答

```python
def max_subarray(nums):
    """返回连续子数组的最大和（子数组至少含一个元素）。"""
    cur = best = nums[0]                   # cur 滚动保存 dp[i-1]；best 记下所有 dp[i] 的最大值
    for i in range(1, len(nums)):
        cur = max(cur + nums[i], nums[i])  # 接上前面那段，或从 nums[i] 重新开始
        best = max(best, cur)
    return best
```

几个说明：

- 不用显式判断「前面是不是负数」，`max` 已经做完这个选择。写成 `if cur < 0: cur = nums[i]` / `else: cur += nums[i]` 完全等价。
- 循环从 `1` 开始，因为 `cur` 和 `best` 已经用 `nums[0]` 初始化，直接对应 `dp[0]`。
- 提交 LeetCode 时把函数名改成 `maxSubArray` 即可。

### 另一种解法：分治

题目进阶要求分治。把区间 `[left, right]` 从中间切开，最大子数组只可能出现在三个位置：

1. 完全在左半边：递归求 `solve(left, mid)`；
2. 完全在右半边：递归求 `solve(mid + 1, right)`；
3. 跨越中点：从 `mid` 向左扫一遍取最大延伸和，从中点右侧向右扫一遍取最大延伸和，两者相加。

三者取最大就是当前区间的答案。

```python
def max_subarray_divide(nums):
    """分治法求最大子数组和：O(n log n)。"""
    def solve(left, right):
        if left == right:                      # 只剩一个元素，它自己就是答案
            return nums[left]

        mid = (left + right) // 2
        best_left = solve(left, mid)
        best_right = solve(mid + 1, right)

        # 跨越中点的一段必须同时包含 mid 和 mid+1
        left_sum = cur = nums[mid]
        for i in range(mid - 1, left - 1, -1):  # 从 mid 向左延伸到 left
            cur += nums[i]
            left_sum = max(left_sum, cur)

        right_sum = cur = nums[mid + 1]
        for i in range(mid + 2, right + 1):     # 从 mid+1 向右延伸到 right
            cur += nums[i]
            right_sum = max(right_sum, cur)

        return max(best_left, best_right, left_sum + right_sum)

    return solve(0, len(nums) - 1)
```

三个易错点：

- 跨中点那一段必须**同时包含 `mid` 和 `mid + 1`**，否则左右两半拼起来不连续；所以左侧扫描从 `nums[mid]` 起、右侧从 `nums[mid + 1]` 起。
- 左侧扫描要一直取到 `left`（`range(mid - 1, left - 1, -1)`），右侧要取到 `right`，循环边界容易写反。
- 递归出口是 `left == right` 并返回 `nums[left]`，不要返回 0——全负数时会出错。

## 复杂度分析

| 解法 | 时间 | 空间 | 依据 |
| --- | --- | --- | --- |
| 滚动变量（主解法） | $O(n)$ | $O(1)$ | 一趟遍历，每个元素做一次加法和两次 `max`；只保留 `cur`、`best` 两个变量 |
| 分治 | $O(n \log n)$ | $O(\log n)$ | 每层合并时向两侧各扫一遍，合计 $O(n)$，递归深度 $\log n$；栈空间 $O(\log n)$ |

`n = 10^5` 时主解法约 $10^5$ 次基本操作，分治约 $1.7 \times 10^6$，都在题目范围内。

## 关键知识点与面试追问

### 1. 贪心解法和动规解法是同一件事吗？

是同一个决策的两种说法。贪心的表述是「当前连续和为负就立刻放弃，从下一个元素重新累加」——负的前缀只会拖累后面，丢掉它一定不亏。对应到动规就是 `dp[i-1] < 0` 时选 `nums[i]` 而不是 `dp[i-1] + nums[i]`。所以贪心不是证明更弱的口诀，而是同一转移的直觉解释。

### 2. 如果要求返回最大子数组的起止下标？

在滚动变量版上多记两个位置：`cur` 重新开始时记下新起点，`best` 更新时记下终点。

```python
def max_subarray_range(nums):
    """返回 (最大和, 起始下标, 结束下标)，下标闭区间。"""
    cur = best = nums[0]
    start = best_start = best_end = 0
    for i in range(1, len(nums)):
        if cur < 0:                          # 前面是负担，从 i 重新开始
            cur = nums[i]
            start = i
        else:
            cur += nums[i]
        if cur > best:
            best, best_start, best_end = cur, start, i
    return best, best_start, best_end
```

### 3. 环形数组的最大子数组和（LeetCode 918）怎么做？

环形多出一种可能：最优子数组跨越数组首尾。跨首尾的最大和 = 整个数组的总和 − 中间被挖掉的那段的最小和。所以答案是 `max(普通最大子数组和, 总和 − 最小子数组和)`。全负数时「总和 − 最小子数组和」等于 0（相当于把整个数组挖掉），此时要单独返回普通最大和。

### 4. 用前缀和能不能做？

能，但要先想清楚怎么用。`pre[j] - pre[i-1]` 能求任意区间和，直接枚举 `i`、`j` 仍是 $O(n^2)$。换成「以 `j` 结尾的最大子数组和 = `pre[j] − min(pre[0..j-1])`」后，边扫边维护历史最小前缀和，就是 $O(n)$——本质上是同一个转移的另一种写法，面试里说得出这一点就够了。

**参考资料**：[LeetCode 53 题解区](https://leetcode.cn/problems/maximum-subarray/solution/)。
