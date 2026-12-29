{"id":"q-lc215-kth-largest-element-in-an-array","title":"LeetCode 215：数组中的第 K 个最大元素","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 215 数组中的第 K 个最大元素（优先级 S·中等），给出两种解法：小顶堆维护最大的 k 个，堆顶即第 k 大，时间 O(n log k)、空间 O(k)；快速选择借用快排分区，只保留含目标的一段，平均 O(n)、最坏 O(n²)，基准需随机选。含基础、边界、重复元素与负数、不改动入参、与排序对拍、快速选择六组 assert 测试，并给出两种解法的取舍对比。","tags":["手撕算法","LeetCode","LC 215","堆","快速选择"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 4 题；参考实现与测试已在本机实际运行验证。","factStatus":"LeetCode 215 原题，难度中等，题面与约束取自 LeetCode 中文站。Python 参考实现（小顶堆与快速选择两种）与六组 assert 测试已在本机多次运行通过，其中包含与排序结果的随机对拍。","updatedAt":"2026-12-29T02:47:32.000Z"}

## 题目信息

- **题目 ID**：`q-lc215-kth-largest-element-in-an-array`
- **对应原题**：LeetCode 215. 数组中的第 K 个最大元素（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/kth-largest-element-in-an-array/)｜[英文站](https://leetcode.com/problems/kth-largest-element-in-an-array/)
- **考点**：堆、快速选择
- **优先级**：S · 中等 · ★

### 题目描述

给定整数数组 `nums` 和整数 `k`，返回数组中**第 `k` 个最大元素**。

注意是「第 `k` 个最大的元素」，不是「第 `k` 个不同的元素」，重复值按各自位置计数。

- $1 \le k \le \text{nums.length} \le 10^5$
- $-10^4 \le \text{nums}[i] \le 10^4$

**LeetCode 方法名**：`findKthLargest`，传入数组和 `k`，返回第 `k` 大的值。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `nums = [3, 2, 1, 5, 6, 4]`, `k = 2` | `5` | 降序为 `6, 5, 4, 3, 2, 1`，第 2 个是 5 |
| `nums = [3, 2, 3, 1, 2, 4, 5, 5, 6]`, `k = 4` | `4` | 降序为 `6, 5, 5, 4, 3, 3, 2, 2, 1`，第 4 个是 4 |

题目要求尽量不用整体排序。

## 题目分析

### 1. 直接排序能过，但没用到 k

`sorted(nums, reverse=True)[k - 1]` 一行就出结果，时间 $O(n \log n)$。题目特意说「尽量不用整体排序」，因为它把整个数组都排好序了，而实际只需要知道最大的 `k` 个——`k` 往往远小于 `n`，多余的排序是浪费。

### 2. 核心思路：只保留最大的 k 个

换个角度：第 `k` 大就是「最大的 `k` 个数里最小的那个」。所以只要维护一个装着当前最大 `k` 个数的容器，答案就是容器里最小的那个。

容器要满足两点：

- 能快速拿到最小的那个（用来和新的数比较）；
- 能快速替换掉最小的那个（当来了更大的数）。

这正是**小顶堆**。`heapq` 默认就是小顶堆，`heap[0]` 是堆里最小的元素。

### 3. 遍历时只有三种情况

堆大小固定为 `k`，所以每个元素只有三种归宿：

| 情况 | 操作 | 原因 |
| --- | --- | --- |
| 堆还没满（`len(heap) < k`） | 直接压入 | 还没攒够 `k` 个，来什么收什么 |
| 堆满了，且 `x > heap[0]` | 弹出堆顶、压入 `x` | `x` 比堆里最小的还大，说明原来那个挤不进前 `k` |
| 堆满了，且 `x <= heap[0]` | 什么都不做 | `x` 连堆里最小的都比不过，进不了前 `k` |

关键点：**只跟堆顶比，不用跟整个堆比**。堆顶就是堆里最小的，比堆顶还小的元素必然进不了前 `k`。

![三张卡片展示小顶堆的三种情况：堆没满时读入 3 和 2 直接压入，堆为 [2, 3]；堆满后读入 5，5 比堆顶 2 大，弹出 2 压入 5，堆变为 [3, 5]；堆满后读入 1，1 比堆顶 3 小，直接跳过，堆不变](/media/q-lc215-kth-largest-element-in-an-array.svg)

图 1　遍历 `nums = [3, 2, 1, 5, 6, 4]`、`k = 2` 时堆的变化。

### 4. 为什么用小顶堆而不是大顶堆

大顶堆的堆顶是最大的，替换时要弹出最大的——但最大的那个本来就不该被淘汰，淘汰的应该是第 `k` 个。所以维护「最大 `k` 个」必须用小顶堆，这样堆顶正好是随时可以被淘汰的那个。

反过来，如果要维护「最小 `k` 个」（LeetCode 703 的数据流场景），就用大顶堆。

## 参考回答

```python
import heapq


def find_kth_largest(nums, k):
    """维护一个大小固定为 k 的小顶堆，遍历结束后堆顶就是第 k 个最大元素。"""
    heap = []
    for x in nums:
        if len(heap) < k:                 # 堆还没满，直接压入
            heapq.heappush(heap, x)
        elif x > heap[0]:                 # 堆满了，只有比堆顶大才替换堆顶
            heapq.heapreplace(heap, x)
    return heap[0]
```

`heapq.heapreplace(heap, x)` 等价于先 `heappop` 再 `heappush`，但只调整一次堆，比分开写更快。

遍历结束时堆里恰好是最大的 `k` 个数，堆顶 `heap[0]` 是其中最小的，也就是第 `k` 大。

### 另一种解法：快速选择

不建堆，借用快排的分区思路：选一个基准值 `pivot`，把数组分成「大于 `pivot`」和「不大于 `pivot`」两段，`pivot` 落定后的下标就是它在降序排列中的名次。拿这个名次和 `k` 比较，只保留含有目标的那一段继续分区，另一段直接丢弃。

```python
import random


def partition(nums, left, right):
    """降序分区：把大于基准的元素挪到左边，返回基准最终落定的下标。"""
    pivot_idx = random.randint(left, right)   # 随机选基准，避免有序数组退化成 O(n²)
    nums[pivot_idx], nums[right] = nums[right], nums[pivot_idx]
    pivot = nums[right]

    store = left                             # store 左边全大于 pivot
    for i in range(left, right):
        if nums[i] > pivot:
            nums[store], nums[i] = nums[i], nums[store]
            store += 1

    nums[store], nums[right] = nums[right], nums[store]
    return store


def quickselect(nums, k):
    """快速选择：平均 O(n)，最坏 O(n²)。会原地打乱 nums。"""
    target = k - 1                           # 降序排列下，第 k 大的下标
    left, right = 0, len(nums) - 1

    while left < right:
        p = partition(nums, left, right)
        if p == target:
            break
        elif p < target:
            left = p + 1                     # 基准偏前，目标在右半边
        else:
            right = p - 1                    # 基准偏后，目标在左半边

    return nums[target]
```

分区的写法是 Lomuto 风格：先把随机选中的基准换到区间末尾，再用一个指针 `store` 记录「下一个该放大于基准的元素的位置」，扫一遍把大于基准的元素依次换到左边，最后把基准换回 `store`。分区结束后 `store` 左边全大于基准、右边全不大于基准，所以 `store` 就是基准的名次下标。

外层用 `while` 而不是递归，每次只收缩一侧区间——另一半直接丢弃，不再进入下一轮。这样既省掉递归栈，也不会像快排那样两边都要处理。

三个容易写错的地方：

- **基准必须随机选**。固定选末尾元素时，已排序的数组会让每次分区只缩掉一个元素，退化成 $O(n^2)$。随机基准让最坏情况概率极低。
- **区间收缩方向别反**。`p < target` 说明基准名次靠前，目标在右半边，要 `left = p + 1`；反了会死循环。
- **基准自己已经落定**，`p == target` 时直接结束，不需要再分区。

`quickselect` 会原地打乱传入的数组，需要保留原数组时先传副本。

## 测试代码

测试覆盖基础、边界、重复元素与负数、不改动入参、与排序对拍、快速选择六种场景。以下代码可以直接追加到上述实现后面运行；只用标准库 `assert`。

```python
import random


def test_basic():
    """基础：题目给的两个示例。"""
    assert find_kth_largest([3, 2, 1, 5, 6, 4], 2) == 5
    assert find_kth_largest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4) == 4

    print("基础测试通过")


def test_boundary():
    """边界：k=1 是最大值，k=n 是最小值，单元素数组。"""
    nums = [3, 2, 1, 5, 6, 4]

    assert find_kth_largest(nums, 1) == 6
    assert find_kth_largest(nums, len(nums)) == 1
    assert find_kth_largest([7], 1) == 7

    print("边界测试通过")


def test_duplicates_and_negatives():
    """重复元素与负数：第 k 大按位置算，不去重。"""
    assert find_kth_largest([2, 2, 2, 2], 3) == 2          # 全相同
    assert find_kth_largest([1, 3, 3, 3], 2) == 3          # 第 2 大仍是 3
    assert find_kth_largest([-1, -3, -2], 2) == -2         # 全负数

    print("重复元素与负数测试通过")


def test_input_not_modified():
    """不改动入参数组。"""
    nums = [3, 2, 1, 5, 6, 4]
    find_kth_largest(nums, 2)

    assert nums == [3, 2, 1, 5, 6, 4]

    print("不改动入参测试通过")


def test_against_sort():
    """与排序对拍：随机数组上与降序排序的结果逐个比对。"""
    random.seed(0)

    for _ in range(200):
        n = random.randint(1, 30)
        nums = [random.randint(-20, 20) for _ in range(n)]
        k = random.randint(1, n)

        expected = sorted(nums, reverse=True)[k - 1]
        assert find_kth_largest(nums, k) == expected

    print("与排序对拍测试通过")


def test_quickselect():
    """快速选择：同样与排序对拍，并覆盖有序数组与全相同数组。"""
    assert quickselect([3, 2, 1, 5, 6, 4], 2) == 5
    assert quickselect([3, 2, 3, 1, 2, 4, 5, 5, 6], 4) == 4
    assert quickselect([7], 1) == 7

    # 有序数组：随机基准下不会退化
    assert quickselect(list(range(1, 101)), 1) == 100
    assert quickselect(list(range(1, 101)), 100) == 1
    assert quickselect(list(range(1, 101)), 50) == 51

    # 全相同：任意 k 都是同一个值
    assert quickselect([5] * 20, 7) == 5

    random.seed(0)

    for _ in range(200):
        n = random.randint(1, 30)
        nums = [random.randint(-20, 20) for _ in range(n)]
        k = random.randint(1, n)

        expected = sorted(nums, reverse=True)[k - 1]
        assert quickselect(nums[:], k) == expected      # 会打乱数组，所以传副本

    print("快速选择测试通过")


if __name__ == "__main__":
    test_basic()
    test_boundary()
    test_duplicates_and_negatives()
    test_input_not_modified()
    test_against_sort()
    test_quickselect()
```

预期输出：

```
基础测试通过
边界测试通过
重复元素与负数测试通过
不改动入参测试通过
与排序对拍测试通过
快速选择测试通过
```

上述代码已在本机运行验证通过。

## 复杂度分析

| 解法 | 时间 | 空间 | 依据 |
| --- | --- | --- | --- |
| 小顶堆 | $O(n \log k)$ | $O(k)$ | 每个元素最多入堆一次（`heappush` 或 `heapreplace`，都是 $O(\log k)$），堆大小始终不超过 `k` |
| 快速选择 | 平均 $O(n)$，最坏 $O(n^2)$ | $O(1)$ | 每次分区只保留一段，期望区间长度是 $n + n/2 + n/4 + \dots \approx 2n$；全程原地交换，不用额外空间 |

和整体排序的 $O(n \log n)$ 相比，堆解法的 $\log k$ 通常远小于 $\log n$，`k` 越小优势越明显；极端情况 `k = n` 时退化成 $O(n \log n)$。

快速选择平均更快，但它的时间复杂度是期望值——基准选得差就会退化，所以工程里更常用堆，除非数据量极大且能接受最坏情况。

## 关键知识点与面试追问

### 1. 面试时该写堆还是快速选择？

| | 小顶堆 | 快速选择 |
| --- | --- | --- |
| 时间 | 稳定 $O(n \log k)$ | 平均 $O(n)$，最坏 $O(n^2)$ |
| 空间 | $O(k)$ | $O(1)$ |
| 代码量 | 短，10 行内 | 长一些，要写分区 |
| 改动入参 | 不改 | 原地打乱 |
| 支持流式 | 支持 | 不支持 |

默认写堆：稳定、代码短、不改入参。只有面试官明确要求 $O(n)$，或强调「数据量很大、内存放不下 `k` 个元素」时，才写快速选择。

写快速选择时记得主动说「基准要随机选，否则有序数组会退化」——这是面试官最想听到的一句。

### 2. 如果数据是流式的，无法一次拿到全部元素？

堆解法天然支持：`heap` 一直保持着已见元素中最大的 `k` 个，新来一个数就按上面的三种情况处理，堆顶随时是当前的第 `k` 大。这就是 LeetCode 703「数据流中的第 K 大元素」的解法。

快速选择做不到这点——它要求整个数组都在内存里。

### 3. 为什么 `heapq.heapreplace` 比先 `heappop` 再 `heappush` 好？

两者结果一样，但 `heapreplace` 只做一次堆调整（弹出和压入合并成一次下沉），常数更小。`heapq` 文档明确推荐「替换堆顶」的场景用 `heapreplace`。

### 4. 能不能用 `heapq.nlargest` 一行解决？

可以：`heapq.nlargest(k, nums)[-1]`，内部就是维护大小 `k` 的小顶堆。但面试时最好手写核心逻辑，`nlargest` 适合在工程代码里用。

**参考资料**：[Python `heapq` 官方文档](https://docs.python.org/zh-cn/3/library/heapq.html)、[LeetCode 215 题解区](https://leetcode.cn/problems/kth-largest-element-in-an-array/solution/)。
