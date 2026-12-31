{"id":"q-lc347-top-k-frequent-elements","title":"LeetCode 347：前 K 个高频元素","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 347 前 K 个高频元素（优先级 S·中等）：先用哈希表统计频次，再用大小为 k 的小顶堆保留频次最高的 k 个，时间 O(n log k)；另给桶排序解法，用频次作下标从高到低收集，时间 O(n)。","tags":["手撕算法","LeetCode","LC 347","哈希表","堆","桶排序"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 46 题","factStatus":"LeetCode 347 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在示例上临时运行验证（未落盘）。","updatedAt":"2026-12-31T08:36:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc347-top-k-frequent-elements`
- **对应原题**：LeetCode 347. 前 K 个高频元素（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/top-k-frequent-elements/)｜[英文站](https://leetcode.com/problems/top-k-frequent-elements/)
- **考点**：哈希表、堆、桶排序
- **优先级**：S · 中等

### 题目描述

给你一个整数数组 `nums` 和一个整数 `k`，请你返回其中出现频率前 `k` 高的元素。你可以按**任意顺序**返回答案。

- 数据范围：$1 \le \text{nums.length} \le 10^5$，`k` 的取值范围是 $[1, \text{不同元素的个数}]$，题目数据保证答案唯一。
- 进阶：你所设计算法的时间复杂度必须优于 $O(n \log n)$，其中 $n$ 是数组大小。

**LeetCode 方法名**：`topKFrequent`，传入整数数组 `nums` 与整数 `k`，返回长度为 `k` 的数组。

| 输入 | 输出 | 原因 |
| --- | --- | --- |
| `nums = [1,1,1,2,2,3]`, `k = 2` | `[1,2]`（顺序不限） | 1 出现 3 次、2 出现 2 次、3 出现 1 次，取频次最高的两个 |
| `nums = [1]`, `k = 1` | `[1]` | 只有一个元素 |
| `nums = [1,2]`, `k = 2` | `[1,2]`（顺序不限） | 两个元素频次相同，都要返回 |

## 题目分析

题目分两步：先数出每个数字出现几次，再按频次选出前 `k` 高的。计数用哈希表一次遍历 $O(n)$ 就能完成；有区分度的是第二步。

### 1. 小顶堆维护「当前的前 k 名」

用**小顶堆**保存当前频次最高的 `k` 个元素，堆顶是堆内频次最小的那个。遍历每个不同数字：
- 堆还没满 `k` 个，直接压入；
- 堆已满，压入新元素后若大小变成 `k + 1`，就弹出堆顶（堆内频次最小的），大小回到 `k`。

这样堆始终是「目前为止频次最高的 `k` 个」：新元素只有比当前第 `k` 名更强才会留下，否则刚压入就被弹出。遍历结束后堆里就是答案。

![小顶堆过程：nums = [1,1,1,2,2,3]、k = 2 时，哈希表统计出 1 出现 3 次、2 出现 2 次、3 出现 1 次；依次压入 (3,1)、(2,2)、(1,3)，压入第三个节点后堆大小变为 3 超过 k，弹出堆顶 (1,3)，最终堆中剩下 (2,2) 和 (3,1)，返回 [2, 3]](/media/q-lc347-top-k-frequent-elements.svg)

图 1　以 `nums = [1,1,1,2,2,3]`、`k = 2` 为例的堆过程。堆节点写成 `(频次, 数字)`，红色是即将被弹出的堆顶。

## 参考回答

```python
import heapq


def top_k_frequent(nums, k):
    count = {}
    for num in nums:
        count[num] = count.get(num, 0) + 1

    heap = []  # 小顶堆，元素为 (频次, 数字)
    for num, freq in count.items():
        heapq.heappush(heap, (freq, num))
        if len(heap) > k:
            heapq.heappop(heap)

    return [num for _, num in heap]
```

提交 LeetCode 时把函数改为类中的 `topKFrequent(self, nums, k)` 即可。

### 另一种解法：桶排序

频次一定是 $1$ 到 $n$ 之间的整数，可以直接拿频次当数组下标：建 `n + 1` 个桶，`buckets[f]` 存放所有出现 `f` 次的数字。统计完频次后从 `n` 往 `1` 倒序扫桶，先扫到的高频桶里的数字依次收集，攒够 `k` 个就返回，不需要排序，时间 $O(n)$。

![桶排序过程：7 个桶下标 0 到 6，buckets[3] 放数字 1，buckets[2] 放数字 2，buckets[1] 放数字 3，其余为空；从 freq = 6 往 0 扫，freq=3 取 1，freq=2 取 2 凑满 k=2，返回 [1, 2]](/media/q-lc347-bucket-sort.svg)

图 2　同一组数据用桶排序：绿色是收集到的桶，`buckets[1]` 还没扫到 `k` 个就已经凑满。

```python
def top_k_frequent(nums, k):
    count = {}
    for num in nums:
        count[num] = count.get(num, 0) + 1

    buckets = [[] for _ in range(len(nums) + 1)]
    for num, freq in count.items():
        buckets[freq].append(num)

    result = []
    for freq in range(len(nums), 0, -1):
        for num in buckets[freq]:
            result.append(num)
            if len(result) == k:
                return result
    return result
```

## 复杂度分析

| 解法 | 时间 | 空间 | 依据 |
| --- | --- | --- | --- |
| 小顶堆 | $O(n \log k)$ | $O(n)$ | 统计频次 $O(n)$；设不同元素有 $m$ 个，每个入堆一次、至多弹堆一次，堆大小不超过 $k$，每次 $O(\log k)$，共 $O(m \log k) \le O(n \log k)$；哈希表与堆合计 $O(m + k) \le O(n)$ |
| 桶排序 | $O(n)$ | $O(n)$ | 统计 $O(n)$，填桶 $O(m)$，倒序扫桶最多扫 $n$ 个桶加 $m$ 个元素；桶数组共 $n + 1$ 个列表，空间 $O(n)$ |

$n$ 为数组长度，$m$ 为不同元素个数（$m \le n$）。两种解法的空间都是 $O(n)$，但桶排序严格线性，堆解法在 $k$ 很小时更省堆操作且不依赖频次范围。

## 关键知识点与面试追问

### 堆里为什么要存 `(频次, 数字)` 而不是只存频次？

最终要返回的是数字本身。而且两个不同数字的频次可能相同，Python 元组会继续比较第二个元素 `num`，整数之间可比较，不会因为元素无法比较而报错。

### `collections.Counter` 的 `most_common(k)` 是怎么实现的？

`Counter` 本质是哈希表计数；当 `k` 小于不同元素个数时，`most_common(k)` 内部调用 `heapq.nlargest(k, ...)`，维护大小为 `k` 的小顶堆，与上面手写的思路一致；不传 `k` 时则对全部计数排序。面试时可以用 `Counter` 简化计数，但核心的「小顶堆保留 k 个」最好自己写出来。

### 桶排序为什么是 O(n)，什么情况下不适用？

因为它不做比较排序，只按「频次是 1 到 n 的整数」做下标映射，扫描桶即可。如果权重不是小整数（比如任意大的权重、浮点权重）或 `n` 极大而内存不能承担 `n + 1` 个桶，桶排序就不合适，此时堆解法更通用。
