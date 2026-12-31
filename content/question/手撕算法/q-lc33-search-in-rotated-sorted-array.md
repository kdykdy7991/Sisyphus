{"id":"q-lc33-search-in-rotated-sorted-array","title":"LeetCode 33：搜索旋转排序数组","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 33 搜索旋转排序数组（优先级 A·中等）：旋转后数组不再整体有序，但任意取中点，左右两半至少有一半仍有序。用闭区间二分，每轮先由 nums[left] <= nums[mid] 判断哪半有序，再看 target 是否落在该半的取值范围内以决定收缩方向。时间 O(log n)、空间 O(1)。","tags":["手撕算法","LeetCode","LC 33","二分查找"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 13 题","factStatus":"LeetCode 33 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在示例与多组旋转数组上临时对拍验证（未落盘）。","updatedAt":"2026-12-31T08:05:25.000Z"}

## 题目信息

- **题目 ID**：`q-lc33-search-in-rotated-sorted-array`
- **对应原题**：LeetCode 33. 搜索旋转排序数组（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/search-in-rotated-sorted-array/)｜[英文站](https://leetcode.com/problems/search-in-rotated-sorted-array/)
- **考点**：二分查找、旋转数组
- **优先级**：A · 中等

### 题目描述

整数数组 `nums` 按升序排列，数组中的值**互不相同**。在传递给函数之前，`nums` 在预先未知的某个下标 `k`（$0 \le k < n$）上进行了旋转，使数组变为 `[nums[k], nums[k+1], ..., nums[n-1], nums[0], ..., nums[k-1]]`。例如 `[0,1,2,4,5,6,7]` 在下标 3 处旋转后变为 `[4,5,6,7,0,1,2]`。

给你旋转后的数组 `nums` 和一个整数 `target`，如果 `nums` 中存在 `target`，返回它的下标，否则返回 `-1`。必须设计时间复杂度为 $O(\log n)$ 的算法。

约束：$1 \le n \le 5000$，$-10^4 \le \text{nums}[i] \le 10^4$，`nums` 中每个值互不相同。

**LeetCode 方法名**：`search`，传入数组 `nums` 和整数 `target`，返回下标。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `nums = [4,5,6,7,0,1,2]`, `target = 0` | `4` | `0` 在下标 4 |
| `nums = [4,5,6,7,0,1,2]`, `target = 3` | `-1` | `3` 不在数组中 |
| `nums = [1]`, `target = 0` | `-1` | 单元素，未命中 |

## 题目分析

数组被旋转过，不再整体有序：仅比较 `nums[mid]` 和 `target` 的大小，无法像 [LeetCode 704](#/doc/q-lc704-binary-search) 那样直接决定往哪边走。但二分依然可用，关键观察是：

**任取中点 `mid`，左半 `[left, mid]` 和右半 `[mid, right]` 中至少有一半是有序的。**

原因很简单：原本的有序数组只在旋转点处「断」了一次，这个断点只可能落在其中一半，另一半不含断点，必然保持升序。比如 `[4,5,6,7,0,1,2]` 取 `mid = 3`（值 `7`），断点在 `7 → 0` 之间，于是左半 `[4,5,6,7]` 有序，右半 `[7,0,1,2]` 无序。

于是每轮分两步：

1. **找出有序的那一半**：比较 `nums[left]` 与 `nums[mid]`。若 `nums[left] <= nums[mid]`，说明左半 `[left, mid]` 有序；否则断点在左半，右半 `[mid, right]` 有序。这里用 `<=` 是为了覆盖 `left == mid`（区间只剩一个元素）的情况。
2. **判断 `target` 是否落在有序的这一半内**：
   - 左半有序时，若 `nums[left] <= target < nums[mid]`，目标必在左半，令 `right = mid - 1`；否则在右半，令 `left = mid + 1`。
   - 右半有序时，若 `nums[mid] < target <= nums[right]`，目标必在右半，令 `left = mid + 1`；否则在左半，令 `right = mid - 1`。

每一步都把候选区间切成一半，因此仍是 $O(\log n)$。「元素互不相同」这个约束保证了有序半边内不会出现相等值，范围判断可以放心用严格不等号。

以 `nums = [4,5,6,7,0,1,2]`、`target = 0` 为例：

| 轮次 | `[left, right]` | `mid` / `nums[mid]` | 有序半边 | `target` 的落点 | 收缩后 |
| --- | --- | --- | --- | --- | --- |
| 1 | `[0,6]` | `3` / `7` | 左半 `[4,5,6,7]` | `0` 不在 `[4,7)`，去右半 | `[4,6]` |
| 2 | `[4,6]` | `5` / `1` | 左半 `[0,1]`（`nums[4]=0 <= nums[5]=1`） | `0` 在 `[0,1)`，去左半 | `[4,4]` |
| 3 | `[4,4]` | `4` / `0` | 命中 | — | 返回 `4` |

如果数组实际上没被旋转（整体有序），左半始终有序，退化成普通二分，不需要额外特判。

![三轮数组快照：nums 为 4、5、6、7、0、1、2，target = 0；第 1 轮区间 0 到 6，mid=3 值 7，左半 4、5、6、7 有序（绿色），0 不在左半取值范围，去右半得 4 到 6；第 2 轮 mid=5 值 1，左半 0、1 有序，0 落在左半，去左半得 4 到 4；第 3 轮 mid=4 值 0 命中，返回下标 4](/media/q-lc33-search-in-rotated-sorted-array.svg)

图 1　绿色为每轮判定的有序半边，橙色为 `mid`；先找有序半边，再看 `target` 是否落在其中。

## 参考回答

```python
def search(nums, target):
    left, right = 0, len(nums) - 1  # 闭区间 [left, right]

    while left <= right:
        mid = (left + right) // 2
        if nums[mid] == target:
            return mid

        if nums[left] <= nums[mid]:
            # 左半 [left, mid] 有序
            if nums[left] <= target < nums[mid]:
                right = mid - 1
            else:
                left = mid + 1
        else:
            # 右半 [mid, right] 有序
            if nums[mid] < target <= nums[right]:
                left = mid + 1
            else:
                right = mid - 1

    return -1
```

提交 LeetCode 时把函数名改成 `search` 即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(\log n)$ | 每轮比较后候选区间至少减半，最多 $\lfloor \log_2 n \rfloor + 1$ 轮 |
| 空间 | $O(1)$ | 只用 `left`、`right`、`mid` 三个变量，迭代实现 |

## 关键知识点与面试追问

### 1. 如果允许重复元素，这个写法哪里会失效？

对应 LeetCode 81（搜索旋转排序数组 II）。当 `nums[left] == nums[mid]` 时，无法判断哪半有序：例如 `[1,3,1,1,1]` 左半有序，而 `[1,1,1,3,1]` 右半有序，两者在 `left`、`mid` 处的取值却相同。修补办法是相等时 `left += 1` 去掉一个无法判定的端点再继续；最坏情况下（大量重复）会退化到 $O(n)$，这也是为什么本题要强调「互不相同」。

### 2. 找旋转排序数组的最小值怎么做？

对应 LeetCode 153（寻找旋转排序数组中的最小值）。同样利用「两半必有一半有序」，但比较对象换成 `nums[mid]` 与 `nums[right]`：若 `nums[mid] > nums[right]`，说明 `mid` 在左半的有序段里，最小值必在 `mid + 1` 之后，令 `left = mid + 1`；否则最小值在 `[left, mid]` 内，令 `right = mid`。与本题思路同源，都靠判断有序半边来收缩区间。

**参考资料**：[LeetCode 33 题解区](https://leetcode.cn/problems/search-in-rotated-sorted-array/solution/)。
