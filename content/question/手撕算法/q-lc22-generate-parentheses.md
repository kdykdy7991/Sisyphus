{"id":"q-lc22-generate-parentheses","title":"LeetCode 22：括号生成","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 22 括号生成（优先级 A·中等）：回溯逐位构造括号前缀，只在左括号未用满 n 时放左括号、右括号数小于左括号数时放右括号，任意前缀都合法；长度达到 2n 收录答案并撤销选择，叶子数为 Catalan(n)，时间 O(n·Catalan(n))、空间 O(n)。","tags":["手撕算法","LeetCode","LC 22","回溯","剪枝"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 39 题","factStatus":"LeetCode 22 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已用临时脚本在示例、边界 n 等于 1 与 n 等于 8 上同迭代解法对拍，并校验结果无重复且全部合法（临时运行，未落盘）。","updatedAt":"2026-12-31T08:37:54.000Z"}

## 题目信息

- **题目 ID**：`q-lc22-generate-parentheses`
- **对应原题**：LeetCode 22. 括号生成（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/generate-parentheses/)｜[英文站](https://leetcode.com/problems/generate-parentheses/)
- **考点**：回溯、剪枝、卡特兰数
- **优先级**：A · 中等

### 题目描述

数字 `n` 代表生成括号的对数，设计一个函数生成**所有可能且有效**的括号组合并返回。

约束：$1 \le n \le 8$。

**LeetCode 方法名**：`generateParenthesis`，传入整数 `n`，返回所有合法括号字符串组成的列表，顺序不限。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `n = 3` | `["((()))","(()())","(())()","()(())","()()()"]` | 3 对括号共有 5 种合法组合 |
| `n = 1` | `["()"]` | 只有 1 对括号，唯一合法组合 |

## 题目分析

括号串可以看成从左到右逐位构造。如果一次性枚举长度为 `2n` 的所有括号串再过滤合法性，需要检查 $2^{2n}$ 个串；`n = 8` 时是 65536 个，而合法组合只有 1430 个，绝大多数工作量都浪费在非法前缀上。

回溯的做法是**边走边剪枝**：只维护当前前缀和两个计数——已使用的左括号数 `open_used`、已使用的右括号数 `close_used`。任意合法括号串的任意前缀都必须满足两条约束：

- 左括号最多 `n` 个：只有 `open_used < n` 时才能继续放 `'('`；
- 任意前缀中右括号数不能超过左括号数：只有 `close_used < open_used` 时才能放 `')'`。

这两条约束既保证了当前前缀始终可以补全，也恰好把非法分支在产生的那一刻就砍掉。当 `len(path) == 2 * n` 时，左右括号各用了 `n` 个，前缀就是一个合法答案。

![LC 22 括号生成回溯决策树：n 为 3 时从第一个左括号出发，每层根据左括号未满和右括号少于左括号两个约束扩展合法前缀，到长度为 6 时得到 5 个绿色叶子，分别对应 5 个合法括号组合](/media/q-lc22-generate-parentheses.svg)

图 1　`n = 3` 的合法前缀决策树。两条约束保证任意前缀中右括号数不超过左括号数、左括号最多 3 个；到达长度 6 的 5 个叶子正好是全部答案（Catalan 数 $C_3 = 5$）。

例如从 `"(()"` 出发，`open_used = 2`、`close_used = 1`：既可以放 `'('` 得到 `"(()("`，也可以放 `')'` 得到 `"(())"`。但到了 `"(())"` 时左右括号各用了 2 个，`close_used < open_used` 不成立，不能再放 `')'`，只能放 `'('`。每一步「做选择 → 递归 → 撤销选择」仍然沿用回溯三件套：`path.append` 后递归，返回后 `path.pop`。

## 参考回答

```python
def generate_parenthesis(n):
    result = []
    path = []

    def backtrack(open_used, close_used):
        if len(path) == 2 * n:
            result.append("".join(path))
            return
        if open_used < n:
            path.append("(")
            backtrack(open_used + 1, close_used)
            path.pop()
        if close_used < open_used:
            path.append(")")
            backtrack(open_used, close_used + 1)
            path.pop()

    backtrack(0, 0)
    return result
```

为什么最后用 `"".join(path)` 而不是在递归中直接拼接字符串 `s + "("`？`path` 列表只在叶子处做一次连接，内部节点都是 $O(1)$ 的追加与弹出；字符串拼接则每个节点都要复制整段前缀。两种写法结果一致，列表写法在规模更大时更省。

提交 LeetCode 时把函数名改为 `generateParenthesis` 即可。

### 另一种解法：显式栈迭代

把递归调用栈换成显式栈，栈里保存「当前前缀、已用左括号数、已用右括号数」。弹出时若长度已满就收录，否则按同样的两条约束把子状态压栈。这样不依赖 Python 的递归深度限制，搜索顺序与递归版不同，但结果集合相同。

```python
def generate_parenthesis_iter(n):
    result = []
    stack = [("", 0, 0)]  # 前缀、已用左括号数、已用右括号数

    while stack:
        prefix, open_used, close_used = stack.pop()
        if len(prefix) == 2 * n:
            result.append(prefix)
            continue
        if open_used < n:
            stack.append((prefix + "(", open_used + 1, close_used))
        if close_used < open_used:
            stack.append((prefix + ")", open_used, close_used + 1))

    return result
```

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n \cdot C_n)$ | $C_n$ 为卡特兰数，即叶子答案个数；每个叶子连接长度为 $2n$ 的字符串需 $O(n)$，内部节点只做常数次追加和弹出，节点总数与叶子同阶 |
| 空间 | $O(n)$ | 不计输出时，递归深度最多 $2n$，`path` 长度最多 $2n$；输出本身占 $O(n \cdot C_n)$ |

$C_n = \frac{1}{n+1}\binom{2n}{n}$，在 $n \le 8$ 时 $C_8 = 1430$，总量很小；从渐近角度看 $O(n \cdot C_n)$ 与 $O(4^n / \sqrt{n})$ 同阶。

## 关键知识点与面试追问

### 1. 为什么叶子数恰好是卡特兰数？

合法括号串与「任意前缀中右括号数不超过左括号数、最终二者相等」的序列一一对应，这类序列的个数就是第 `n` 个卡特兰数：$C_n = \frac{1}{n+1}\binom{2n}{n}$。例如 $C_1 = 1$、$C_2 = 2$、$C_3 = 5$、$C_8 = 1430$，与代码生成的结果数量一致。

### 2. 如何用动态规划按括号对数拼装答案？

设 `dp[i]` 是 `i` 对括号的所有合法串。任意 `i` 对括号的合法串都可以唯一分解为 `"(" + A + ")" + B`，其中 `A` 有 `left` 对括号、`B` 有 `i - 1 - left` 对括号。枚举 `left` 从 0 到 `i - 1`，把 `dp[left]` 和 `dp[i - 1 - left]` 两两拼接即可。这是卡特兰数的经典分解，不用递归，但会产生大量字符串复制。

### 3. 如果 `n` 变得更大，递归写法要注意什么？

递归深度是 `2n`，Python 默认递归深度约 1000，`n` 较大时可能触发 `RecursionError`，可以改用上面的显式栈迭代，或调整递归上限。不过合法串数量按卡特兰数增长，`n` 稍大输出就会急剧膨胀，实际瓶颈是输出规模而不是递归深度；LeetCode 限定 $n \le 8$ 正是为了避免输出过大。

**参考资料**：[LeetCode 22. 括号生成](https://leetcode.cn/problems/generate-parentheses/)。
