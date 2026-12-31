{"id":"q-lc4-median-of-two-sorted-arrays","title":"LeetCode 4：寻找两个正序数组的中位数","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 4 寻找两个正序数组的中位数（优先级 B·困难）：在较短数组上二分切分位置 i，令 j=(m+n+1)//2-i，使左半整体不超过右半（交叉不等式 a1≤b2 且 b1≤a2）；空侧用 ±∞ 哨兵。时间 O(log min(m,n))、空间 O(1)。","tags":["手撕算法","LeetCode","LC 4","二分查找"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 35 题","factStatus":"LeetCode 4 原题，难度困难，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已用临时脚本与「合并排序后取中位数」的暴力解法在 5000 组随机数组对（含空数组、负数、重复值）上对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T08:28:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc4-median-of-two-sorted-arrays`
- **对应原题**：LeetCode 4. 寻找两个正序数组的中位数（困难）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/median-of-two-sorted-arrays/)｜[英文站](https://leetcode.com/problems/median-of-two-sorted-arrays/)
- **考点**：二分查找
- **优先级**：B · 困难

### 题目描述

给定两个大小分别为 `m` 和 `n` 的正序（从小到大）数组 `nums1` 和 `nums2`，找出并返回这两个正序数组的中位数。要求算法的时间复杂度为 $O(\log(m+n))$。

- $0 \le m, n \le 1000$，$1 \le m + n \le 2000$
- $-10^6 \le \text{nums1}[i], \text{nums2}[i] \le 10^6$

**LeetCode 方法名**：`findMedianSortedArrays`，传入两个有序列表 `nums1`、`nums2`，返回中位数（整数或浮点数）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `nums1 = [1,3]`, `nums2 = [2]` | `2` | 合并为 `[1,2,3]`，中位数为 2 |
| `nums1 = [1,2]`, `nums2 = [3,4]` | `2.5` | 合并为 `[1,2,3,4]`，中位数为 `(2+3)/2` |
| `nums1 = []`, `nums2 = [1]` | `1` | 其中一个数组为空 |

## 题目分析

把两个数组合并再排序需要 $O(m+n)$，达不到对数复杂度。换个角度：中位数只取决于「左半部分的最大元素」和「右半部分的最小元素」，不需要真的合并。于是在两个数组上各切一刀，用二分找到合适的切分位置。

设较短的数组为 `nums1`（长度 $m$），较长的为 `nums2`（长度 $n$），$m \le n$。在 `nums1` 下标 `i` 处、`nums2` 下标 `j` 处切开，左边共取 $(m+n+1)//2$ 个元素，即 $j = (m+n+1)//2 - i$。记切口两侧的四个边界：

| 记号 | 含义 | 越界时的哨兵 |
| --- | --- | --- |
| `a1` | `nums1[i-1]` | `i == 0` 时取 $-\infty$ |
| `a2` | `nums1[i]` | `i == m` 时取 $+\infty$ |
| `b1` | `nums2[j-1]` | `j == 0` 时取 $-\infty$ |
| `b2` | `nums2[j]` | `j == n` 时取 $+\infty$ |

切分合法要求左半所有元素都不大于右半所有元素。由于两个数组各自有序，只需检查交叉的两组：`a1 <= b2` 且 `b1 <= a2`。若不合法：

- `a1 > b2`：`nums1` 左半取多了，要减小 `i`，令 `right = i - 1`；
- `b1 > a2`：`nums1` 左半取少了，要增大 `i`，令 `left = i + 1`。

合法之后，中位数就是 `max(a1, b1)`（总长为奇数）或 `(max(a1, b1) + min(a2, b2)) / 2`（总长为偶数）。

只在较短的数组上二分 `i`，是为了保证 `j` 不会越界：当 $m \le n$ 时，对任意 $i \in [0, m]$，都有 $0 \le (m+n+1)//2 - i \le n$，因此 `j` 自动落在 $[0, n]$ 内，不必额外夹逼。

![二分划分示例：nums1=[1,2]、nums2=[3,4]，第 1 轮 i=1、j=1 因 b1=3>a2=2 不合法而增大 i；第 2 轮 i=2、j=0 满足交叉不等式，中位数 (2+3)/2=2.5](/media/q-lc4-median-of-two-sorted-arrays.svg)

图 1　浅蓝为左半、浅绿为右半；用 $\pm\infty$ 作哨兵后，空侧不需要单独讨论。

## 参考回答

```python
def find_median_sorted_arrays(nums1, nums2):
    if len(nums1) > len(nums2):
        nums1, nums2 = nums2, nums1  # 始终在较短数组上二分
    m, n = len(nums1), len(nums2)
    total = m + n
    left_size = (total + 1) // 2     # 左半元素个数，奇数时左半多一个
    left, right = 0, m              # 二分的是切分位置 i

    while left <= right:
        i = (left + right) // 2
        j = left_size - i
        a1 = float("-inf") if i == 0 else nums1[i - 1]
        a2 = float("inf") if i == m else nums1[i]
        b1 = float("-inf") if j == 0 else nums2[j - 1]
        b2 = float("inf") if j == n else nums2[j]

        if a1 <= b2 and b1 <= a2:
            if total % 2:
                return max(a1, b1)
            return (max(a1, b1) + min(a2, b2)) / 2
        elif a1 > b2:
            right = i - 1           # nums1 左半取多了
        else:
            left = i + 1            # nums1 左半取少了
```

提交 LeetCode 时把函数名改成 `findMedianSortedArrays`。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(\log \min(m,n))$ | 在较短数组的长度 $m$ 上二分，每轮只需 $O(1)$ 次下标访问与比较，满足题目要求的 $O(\log(m+n))$ |
| 空间 | $O(1)$ | 只用了固定几个下标与边界变量，没有合并或复制数组 |

$m$、$n$ 为两个数组的长度。

## 关键知识点与面试追问

### 1. 为什么左半取 `(m+n+1)//2` 而不是 `(m+n)//2`？

总长为奇数时，中位数是第 $(m+n+1)//2$ 小的元素，让它落在左半，答案才能直接用 `max(a1, b1)` 取出。若取 `(m+n)//2`，例如 `nums1 = []`、`nums2 = [1,2,3]` 时左半只有 1 个元素，`max` 得到 1 而非中位数 2。总长为偶数时两者相等，不影响。

### 2. 除了二分切分，还有别的 $O(\log(m+n))$ 做法吗？

有：每次比较两个数组第 $k/2$ 小的元素，丢掉较小那一侧的前 $k/2$ 个元素（被丢掉的元素不可能落在第 $k$ 小之前），循环缩小 $k$ 直到 $k=1$。两种做法本质都是「不合并就定位中位数」，切分法把边界条件集中成两个交叉不等式，代码更短、也更不容易写错；按 $k/2$ 淘汰的做法在处理短数组越界时分支更多。

**参考资料**：[LeetCode 4 题解区](https://leetcode.cn/problems/median-of-two-sorted-arrays/solution/)。
