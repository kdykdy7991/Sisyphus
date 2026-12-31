{"id":"q-lc54-spiral-matrix","title":"LeetCode 54：螺旋矩阵","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 54 螺旋矩阵（优先级 A·中等）：维护 top/bottom/left/right 四个边界，按上、右、下、左四条边依次遍历并立即收缩；后两步加边界判断防止单行或单列重复访问，每格访问一次，时间 O(m·n)、额外空间 O(1)。","tags":["手撕算法","LeetCode","LC 54","模拟"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 24 题","factStatus":"LeetCode 54 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在官方示例与 1×1、1×5、5×1、2×2、4×5 等边界上临时断言验证（未落盘）。","updatedAt":"2026-12-31T09:05:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc54-spiral-matrix`
- **对应原题**：LeetCode 54. 螺旋矩阵（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/spiral-matrix/)｜[英文站](https://leetcode.com/problems/spiral-matrix/)
- **考点**：模拟、矩阵、边界收缩
- **优先级**：A · 中等

### 题目描述

给定一个 $m$ 行 $n$ 列的矩阵 `matrix`，请在 $O(m \cdot n)$ 时间内按**顺时针螺旋顺序**返回矩阵中的所有元素。

约束：$m == matrix.length$，$n == matrix[i].length$，$1 \le m, n \le 10$，$-100 \le matrix[i][j] \le 100$。

**LeetCode 方法名**：`spiralOrder(matrix)`，传入二维整数数组 `matrix`，返回按螺旋顺序排列的一维整数数组。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `matrix = [[1,2,3],[4,5,6],[7,8,9]]` | `[1,2,3,6,9,8,7,4,5]` | 3×3 外圈走完后访问中心 `5` |
| `matrix = [[1,2,3,4],[5,6,7,8],[9,10,11,12]]` | `[1,2,3,4,8,12,11,10,9,5,6,7]` | 3 行 4 列，外圈走完后剩下中间一行 `6,7` |
| `matrix = [[1,2,3,4,5]]` | `[1,2,3,4,5]` | 只有一行，不能掉头把该行重复读一遍 |

## 题目分析

把还没访问的区域看成一个矩形，用四个变量标出边界：

- `top`、`bottom`：当前未访问区域的最上行、最下行；
- `left`、`right`：当前未访问区域的最左列、最右列。

初始时就是整个矩阵。每轮按顺时针走四条边：

1. **上边**：从 `(top, left)` 到 `(top, right)` 向右走，走完 `top += 1`；
2. **右列**：从新的 `top` 到最后一行，沿 `right` 列向下走，走完 `right -= 1`；
3. **下边**：沿 `bottom` 行从右向左走，走完 `bottom -= 1`；
4. **左列**：沿 `left` 列从下向上走，走完 `left += 1`。

四条边都走完后，原本的矩形被"剥掉"一圈，剩下的内部矩形继续用同样方式处理，直到 `top > bottom` 或 `left > right`。

### 为什么后两步要加 `if` 判断

如果不加判断，只有一行或一列时就会**原路返回重复访问**：

- 单行矩阵 `[1,2,3,4,5]`：第 1 步已经读完整行并让 `top += 1`；如果不检查 `top <= bottom`，第 3 步会沿 `bottom` 行从右往左再读一遍，得到 `1,2,3,4,5,4,3,2,1`。
- 单列矩阵 `[[1],[2],[3]]`：第 1、2 步已经读完这一列；如果不检查 `left <= right`，第 4 步会沿 `left` 列从下往上再读一遍。

所以第 3 步前要检查 `top <= bottom`（保证还有下边可走），第 4 步前要检查 `left <= right`（保证还有左列可走）。注意判断必须用**收缩后的**边界：`top += 1`、`right -= 1` 发生在前，两个 `if` 放在各自遍历之前，位置不能调换。

![LC 54 螺旋矩阵 4×4 示例：格子大字 1 到 16 是访问顺序，小字是原值；蓝色为上边向右、绿色为右列向下、橙色为下边向左、红色为左列向上；右侧列出四条边与收缩规则以及两个 if 防重复的作用](/media/q-lc54-spiral-matrix.svg)

图 1　`4×4` 矩阵的完整螺旋顺序。外圈 `1~12` 走完后四个边界各收缩一格，内圈 `13~16` 继续重复同样的四条边；颜色区分四条边的行进方向。

### 代入示例走一遍

以 3×3 矩阵 `[[1,2,3],[4,5,6],[7,8,9]]` 为例，初始 `top=0, bottom=2, left=0, right=2`：

| 轮次 | 走哪条边 | 本轮访问 |
| --- | --- | --- |
| 第 1 轮 | 上边 → 右列 → 下边 → 左列 | `1,2,3` → `6,9` → `8,7` → `4` |
| 边界收缩后 | `top=1, bottom=1, left=1, right=1` | 只剩中心一个格子 |
| 第 2 轮 | 上边访问中心；右列、下边、左列均被 `if` 或边界条件跳过 | `5` |

第 1 轮结束后只剩单独一行一列，两个 `if` 把已经越界的后两条边挡住，因此不会重复访问；第 2 轮访问完 `5` 后 `top = 2 > bottom = 1`，循环结束。

## 参考回答

```python
def spiral_order(matrix):
    if not matrix or not matrix[0]:
        return []

    m, n = len(matrix), len(matrix[0])
    top, bottom = 0, m - 1
    left, right = 0, n - 1
    result = []

    while top <= bottom and left <= right:
        # 1. 上边：从左到右
        for j in range(left, right + 1):
            result.append(matrix[top][j])
        top += 1

        # 2. 右列：从上到下
        for i in range(top, bottom + 1):
            result.append(matrix[i][right])
        right -= 1

        # 3. 下边：从右到左（只剩一行时跳过，避免重复）
        if top <= bottom:
            for j in range(right, left - 1, -1):
                result.append(matrix[bottom][j])
            bottom -= 1

        # 4. 左列：从下到上（只剩一列时跳过，避免重复）
        if left <= right:
            for i in range(bottom, top - 1, -1):
                result.append(matrix[i][left])
            left += 1

    return result
```

不需要任何额外 `import`。提交 LeetCode 时将函数名改为 `spiralOrder` 即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(m \cdot n)$ | 每个格子只会被四个 `for` 循环中的一个访问并追加一次，总访问次数恰为 $m \cdot n$；外层 `while` 最多执行 $\lceil \min(m,n)/2 \rceil$ 轮，边界判断开销相对遍历可忽略 |
| 空间 | $O(1)$ 额外空间 | 除保存答案的 `result` 数组占用 $O(m \cdot n)$ 外，只使用 `top`、`bottom`、`left`、`right` 四个整型变量，不依赖矩阵规模 |

其中 $m$ 是行数、$n$ 是列数。若按"不含输出"的严格口径，额外空间是 $O(1)$。

## 关键知识点与面试追问

### 1. 换成 LeetCode 59「螺旋矩阵 II」（生成 $n \times n$ 螺旋矩阵）怎么复用？

边界框架和两个 `if` 完全不变，只需把"读取 `matrix[top][j]` 追加到 `result`"换成"把递增计数器 `cur` 写入 `matrix[top][j]` 并让 `cur += 1`"，返回填充好的矩阵即可。本题是从已有矩阵读元素，那题是向空矩阵写元素，遍历顺序和边界收缩逻辑是同一套。

### 2. 方向数组加 `visited` 的模拟法有什么优缺点？

另一种常见写法是维护方向数组 `[(0,1),(1,0),(0,-1),(-1,0)]` 和 `visited` 矩阵，每走一步判断"下一步越界或已访问"就右转 90°。优点是思路直观、不易漏掉边界判断；缺点是需要 $O(m \cdot n)$ 的 `visited` 额外空间，而且每次移动都要做多次条件判断，常数大于边界法。面试时写出边界法更能体现对空间复杂度的控制。

### 3. 矩阵不是方阵（例如 3×5）时，代码需要调整吗？

不需要改任何逻辑。`m` 和 `n` 分别初始化 `bottom = m - 1`、`right = n - 1`，循环条件与两个 `if` 对长宽不相等的矩阵同样成立；3×5 这类形状在剥掉外圈后会剩下单行或单列，正好依赖两个 `if` 避免重复访问。只有输入可能为空矩阵时，才需要开头的 `if not matrix or not matrix[0]` 兜底。

**参考资料**：[LeetCode 54 题解区](https://leetcode.cn/problems/spiral-matrix/solution/)。
