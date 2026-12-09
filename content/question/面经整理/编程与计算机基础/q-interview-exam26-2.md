{"id":"q-interview-exam26-2","title":"如何使用单调栈寻找数组中每个元素右侧第一个严格更大的元素？处理重复值和不存在答案的情况。","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从逐个向右找推到下标单调栈，讲清连续弹栈、严格大于和 -1 的返回歧义。","tags":["算法","数组","单调栈","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:04:19.484Z","source":"《26_英伟达Agent测试开发》笔试回忆版，原条目 exam26-2。","factStatus":"题设来自有 AI 辅助还原的笔试回忆。Python 实现使用穷举对拍。"}

## 题目信息

找每个位置右边**第一个严格比它大的数**。例如 `[2, 2, 1, 3, 2]` 的前两个 2 都要等到 3，彼此不能给出答案。为了区分「没找到」和「找到的值恰好是 -1」，下面先返回下标，没找到记 `-1`。要返回值时，根据下标取值，缺失用 `None`。

## 参考回答

**最直接的办法是一个一个往右找。** 我站在下标 `i` 上，从 `i + 1` 开始看。碰到第一个比我大的就停，右边找遍了都没有就留 `-1`。

```python
def next_greater_brute(nums):
    answer = [-1] * len(nums)
    for i, value in enumerate(nums):
        for j in range(i + 1, len(nums)):
            if nums[j] > value:
                answer[i] = j
                break
    return answer
```

**仔细看，右边同一个数可能一次帮好几个位置找到答案。** 比如 `[2, 2, 1, 3]`，3 一出现，前面的 1 和两个 2 就都可以交卷了。那我就反过来扫。还没找到答案的下标先压进栈，新数来了就和栈顶比。比栈顶大，就弹出那个下标，把当前下标填到它的答案里。弹完继续比，等到栈空了，或者当前数不够大，再把当前下标压进去。

```python
def next_greater_indices(nums):
    answer = [-1] * len(nums)
    pending = []
    for i, value in enumerate(nums):
        while pending and value > nums[pending[-1]]:
            answer[pending.pop()] = i
        pending.append(i)
    return answer


def next_greater_values(nums):
    return [nums[j] if j != -1 else None
            for j in next_greater_indices(nums)]
```

## 深入理解

### 为什么只看栈顶就够了

栈底到栈顶对应的值从大到小，允许相等。来了一个新数，如果它连栈顶都压不过，就更压不过下面那些更大的数，可以放心停。如果它能弹掉栈顶，被弹掉的位置之前一直留在栈里，说明更早扫过的数都没能给它答案，因此眼前这个就是右边**第一个**更大的。

![扫描 2、2、1、3、2 时，3 连续弹出下标 2、1、0 的单调栈走查](/media/next-greater-stack-trace.svg)

> **一个 3 给三个位置填答案**。栈里存的是下标。第二个 2 入栈时两个 2 一起等，直到下标 3 的值 3 到来。扫描结束后，仍在栈里的位置保留 `-1`。
>
> 本题绘制。单调栈的待解下标与弹栈规则参考 [The DSA Handbook](https://dsa.handbook.academy/curriculum/stack-queue-patterns/monotonic-stack/)。

### 为什么用 while，以及严格大于怎么写

只用 `if` 的话，3 来的时候只会弹掉 1，两个 2 还在等。条件写成 `>=` 则会让第二个 2 错误地给第一个 2 填答案。遇到 `[2, 2, 3]`，应该先把两个 2 都留在栈里，等 3 来了一起处理。

直接向右找在递减数组里会反复看到末尾，最坏 $O(n^2)$ 时间。单调栈里每个下标最多进栈一次、出栈一次，即使某一步弹了好几个，整趟仍是 $O(n)$。栈最坏存下 $n$ 个下标，额外空间为 $O(n)$，不计输出。

## 可能追问

- **为什么栈里放下标？** 两个相等的值可能在不同位置，答案要写回各自的位置。
- **要返回距离怎么办？** 找到答案时写 `i - old_index`。找不到仍按题目约定返回哨兵值。
- **右边最小的更大值呢？** 那样要比较的是值的大小。比如 `[1, 5, 3]`，本题给 1 的答案是 5，按值找则是 3，需要重新考虑算法。

## 来源

- 用户提供的 `26_英伟达Agent测试开发.md:15–19`，原条目 `exam26-2`。笔试回忆版，原资料注明有 AI 辅助还原。
