{"id":"q-interview-exam14-2","title":"给定整数数组，如何找出所有和为 0 且不重复的三元组？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从三重枚举推到排序加双指针，手写 Python 返回所有唯一的零和三元组，讲清指针移动、去重与复杂度。","tags":["算法","数组","双指针","Python"],"related":["q-interview-exam14-1"],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T08:37:55.305Z","source":"用户提供的《14_Deepwisdom》面经，原条目 exam14-2。题设参照 LeetCode 15，解法核对 The DSA Handbook。核验日期 2026-12-09","factStatus":"原面经只记录题名。输入输出约定参照 LeetCode 15，Python 实现已与暴力法对拍。"}

## 题目信息

- 问题类型：算法（手写代码）
- 原问：「两数之和，三数之和」，出现于 1 份面经。
- 本题按 [LeetCode 15](https://leetcode.com/problems/3sum/) 的口径展开：给定整数数组，选三个不同下标，使对应元素之和为 0。返回所有按**数值组合**去重的三元组，输出顺序不限。值可以重复，例如输入有三个 0 时，`[0, 0, 0]` 是一组有效答案。没有答案时返回 `[]`。

## 考察意图

从两数之和迁移「固定一个数，找它的补数」的思路。现场要讲清三件事：排序后为什么只移动一侧、找到一组后为什么还要继续扫、三个下标不同与三元组按值去重如何同时满足。

## 参考回答

先枚举三个递增下标 `i < j < k`，和为 0 时，把三个值排序后放进集合。递增下标保证元素位置不同，排序后的元组保证同一组值只保留一次。这能作为正确性基线，但要枚举 $O(n^3)$ 个组合。

```python
def three_sum_brute(nums):
    result = set()
    n = len(nums)
    for i in range(n - 2):
        for j in range(i + 1, n - 1):
            for k in range(j + 1, n):
                if nums[i] + nums[j] + nums[k] == 0:
                    result.add(tuple(sorted((nums[i], nums[j], nums[k]))))
    return [list(triplet) for triplet in result]
```

我会先把数组升序排序，再固定一个数 `a`，从它右侧解一次有序数组上的两数之和，目标和是 `-a`。两个指针一开始指向右侧区间的两端。三数之和偏小，就右移左指针换大一点的数；偏大，就左移右指针换小一点的数。命中时记录答案，让双指针向内移并跳过相同值，再找下一组。外层固定值重复时也跳过。

```python
def three_sum(nums):
    values = sorted(nums)
    result = []
    n = len(values)

    for i in range(n - 2):
        first = values[i]
        if first > 0:
            break
        if i > 0 and first == values[i - 1]:
            continue

        left, right = i + 1, n - 1
        while left < right:
            total = first + values[left] + values[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                result.append([first, values[left], values[right]])
                left += 1
                right -= 1
                while left < right and values[left] == values[left - 1]:
                    left += 1
                while left < right and values[right] == values[right + 1]:
                    right -= 1

    return result
```

## 深入理解

### 为什么只移动一侧也不会漏解

固定第一个数后，所有尚未排除的数对都在 `[left, right]` 内。

| 当前三数和 | 可以排除的候选 | 指针动作 |
| --- | --- | --- |
| 小于 0 | 右端已经是区间最大值。固定当前左端，换任何更靠左的搭档，三数和只会更小或相等 | 排除当前左端，`left += 1` |
| 大于 0 | 左端已经是区间最小值。固定当前右端，换任何更靠右的搭档，三数和只会更大或相等 | 排除当前右端，`right -= 1` |
| 等于 0 | 固定任意一端的值，能凑成 0 的另一端数值唯一。继续使用任何一端的重复值，只会得到刚记录的三元组 | 记录答案，两端向内移动并跳过刚用过的值 |

### 用一个例子走一遍

对 `[-1, 0, 1, 2, -1, -4]` 排序后得到 `[-4, -1, -1, 0, 1, 2]`。图中只画关键状态，省略固定 `-4` 时其余几次偏小的比较。

![三数之和双指针走查，展示和偏小、两次命中、跳过第二个固定值和和偏大](/media/three-sum-two-pointers-trace.svg)

> **排序后的固定值与双指针走查**。每行是一次比较，紫色为固定值，蓝色为左指针，橙色为右指针。第 2 行两个 `-1` 来自不同下标，可以同时入选。两次命中后，外层跳过第二个作为固定值的 `-1`。
>
> 本题绘制，测试数组来自 [LeetCode 15 的示例 1](https://leetcode.com/problems/3sum/)，移动规则参考 [The DSA Handbook 的 3Sum 题解](https://dsa.handbook.academy/editorials/lc-015-3sum/)。

### 三元组去重为何不会丢掉重复数值

- **固定值去重**：第二个相同值右侧的候选范围，是第一个相同值右侧范围的子集。固定第一个 `-1`时，第二个 `-1`依然能作左指针，所以 `[-1, -1, 2]`会被正常找到。
- **左右端去重**：只在命中后跳过刚用过的端点值。例如 `[-2, 0, 0, 2, 2]`里有多种下标组合，但都只产生同一组 `[-2, 0, 2]`。
- **下标独立**：每轮保证 `i < left < right`。`[0, 0, 0, 0]`返回一次 `[[0, 0, 0]]`，`[0, 0, 1]`则返回 `[]`。固定值大于 0 才能提前结束，遇到 0 仍可能找到三个 0。

### 复杂度与取舍

排序花 $O(n\log n)$。每个固定下标最多使左右指针各走一趟，跳过重复项也算在这趟里，所以总时间为 $O(n^2)$。双指针扫描只用 $O(1)$ 额外空间。上面的 Python 写法用 `sorted(nums)`保留原数组，计入副本及排序辅助空间、排除输出，额外空间为 $O(n)$。暴力法按值去重需要集合，若有 $k$ 个唯一答案，集合需要 $O(k)$ 空间。

## 可能追问

- **能沿用两数之和的哈希表吗？** 可以。每固定一个数，就在右侧用新的集合查补数，找到一对后继续扫描，再把命中的三元组规范化后加入结果集合。平均时间同为 $O(n^2)$，并且不依赖全局排序，代价是还要维护扫描集合与结果去重。
- **如果和改为任意目标值呢？** 将三数和与目标值比较，移动和去重规则相同。固定值大于 0 的剪枝只适用于目标为 0。任意目标可改为在当前固定值与其右侧最小两数之和已经超过目标时提前结束。
- **如果要返回全部下标组合呢？** 原题按值跳过重复项的规则得调整。应保留原下标，并展开重复值对应的合法位置组合。全 0 数组可以产生 $\binom{n}{3}$ 组下标，单是输出就可能达到 $O(n^3)$。

## 关联阅读与来源

- [两数之和](#/doc/q-interview-exam14-1) 讲解如何用哈希表找一个满足条件的下标对。

- 用户提供的面经 `14_Deepwisdom.md:144`，原条目 `exam14-2`。原文仅记录题名，以上是复习用参考解法。
- [LeetCode 15 · 3Sum](https://leetcode.com/problems/3sum/)，用于核对题设、重复值与期望输出。
- [The DSA Handbook · 3Sum](https://dsa.handbook.academy/editorials/lc-015-3sum/)，用于核对双指针推演和去重规则。
