{"id":"q-lc42-trapping-rain-water","title":"LeetCode 42：接雨水","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 42 接雨水（优先级 A·困难）：每个位置的水量由左右两侧最高柱子的较小值决定，即 min(左侧最高, 右侧最高) - height[i]；双指针从两端向中间，每次结算较矮的一侧，时间 O(n)、额外空间 O(1)；另附单调栈逐层结算凹槽的解法，时间 O(n)、空间 O(n)。","tags":["手撕算法","LeetCode","LC 42","双指针","单调栈"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 31 题","factStatus":"LeetCode 42 原题，难度困难，题面、示例与约束取自 LeetCode 中文站；双指针与单调栈两种实现均为纯标准库 Python，已在示例、空数组及 2000 组随机高度数组上与前后缀最大值暴力法对拍一致（临时脚本运行，未落盘）。","updatedAt":"2026-12-31T08:50:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc42-trapping-rain-water`
- **对应原题**：LeetCode 42. 接雨水（困难）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/trapping-rain-water/)｜[英文站](https://leetcode.com/problems/trapping-rain-water/)
- **考点**：双指针、单调栈
- **优先级**：A · 困难

### 题目描述

给定 `n` 个非负整数表示每个宽度为 `1` 的柱子的高度图，计算按此排列的柱子，下雨之后能接多少雨水。

约束：$n = \text{height.length}$，$1 \le n \le 2 \times 10^4$，$0 \le \text{height}[i] \le 10^5$。

**LeetCode 方法名**：`trap`，传入整数数组 `height`，返回能接住的雨水总量（整数）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `height = [0,1,0,2,1,0,1,3,2,1,2,1]` | `6` | 5 处有积水，依次为 1、1、2、1、1 |
| `height = [4,2,0,3,2,5]` | `9` | 中间低洼处的积水依次为 2、4、1、2 |
| `height = [1,2,3]` | `0` | 高度单调递增，没有能存水的凹槽 |

## 题目分析

每个位置能存多少水，只由它**左右两侧最高的柱子**决定：水位不会超过左侧最高墙，也不会超过右侧最高墙，所以位置 `i` 的水位是 `min(左侧最高, 右侧最高)`，再减去自身高度 `height[i]` 就是该列的积水量。

最直接的做法是预处理两个数组：`left_max[i]` 表示 `height[0..i]` 的最大值，`right_max[i]` 表示 `height[i..n-1]` 的最大值，然后逐列累加 `min(left_max[i], right_max[i]) - height[i]`。时间已经是 $O(n)$，但需要 $O(n)$ 的额外空间。双指针把这两张表压缩成两个变量，把空间降到 $O(1)$。

双指针 `left`、`right` 从数组两端向中间走，维护已扫描部分的左侧最高墙 `max_left` 和右侧最高墙 `max_right`。每轮比较 `height[left]` 与 `height[right]`：

- 若 `height[left] < height[right]`，说明左端更矮，而右端当前这堵墙已经不低于它，左侧的积水量可以确定，用 `max_left` 结算 `left` 列后 `left` 右移；
- 否则右端更矮或两端相等，用 `max_right` 结算 `right` 列后 `right` 左移。

以 `height = [0,1,0,2,1,0,1,3,2,1,2,1]` 为例：`left=0`、`right=11` 时 `0 < 1`，结算左端；之后左指针走到 `2`（高度 0）时 `max_left = 1`，这一列贡献 1；走到 `4`、`5`、`6` 时右端仍有高度 2 的墙，`max_left` 被更新为 2，三列分别贡献 1、2、1；右侧的 `9` 号位置对称地贡献 1，合计 $1+1+2+1+1=6$。

![LC 42 接雨水示意图：height 数组柱状图上蓝色标出积存的水，5 处水量依次为 1、1、2、1、1，双指针从左右两端向中间结算较矮的一侧](/media/q-lc42-trapping-rain-water.svg)

图 1　`height = [0,1,0,2,1,0,1,3,2,1,2,1]` 的积水分布。蓝色为积存的水，格内数字是该列水量；`left = 3` 与 `right = 8` 示意两指针从两端向中间推进。

## 参考回答

```python
def trap(height):
    if not height:
        return 0
    left, right = 0, len(height) - 1
    max_left = max_right = 0
    water = 0
    while left < right:
        if height[left] < height[right]:
            max_left = max(max_left, height[left])
            water += max_left - height[left]
            left += 1
        else:
            max_right = max(max_right, height[right])
            water += max_right - height[right]
            right -= 1
    return water
```

两个细节：

- 更新 `max_left`/`max_right` 必须放在累加之前，这样 `max_left >= height[left]` 恒成立，累加量不会为负。
- 两端高度相等时走 `else` 分支即可，结算结果相同；循环条件 `left < right` 保证每个位置只被结算一次，中间最后一列无需再算（贡献必为 0）。

提交 LeetCode 时函数名保持 `trap` 即可。

### 另一种解法：单调栈（按层结算凹槽）

双指针是**按列**算水，单调栈则**按行（层）**算水：维护一个对应高度从栈底到栈顶严格递减的下标栈。遍历到高度 `h` 时，只要栈顶柱子比 `h` 矮，栈顶就可能是一个凹槽的底部：将它弹出记为 `bottom`，新的栈顶就是左墙 `left`，当前位置 `i` 是右墙。这段凹槽的宽度是 `i - left - 1`，这一层水的高度是 `min(height[left], h) - bottom`，两者相乘即为这一层新形成的积水。弹出后继续用新的栈顶判断是否还能向上分层。

```python
def trap_stack(height):
    stack = []  # 存下标，对应高度从栈底到栈顶严格递减
    water = 0
    for i, h in enumerate(height):
        while stack and height[stack[-1]] < h:
            bottom = height[stack.pop()]
            if not stack:
                break
            left = stack[-1]
            width = i - left - 1
            water += (min(height[left], h) - bottom) * width
        stack.append(i)
    return water
```

两种写法时间都是 $O(n)$：单调栈中每个下标恰好入栈、出栈一次，但最坏情况下栈里会存下 $n$ 个下标，空间为 $O(n)$。面试中优先给出双指针版，能同时讲出单调栈思路更加分。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 双指针 `left` 与 `right` 每轮至少移动一步，合计至多 $n$ 次；单调栈每个下标至多入栈、出栈各一次 |
| 空间 | $O(1)$（双指针）/ $O(n)$（单调栈） | 双指针只维护左右指针与两侧最大值；单调栈在高度递减时最多保存 $n$ 个下标 |

## 关键知识点与面试追问

### 双指针为什么不用先算出每个位置的前后缀最大数组？

双指针维护的 `max_left` 是 `height[0..left]` 的最大值，`max_right` 是 `height[right..n-1]` 的最大值。每次先比较两端高度，较矮一侧的另一头当前就有一堵更高的墙，因此这一侧的未知部分不可能把水位压得更低，可以直接用已维护的 `max_left` 或 `max_right` 结算。这等价于边扫边算前缀/后缀最大值：预处理两个数组需要额外 $O(n)$ 空间，双指针只保留当前这一侧的最大值，空间降到 $O(1)$。

### 单调栈和双指针的本质区别是什么？

双指针按**列**结算：确定一列的水位后立刻累加，不关心水在水平方向如何连成一片。单调栈按**层**结算：每当遇到更高的右墙，就从凹槽底部向上逐层计算水平水带的面积。前者依赖“两侧最高墙取较小值”这一列性质，后者更像“遇到凸起就结算一段洼地”，理解这一点后也更容易迁移到柱状图最大矩形等单调栈题目。

### 如果推广到二维平面（接雨水 II）怎么做？

LeetCode 407「接雨水 II」把一维高度数组换成二维矩阵。此时思路从双指针变为**最小堆 + 边界向内收缩**：先把四周的格子入堆并标记已访问，每次弹出当前水位最低的边界格子，向四个邻居扩散；邻居的水位由 `max(当前水位, 邻居自身高度)` 决定，差额计入答案，再把邻居作为新边界入堆。核心仍是木桶短板效应——由当前最低的边界决定能向外扩展的水位，时间复杂度为 $O(mn \log(mn))$。

**参考资料**：[LeetCode 42 题解区](https://leetcode.cn/problems/trapping-rain-water/solution/)。
