{"id":"q-interview-365","title":"如何实现最长回文子串算法，并分析时间和空间复杂度及边界情况？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从枚举区间推到奇偶中心扩展，手写 Python 返回最长回文子串，讲清失败指针和半开切片。","tags":["算法","字符串","双指针","Python"],"related":[],"stage":"实现机制","status":"verified","followups":["q-interview-365-3","q-interview-365-5"],"updatedAt":"2026-12-09T08:42:58.277Z","source":"《25_字节跳动火山引擎》面经，原条目 365 及其追问。题设参照 LeetCode 5。","factStatus":"题设参照面经及 LeetCode 对应题目，代码为教学参考实现，已与朴素解对拍。"}
## 题目信息

原问「实现最长回文子串」。给定字符串 `s`，返回最长的连续回文子串。多个答案同长时，按 LeetCode 5 口径返回任意一个。本实现保留最先找到的最长结果，空串返回 `""`。

## 参考回答

朴素法枚举每个区间，再比较两端向内是否都相等。区间有 $O(n^2)$ 个，每次最多比较 $O(n)$ 个字符，最坏时间为 $O(n^3)$。这题可以倒过来：回文一定有中心，以中心向外扩展时，已经确认相等的内部不用再检查。

我会枚举每个字符作为奇数长度中心，也枚举相邻字符之间的偶数长度中心。每个中心向两边走，直到越界或两边的字符不同。记下最长的有效区间，最后切片返回。

```python
def longest_palindrome(s):
    n = len(s)
    best_start = best_end = 0

    for i in range(n):
        for left, right in ((i, i), (i, i + 1)):
            while left >= 0 and right < n and s[left] == s[right]:
                left -= 1
                right += 1

            start, end = left + 1, right
            if end - start > best_end - best_start:
                best_start, best_end = start, end

    return s[best_start:best_end]
```

## 深入理解

### 奇数中心和偶数中心为什么都要枚举

奇数回文的中点落在字符上。比如 `"aba"` 先检查中心的 b，再比两侧的 a。偶数回文的中点落在两个字符之间。比如 `"abba"` 从中间两个 b 开始，再比两侧的 a。每段回文都有且仅有一个这样的中心，试齐两类中心才能覆盖所有解。

![xabay 的奇数中心和 xabbay 的偶数中心分别扩展至 aba 与 abba，随后在 x 与 y 处停止](/media/longest-palindrome-center-trace.svg)

> **奇偶中心与停止位置**。从紫色的中心字符或中心间隙起步，蓝色标出确认的回文。外侧 x 与 y 第一次不相等，退出时用 `s[left + 1:right]` 取回已经确认的区间。
>
> 本题绘制。中心枚举与返回区间参考 [The DSA Handbook 的 LeetCode 5 题解](https://dsa.handbook.academy/editorials/lc-005-longest-palindromic-substring/)。

### 退出后为什么是左端加一、右端不变

每轮比较成功后，左右指针才向外移动。循环结束时两者指向**下一对未通过的边界**，可能越界，也可能因值不同而停下。

用 `s = "xabbay"` 的偶数中心走一遍：

| 检查下标 | 两边字符 | 下一步 |
| --- | --- | --- |
| `(2, 3)` | b、b | 向外到 `(1, 4)` |
| `(1, 4)` | a、a | 向外到 `(0, 5)` |
| `(0, 5)` | x、y | 停止，合法范围为 `[1, 5)` |

Python 的切片不含右端，因此 `s[1:5]` 正好得到 `"abba"`。若调试时打印了非回文，先分清打印的是 **while 判断前的候选**、**更新指针后的下一对**，还是**最终有效切片**。例如 b、a 的比较确实可能发生，但这对字符没有通过条件。

### 复杂度与边界

有 $O(n)$ 个中心，每个最多向外走 $O(n)$ 步。全是同一字符时会达到 $O(n^2)$ 时间。扫描只保存常数个下标，辅助空间为 $O(1)$。最终切片还会分配结果字符串。`"ab"` 返回 `"a"`，`"cbbd"` 返回 `"bb"`，`"babad"` 返回 `"bab"`，而 `"aba"` 也是该题允许的同长答案。

## 可能追问

- **如何现场解释思路和写法？** 先画一个奇数中心和一个偶数中心，写好越界与相等判断，再说明为什么退出后的切片是 `s[left + 1:right]`。
- [为什么打印出非回文 BA？](#/doc/q-interview-365-3) 先核对打印的位置和使用的是哪一轮的指针。
- [Python 切片包含右端吗？](#/doc/q-interview-365-5) 使用半开区间 `[start, end)`。
- **还可以更快吗？** Manacher 算法复用已知回文范围内的镜像半径，将时间降到 $O(n)$，需要额外记录半径。手写时先把中心扩展的边界说明白。

## 来源

- 用户提供的面经 `25_字节跳动火山引擎.md:182–192`，原条目 `365` 至 `365-5`。
- [LeetCode 5 · Longest Palindromic Substring](https://leetcode.com/problems/longest-palindromic-substring/)。
