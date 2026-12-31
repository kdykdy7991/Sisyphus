{"id":"q-lc102-binary-tree-level-order-traversal","title":"LeetCode 102：二叉树的层序遍历","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 102 二叉树的层序遍历（优先级 S·中等·★）：BFS 队列，每轮开始时队列里恰好是当前层全部节点，先记下 size = len(queue)，本轮只出队 size 个并把它们的孩子入队，新入队的孩子属于下一层；每轮收集一个 level，空树返回 []。deque.popleft() 保证出队 O(1)，时间 O(n)、空间 O(n)。","tags":["手撕算法","LeetCode","LC 102","BFS","队列","二叉树"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 11 题","factStatus":"LeetCode 102 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在示例树、单节点、空树与随机二叉树上与按深度分组的 DFS 结果对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T07:17:35.000Z"}

## 题目信息

- **题目 ID**：`q-lc102-binary-tree-level-order-traversal`
- **对应原题**：LeetCode 102. 二叉树的层序遍历（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/binary-tree-level-order-traversal/)｜[英文站](https://leetcode.com/problems/binary-tree-level-order-traversal/)
- **考点**：BFS、队列、二叉树
- **优先级**：S · 中等 · ★

### 题目描述

给你二叉树的根节点 `root`，返回其节点值的**层序遍历**结果（即逐层地，从左到右访问所有节点）。结果是二维数组，每个子数组是一层的节点值。

- 树中节点数目在范围 `[0, 2000]` 内
- `-1000 <= Node.val <= 1000`

**LeetCode 方法名**：`levelOrder`，传入根节点，返回按层分组的二维列表。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `root = [3,9,20,null,null,15,7]` | `[[3],[9,20],[15,7]]` | 3 为根，9、20 是第二层，15、7 是第三层 |
| `root = [1]` | `[[1]]` | 单节点 |
| `root = []` | `[]` | 空树 |

LeetCode 的数组表示按层序给出，`null` 表示空孩子。示例 1 的树：3 的左右孩子是 9 和 20，20 的左右孩子是 15 和 7，9 没有孩子。

## 题目分析

### 1. 为什么用队列

层序要求「先看到的节点先处理」：第 0 层 → 第 1 层 → 第 2 层，同层从左到右。队列先进先出正好匹配：根入队；每出一个节点，就把它的左右孩子依次入队。上层节点先入队就先被处理，同层节点按入队顺序（从左到右）处理。DFS 一条路走到底，天然不符合这个顺序。

### 2. 关键难点：怎么把层分开

朴素 BFS 只能把所有节点按序吐出来，分不清哪些属于同一层——队列里会同时混着相邻两层的节点。

关键观察：**每轮循环开始时，队列里恰好只有当前层的全部节点**。上一轮已经把当前层节点的孩子全部入了队，而当前层节点一个还没出。所以先记下 `size = len(queue)`，本轮只出队 `size` 个；期间入队的孩子属于下一层，排在队尾，本轮不会碰到。这样每轮天然对应一层，不需要给节点额外记录深度。

### 3. 手算一遍

示例树 `3 / 9, 20 / 15, 7`：

| 轮次 | 本轮开始时队列 | size | 出队节点 | 入队孩子 | 本层结果 |
| --- | --- | --- | --- | --- | --- |
| 1 | [3] | 1 | 3 | 9、20 | [3] |
| 2 | [9,20] | 2 | 9、20 | 15、7（9 无孩子） | [9,20] |
| 3 | [15,7] | 2 | 15、7 | 无 | [15,7] |

第 3 轮结束后队列为空，循环终止，`res = [[3],[9,20],[15,7]]`。

![左侧是示例树，节点按层着色：第 0 层 3 为琥珀色，第 1 层 9、20 为蓝色，第 2 层 15、7 为绿色；右侧逐轮展示队列内容、size 取值与本层输出：第 1 轮队列 [3] size=1 输出 [3]，第 2 轮队列 [9,20] size=2 输出 [9,20]，第 3 轮队列 [15,7] size=2 输出 [15,7]，随后队列为空循环结束；底部说明为什么不会混层](/media/q-lc102-binary-tree-level-order-traversal.svg)

图 1　同色节点属于同一层：每轮开始先固定 `size`，只处理当前这一批，新入队的孩子留给下一轮。

空树直接返回 `[]`；单节点时第一轮 `size = 1`，没有孩子入队，第二轮队列为空自然退出，都不需要特判。

## 参考回答

```python
from collections import deque


class TreeNode:
    """LeetCode 官方二叉树节点定义。"""

    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def level_order(root):
    if root is None:
        return []

    res = []
    queue = deque([root])
    while queue:
        size = len(queue)          # 此刻队列里恰好是当前层的全部节点
        level = []
        for _ in range(size):      # 只处理这 size 个；期间入队的孩子属于下一层
            node = queue.popleft()
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        res.append(level)
    return res
```

几个说明：

- `if node.left` / `if node.right` 把空孩子挡在队列外，队列里永远只有真实节点，出队时不用再判空。
- `size` 必须在 `for` 循环开始前取好。如果边出队边取 `len(queue)`，新入队的孩子会被算进当前层，层就分错了。
- 提交 LeetCode 时把函数名改成 `levelOrder`，`TreeNode` 用官方定义。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 每个节点恰好入队、出队一次，每次只做常数次操作 |
| 空间 | $O(n)$ | 队列最多同时存一层节点，最宽一层（满二叉树的底层）约 $n/2$；结果 `res` 也存 $n$ 个值 |

$n$ 为节点数。出队必须用 `deque.popleft()`，它是 $O(1)$；如果用 `list.pop(0)`，每次出队都要搬移后面所有元素，最坏整体退化成 $O(n^2)$。

## 关键知识点与面试追问

### 1. 锯齿形层序遍历（LeetCode 103）怎么改？

分层框架完全不动，只加一个方向标志：偶数层（从 0 计）收集完后 `level = level[::-1]` 再放进 `res`。详见 [LeetCode 103：二叉树的锯齿形层序遍历](#/doc/q-lc103-binary-tree-zigzag-level-order-traversal)。

### 2. 只要每层最后一个节点（右视图，LeetCode 199）呢？

每层取 `level[-1]` 即可。同一模板还能做每层最大值（LeetCode 515）、每层平均值（LeetCode 637）——都是「分层 + 层内聚合」，队列部分一行不用改。

### 3. DFS 能实现层序吗？

能：递归时带上深度 `depth`，把节点值追加到 `res[depth]`；`depth == len(res)` 说明第一次到达这一层，先新建一个空列表。但 DFS 的访问顺序并不是层序，只是靠 `depth` 把值「归位」，代码不如 BFS 直观，面试首选 BFS。

**参考资料**：[LeetCode 102 题解区](https://leetcode.cn/problems/binary-tree-level-order-traversal/solution/)。