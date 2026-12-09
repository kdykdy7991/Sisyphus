{"id":"q-interview-exam09-1","title":"如何求字符串中最长无重复字符子串的长度，并分析复杂度？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"从逐个起点枚举推到滑动窗口，手写 Python 返回最长无重复子串的长度，用 abba 说明为什么左边界不能回退。","tags":["算法","字符串","滑动窗口","Python"],"related":[],"stage":"实现机制","status":"verified","updatedAt":"2026-12-09T09:00:41.057Z","source":"《09_京东零售平台算法开发》面经，原条目 exam09-1。题设参照 LeetCode 3。","factStatus":"题设参照面经及 LeetCode 对应题目，代码为教学参考实现，已与朴素解对拍。"}
## 题目信息

原问「找出最长的无重复字符串」。按 LeetCode 3 的口径，给定字符串 `s`，返回最长无重复字符**连续子串的长度**。例如 `"pwwkew"` 的答案是 3，`"wke"` 连续，`"pwke"` 只是子序列。空串返回 0。

## 参考回答

**先用最直观的办法：从每个位置出发，往右看到不能再走。** 我用个集合记住这一路见过哪些字符。碰到重复就停，因为这两个一样的字符已经在这一段里了，继续往后加也解决不了重复。

```python
def longest_unique_brute(s):
    best = 0
    for left in range(len(s)):
        seen = set()
        for right in range(left, len(s)):
            char = s[right]
            if char in seen:
                break
            seen.add(char)
            best = max(best, right - left + 1)
    return best
```

**其实碰到重复，不用把刚才那段重新看一遍。** 拿 `"abca"` 来说，我已经知道 `"abc"` 没有重复。末尾又来了个 a，跟它冲突的只有开头那个 a。我把左边界挪到 b，`"bc"` 原样留下，接上新的 a 就得到 `"bca"`。

那怎么知道开头那个 a 在哪？用字典记住每个字符最近一次出现的位置。这个位置还在窗口里，左边界就跳到它后面；已经在窗口外，就维持原位。右边只扫一遍，平均时间是 $O(n)$。

```python
def longest_unique(s):
    last = {}
    left = best = 0
    for right, char in enumerate(s):
        left = max(left, last.get(char, -1) + 1)
        last[char] = right
        best = max(best, right - left + 1)
    return best
```

## 深入理解

### 为什么能直接跳过重复字符

这里最容易漏的是：字典记着整个字符串里见过的字符，手上的窗口早就变了。比如 `"abba"` 扫到最后一个 a 时，左边界已经跳到下标 2。旧 a 在下标 0，早就出去了。如果看到字典里有 a 就把左边界改成 1，反而会把两个 b 都带回来。

所以我只把左边界挪到刚好没有重复的位置。每次得到的都是**以当前字符结尾、尽量长**的那一段，再和之前的最大长度比一下。

![abba 的四次窗口更新，最后一次读到 a 时左边界仍停在 2](/media/longest-unique-window-trace.svg)

> **滑动窗口在 abba 上如何推进**。读到第二个 b 时，左边界从 0 跳到 2。末尾 a 的旧下标为 0，已经在窗口外；若直接令左边界等于 1，就会把重复的 b 放回窗口。
>
> 本题绘制。滑动窗口不变量与维护方式参考 [The DSA Handbook](https://dsa.handbook.academy/curriculum/pointers-window-prefix/sliding-window-variable/)。

### 复杂度与边界

哈希表操作按平均常数时间计，单趟扫描为 $O(n)$。若字符串共有 $d$ 种字符，字典额外占用 $O(d)$，最坏为 $O(n)$。固定字符集时可用等长数组记录下标。

| 输入 | 返回 | 检查点 |
| --- | --- | --- |
| `""` | 0 | 空串 |
| `"bbbbb"` | 1 | 每步都要排除上一次的 b |
| `"abba"` | 2 | 窗口外的旧记录不会拉回左边界 |
| `"abc"` | 3 | 整段都是合法窗口 |

## 可能追问

- **只用集合可以吗？** 可以。若新字符已在窗口内，就从左侧逐个删除，直到新字符可加入。每个字符最多进出各一次，总时间仍为 $O(n)$。
- **要返回子串本身呢？** 在更长时同时保存起点，循环结束后切片一次。每轮都切片会产生额外复制开销。

## 来源

- 用户提供的面经 `09_京东零售平台算法开发.md:264`，原条目 `exam09-1`。
- [LeetCode 3 · Longest Substring Without Repeating Characters](https://leetcode.com/problems/longest-substring-without-repeating-characters/)。
