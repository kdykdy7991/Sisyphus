{"id":"q-lc704-binary-search","title":"LeetCode 704：二分查找","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 704 二分查找：在升序且元素唯一的数组上用闭区间二分模板找 target，讲清 left <= right 的区间含义、mid 偏左取整、三种比较后的区间收缩，时间 O(log n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 704","二分模板"],"related":[],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 38 题","updatedAt":"2026-12-31T07:58:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc704-binary-search`
- **对应原题**：LeetCode 704. 二分查找（简单）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/binary-search/)｜[英文站](https://leetcode.com/problems/binary-search/)
- **考点**：二分模板
- **优先级**：S · 简单

### 题目描述

给定一个按**升序**排列、元素**互不相同**的整数数组 `nums`，再给定一个整数 `target`，在数组中查找 `target`：找到则返回其下标，找不到返回 `-1`。

**LeetCode 方法名**：`search`，传入数组 `nums` 和整数 `target`，返回下标。数组长度范围为 $1 \leq n \leq 10^4$，必须写出 $O(\log n)$ 的算法。

| 输入 | 输出 | 原因 |
| --- | --- | --- |
| `nums = [-1,0,3,5,9,12]`，`target = 9` | `4` | `9` 在数组中，下标为 4 |
| `nums = [-1,0,3,5,9,12]`，`target = 2` | `-1` | `2` 不在数组中 |
| `nums = [5]`，`target = 5` | `0` | 单元素数组，命中 |
| `nums = [5]`，`target = -5` | `-1` | 单元素数组，未命中 |

## 题目分析

数组升序且无重复，意味着比较一次就能排除掉一半元素：`nums[mid]` 左边的数全部小于它，右边的数全部大于它。于是维护一段「答案只可能在这里」的区间，每轮取中点比较一次，区间规模减半，最多 $\log_2 n$ 轮就结束。这是二分查找最标准的应用场景——单调 + 无重复。

模板的关键是把**区间含义**说清楚。这里用左闭右闭区间 `[left, right]`：答案若存在，一定落在这个区间内。所有边界写法都由这个定义推出：

- 初始 `left = 0`、`right = n - 1`，整个数组都在候选区间内。
- 区间闭，`left == right` 时区间内还有一个元素没检查，所以循环条件是 `while left <= right`，而不是 `left < right`。
- `nums[mid] < target` 时，`mid` 及其左边都小于目标，下一轮从 `mid + 1` 开始；大于时同理收缩到 `mid - 1`。既然 `mid` 已被检查过，新区间必须把它排除，否则可能死循环。
- 循环正常退出说明区间已空，返回 `-1`。

`mid = (left + right) // 2` 向下取整，使 `mid` 总偏向左半边。只要每轮都严格收缩区间，偏左偏右都能保证终止。

![LC 704 二分查找过程：示例数组上第 1 轮区间 [0,5]、mid=2 处值 3 小于目标排除左半，第 2 轮区间 [3,5]、mid=4 处值 9 命中返回下标 4](/media/q-lc704-binary-search.svg)

图 1　候选区间从 [0, 5] 收缩到 [3, 5] 再命中，每轮只比较一次、区间减半；灰色格是已被排除的部分。

## 参考回答

```python
def search(nums, target):
    left, right = 0, len(nums) - 1  # 闭区间 [left, right] 是候选范围

    while left <= right:            # 区间内还有元素没检查
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            left = mid + 1          # mid 及左边全部排除
        else:
            right = mid - 1

    return -1
```

循环体内的三个分支分别对应：命中返回、目标在右半边、目标在左半边。每次比较后区间长度至少减一，`while` 最多执行 $\lfloor \log_2 n \rfloor + 1$ 轮。

提交 LeetCode 时将函数名改为 `search` 即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(\log n)$ | 每轮循环比较一次并把候选区间减半，$n$ 个元素最多 $\log_2 n$ 轮 |
| 空间 | $O(1)$ | 只用 `left`、`right`、`mid` 三个变量，迭代写法没有递归调用栈 |

## 关键知识点与面试追问

### 为什么循环条件是 `left <= right`？换成 `left < right` 会怎样？

在闭区间模板下，`left == right` 时区间 `[left, left]` 内还有一个未检查的元素。若写成 `left < right`，单元素命中和最后一轮的命中都会被漏掉，例如 `nums = [5]`、`target = 5` 会错误地返回 `-1`。两种写法没有对错之分，取决于配套的区间定义：用左闭右开区间 `[left, right)` 时循环条件才是 `left < right`，且 `right` 初始化为 `n`、收缩时写 `right = mid`。面试中选定一种模板后，三处边界必须配套，这是二分最容易出错的地方。

### 数组有重复元素时这个模板还适用吗？

能找到**某个**等于 `target` 的下标，但不保证是第一个或最后一个。找左右边界需要把命中后的行为从「返回」改为「继续收缩」：找第一个则 `right = mid - 1` 并记录答案，找最后一个对称处理。这对应 LeetCode 34，是本题最常见的追问方向。

**参考资料**：[LeetCode 704. 二分查找](https://leetcode.cn/problems/binary-search/)。
