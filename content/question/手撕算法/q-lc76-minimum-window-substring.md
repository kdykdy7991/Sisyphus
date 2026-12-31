{"id":"q-lc76-minimum-window-substring","title":"LeetCode 76：最小覆盖子串","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 76 最小覆盖子串（A·困难）：滑动窗口配合 Counter 与 valid 计数，right 扩到覆盖 t 后收缩 left，只在字符计数达到 need 时增减 valid，避免每轮比较哈希表；时间 O(m+n)，空间 O(|Σ|)。","tags":["手撕算法","LeetCode","LC 76","滑动窗口"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 44 题","factStatus":"LeetCode 76 原题，难度困难，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在题目示例与 500 组随机字符串上与暴力枚举对拍验证（未落盘）。","updatedAt":"2026-12-31T09:15:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc76-minimum-window-substring`
- **对应原题**：LeetCode 76. 最小覆盖子串（困难）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/minimum-window-substring/)｜[英文站](https://leetcode.com/problems/minimum-window-substring/)
- **考点**：滑动窗口、哈希计数
- **优先级**：A · 困难

### 题目描述

给你一个字符串 `s` 和一个字符串 `t`，返回 `s` 中涵盖 `t` 所有字符的最小子串。如果 `s` 中不存在涵盖 `t` 所有字符的子串，则返回空字符串 `""`。

- 对于 `t` 中重复出现的字符，子串中该字符的数量必须**不少于** `t` 中的数量；
- 如果 `s` 中存在这样的子串，题目保证它是唯一的答案。

约束：$1 \le m, n \le 10^5$，其中 $m$ 为 `s` 的长度，$n$ 为 `t` 的长度；`s` 和 `t` 均由英文字母组成。

**LeetCode 方法名**：`minWindow`，传入字符串 `s` 和 `t`，返回最小覆盖子串（字符串）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `s = "ADOBECODEBANC"`, `t = "ABC"` | `"BANC"` | `"ABC"` 不连续出现，`"BANC"` 是最短的包含 A、B、C 各一次的连续子串 |
| `s = "a"`, `t = "a"` | `"a"` | 整个字符串就是答案 |
| `s = "a"`, `t = "aa"` | `""` | `s` 中只有一个 `a`，不满足 `t` 对 `a` 的数量要求 |

## 题目分析

先明确判定条件：一个窗口合法，当且仅当窗口内每个字符的出现次数都不少于 `t` 中该字符的出现次数。这个条件对左端点有**单调性**：窗口已经覆盖 `t` 时，右端点继续右移只会让计数更多，窗口仍然合法；只有不断右移左端点才可能丢掉必需字符、让窗口失效。因此可以用两个指针 `left`、`right` 维护一个可变长度的窗口，两端都只向右移动。

整体流程：

1. 右移 `right` 把字符加入窗口计数，直到窗口覆盖 `t`；
2. 只要窗口仍然覆盖 `t`，就用当前窗口长度尝试刷新答案，然后右移 `left` 移除左侧字符，继续看能不能更短；
3. 一旦窗口不再覆盖 `t`，停止收缩，回到第 1 步继续右扩。右指针走到尽头后，记录的最短合法窗口就是答案。

难点不在指针移动，而在**如何高效、正确地维护"窗口是否覆盖 `t`"**：

- **用 `valid` 记录已满足要求的字符种类数**。预处理 `need = Counter(t)`，再用 `window` 记录窗口内的字符计数。只有当某个字符在窗口内的计数刚好达到 `need[ch]` 时，`valid` 才加 1；`valid == len(need)` 表示所有需要覆盖的字符种类都达标了，即窗口覆盖 `t`。这样判断覆盖是 $O(1)$，不必每轮比较两个哈希表（那是 $O(|t|)$，总复杂度会退化）。
- **重复字符与计数边界**。加入字符时只判断 `window[ch] == need[ch]` 才让 `valid` 增加，超过需求的部分不算；移除字符时只判断 `window[ch] == need[ch]` 才让 `valid` 减少，再减计数。也就是说：超出需求数量的冗余字符移走不会破坏覆盖，只有把计数从"刚好够"降到"不够"时窗口才失效。
- **更新答案的时机**。`while valid == len(need)` 的循环体里，当前窗口一定合法，先比较并记录长度，再移除 `s[left]`、让 `left` 加 1。这样每个合法窗口都会被考察到，而且不会把已经失效的窗口算进答案。

以 `s = "ADOBECODEBANC"`、`t = "ABC"` 为例，三次关键窗口状态如下：

![LC 76 最小覆盖子串滑动窗口三次关键状态：ADOBEC 长度 6 被左端 A 破坏，CODEBA 长度 6 未刷新，BANC 长度 4 成为最优](/media/q-lc76-minimum-window-substring.svg)

图 1　`right` 扩张到 5 时 `ADOBEC` 首次覆盖 `t`，移出左端必需的 A 后失效；`right` 到 10 时收缩得到 `CODEBA`（长度 6，未更优）；`right` 到 12 时收缩到 `BANC`（长度 4），刷新最优答案。

验证两次"看起来不短"的窗口没有遗漏更优解：第 1 轮窗口 `[0,5]` 合法，但左端 A 是必需字符，移走后立刻失效，说明以 `right = 5` 结尾的最短合法窗口就是长度 6；第 2 轮 `right = 10` 时，从 `left = 1` 的 `DOBECODEBA` 开始收缩，D、E 和多余的 B 都不影响覆盖，一直收缩到 `left = 5` 的 `CODEBA` 仍合法，再移走 C 就失效，所以以 `right = 10` 结尾的最短合法窗口长度是 6，没有更优；第 3 轮走到末尾的 C 后收缩到 `left = 9` 得到 `BANC`，长度 4，成为全局最优。

## 参考回答

```python
from collections import Counter, defaultdict


def minWindow(s, t):
    need = Counter(t)             # t 中每个字符需要的数量
    window = defaultdict(int)     # 当前窗口内每个字符的数量
    left = 0
    valid = 0                     # 已满足 need 数量要求的字符种类数
    best_len = float("inf")
    best_start = 0

    for right, ch in enumerate(s):
        # 右扩：只在字符计数刚好达到 need 时增加 valid
        if ch in need:
            window[ch] += 1
            if window[ch] == need[ch]:
                valid += 1

        # 覆盖 t 时收缩左边界，尝试更短窗口
        while valid == len(need):
            length = right - left + 1
            if length < best_len:
                best_len = length
                best_start = left

            left_ch = s[left]
            if left_ch in need:
                # 先把"刚好够"的记录扣掉，再减少计数
                if window[left_ch] == need[left_ch]:
                    valid -= 1
                window[left_ch] -= 1
            left += 1

    if best_len == float("inf"):
        return ""
    return s[best_start:best_start + best_len]
```

`valid` 只在"计数从 `need[ch] - 1` 变到 `need[ch]`"和"计数从 `need[ch]` 降到 `need[ch] - 1`"这两个瞬间变化，因此不会重复计数；外层循环每个字符最多进窗口一次，内层 `while` 每个字符最多出窗口一次。

提交 LeetCode 时函数名保持 `minWindow`，注意 `s` 很大时 `s[best_start:best_start + best_len]` 只在最后切一次，不要在循环内反复切片。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(m + n)$ | 统计 `t` 需要 $O(n)$；`right` 从 0 走到 $m-1$ 各一次，`left` 只增不减、最多也走 $m$ 步，每次移动只做哈希表读写与常数次判断 |
| 空间 | $O(|\Sigma|)$ | `need` 与 `window` 的键最多是字母表大小 $|\Sigma| \le 52$；不计返回子串本身，额外开销与字符串长度无关 |

$m$、$n$ 分别为 `s`、`t` 的长度。因为左右指针都不回退，窗口内每个字符最多被加入一次、移除一次，所以即使有两层循环，总移动次数仍是 $O(m)$；哈希表在字母表上做 $O(1)$ 存取，故总时间为 $O(m+n)$。

## 关键知识点与面试追问

### 1. 为什么用 `valid` 计数，而不是每轮比较 `window` 和 `need`？

每次比较两个字典需要遍历 `need` 的所有键，是 $O(|\Sigma|)$（在字符集固定时看似常数，但面试中要说明可扩展性）；用 `valid` 把判定压缩成一次整数比较，是滑动窗口题的标准优化。另一种等价写法是维护 `missing` 计数：记录还需要多少个字符才覆盖 `t`，加入字符时对"不足需求"的部分减 1，减到 0 即合法，逻辑与 `valid` 对称。

### 2. 字符集固定为英文字母时，用数组代替字典是否更好？

可以用长度 128 的数组存计数，访问比 Python 字典略快，常量更小，但代码更依赖字符集范围；用 `Counter`/`defaultdict` 更通用，也更容易迁移到其他字符集。面试时给出任一种正确实现即可，若被追问性能，可指出数组是工程优化而非复杂度改进。

### 3. 能不能先把 `s` 中不在 `t` 里的字符过滤掉？

可以。记录 `s` 中每个有效字符的原始下标，把这些字符抽成新序列再跑滑动窗口，更新答案时用原始下标还原子串。它不改变 $O(m+n)$ 复杂度，只减少无效字符参与的循环次数，但增加了下标映射，代码更容易写错；除非对常数敏感，直接保留原串遍历更稳妥。

### 4. 如何说明双指针不会漏掉最优解？

对每个固定的 `right`，内层循环会把 `left` 一直右移到窗口刚好失效为止，在此之前遇到的最后一个合法窗口就是所有以该 `right` 结尾的合法窗口中最短的一个；而任意合法子串都有一个右端点，都会被某个 `right` 枚举到。因此所有"以某位置结尾的最短合法窗口"都进入过答案比较，全局最优解必然不会被漏掉。

**参考资料**：[LeetCode 76 题解区](https://leetcode.cn/problems/minimum-window-substring/solution/)。
