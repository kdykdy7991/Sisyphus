{"id":"q-lc124-binary-tree-maximum-path-sum","title":"LeetCode 124：二叉树中的最大路径和","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 124 二叉树中的最大路径和（优先级 B·困难）：后序 DFS 对每个节点区分「单臂 gain」与「拐点路径」两个量；gain 只选左右贡献较大的一侧交给父节点，拐点路径可同时取两侧并更新全局最大值。时间 O(n)、空间 O(h)。","tags":["手撕算法","LeetCode","LC 124","树形 DP"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 34 题","factStatus":"LeetCode 124 原题，难度困难，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已用临时脚本与「枚举任意两节点路径和」的暴力解法在 600 组随机树上对拍一致（临时运行，未落盘）。","updatedAt":"2026-12-31T08:19:43.000Z"}

## 题目信息

- **题目 ID**：`q-lc124-binary-tree-maximum-path-sum`
- **对应原题**：LeetCode 124. 二叉树中的最大路径和（困难）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/binary-tree-maximum-path-sum/)｜[英文站](https://leetcode.com/problems/binary-tree-maximum-path-sum/)
- **考点**：树形 DP、DFS
- **优先级**：B · 困难

### 题目描述

二叉树中的一个路径定义为从树中任意节点出发，沿父节点—子节点连接，到达任意节点的序列。该路径必须至少包含一个节点，且不一定经过根节点。请返回二叉树中最大路径和。

- 树中节点数 $1 \le n \le 4 \times 10^4$
- $-1000 \le \text{Node.val} \le 1000$

**LeetCode 方法名**：`maxPathSum`，传入根节点 `root`，返回最大路径和（整数）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `root = [1,2,3]` | `6` | 路径 `2 → 1 → 3`，不经过根以外的节点也能取两侧 |
| `root = [-10,9,20,null,null,15,7]` | `42` | 路径 `15 → 20 → 7`，不必经过根节点 |
| `root = [-3]` | `-3` | 只有一个节点，路径至少含一个节点，答案为负数 |

## 题目分析

路径可以从任意节点出发、到任意节点结束，不要求经过根。一条合法路径在树上形如一个「拱」：以某个最高节点为**拐点**，向下伸入左子树一条链、同时向下伸入右子树一条链，或者只伸一侧。所以用后序 DFS，在回溯时对每个节点算两个不同的量：

1. **单臂 `gain(node)`**：从 `node` 出发、向下走到某个后代的最大路径和。这个值要交给父节点继续往上接，一旦接上父节点，路径在 `node` 处就只能继续往一个分支走，不能分叉，所以只选左右贡献更大的一侧：
   $$\text{gain}(node) = node.val + \max(0,\ \text{gain}(left),\ \text{gain}(right))$$
   其中 `max(0, ...)` 表示贡献为负的分支宁可不要，只保留节点自身。
2. **以 `node` 为拐点的完整路径**：路径到 `node` 就到顶结束、不再往上接，因此左右两侧的正贡献可以同时取：
   $$\text{node.val} + \max(0,\ \text{gain}(left)) + \max(0,\ \text{gain}(right))$$
   用这个式子更新全局最大值 `ans`。

两者只差在「选一侧」还是「两侧都要」，却是最容易写混的地方。以示例树为例，`gain(20) = 20 + 15 = 35`（只带 15），而拐点路径 `15 + 20 + 7 = 42`（两侧都带）；交给根节点 `-10` 的只能是单臂 35，不能是 42。

![二叉树最大路径和示例树与逐节点 gain、拐点值：节点 20 的 gain 为 35、拐点路径为 42，绿色高亮最优路径 15 → 20 → 7](/media/q-lc124-binary-tree-maximum-path-sum.svg)

图 1　后序计算两个量：`gain` 只选一侧交给父节点，拐点路径可同时取两侧用来更新答案。

`ans` 初始化为负无穷，因为节点值可能为负，答案也可能是负数（如单节点树 `[-3]`）。

## 参考回答

```python
class TreeNode:
    """LeetCode 官方二叉树节点定义。"""

    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def max_path_sum(root):
    ans = float("-inf")

    def gain(node):
        nonlocal ans
        if node is None:
            return 0
        left = max(0, gain(node.left))    # 左臂的负贡献不要
        right = max(0, gain(node.right))  # 右臂的负贡献不要
        ans = max(ans, node.val + left + right)  # 以 node 为拐点，两侧都要
        return node.val + max(left, right)       # 交给父节点，只能带一侧

    gain(root)
    return ans
```

提交 LeetCode 时把函数名改成 `maxPathSum`，`TreeNode` 用官方定义。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 每个节点只访问一次，回溯时做常数次加法与比较 |
| 空间 | $O(h)$ | 递归调用栈深度等于树高 $h$；平衡树为 $O(\log n)$，退化成链时为 $O(n)$ |

$n$ 为节点数；除递归栈外只用了固定几个变量。

## 关键知识点与面试追问

### 1. 为什么 `ans` 不能初始化为 0？它和 `max(0, ...)` 矛盾吗？

不矛盾，两者管的是不同的事。路径至少包含一个节点，所以全负树 `[-3]` 的答案是 `-3`；若 `ans = 0`，`max` 永远取到 0，会错报成 0。要初始化为负无穷（或 `root.val`）。而 `gain` 里的 `max(0, ...)` 决定的是**要不要把某条子树接进当前路径**：负分支接进来只会拉低路径和，不如在拐点处停下来。

### 2. 树退化成链表时递归会栈溢出吗？

会。$n$ 最大 $4 \times 10^4$，若树是一条链，递归深度就是 $n$，超过 Python 默认递归上限 1000 会触发 `RecursionError`。提交前加 `sys.setrecursionlimit(200000)` 即可解决；若面试官要求不依赖改全局限制，可改成显式栈的后序遍历，栈元素放 `(node, visited)`，第二次弹出该节点时再执行同样的计算。

**参考资料**：[LeetCode 124 题解区](https://leetcode.cn/problems/binary-tree-maximum-path-sum/solution/)。
