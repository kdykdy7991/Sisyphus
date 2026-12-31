{"id":"q-lc236-lowest-common-ancestor-of-a-binary-tree","title":"LeetCode 236：二叉树的最近公共祖先","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 236 二叉树的最近公共祖先（优先级 A·中等）：后序遍历自底向上返回，遇到 p 或 q 直接返回当前节点，左右子树返回值都非空则当前节点是 LCA，否则把非空结果向上传；时间 O(n)、空间 O(h)。","tags":["手撕算法","LeetCode","LC 236","递归"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 22 题","factStatus":"LeetCode 236 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；递归解法与路径记录解法均为纯标准库 Python，已在官方示例、多组目标节点组合与两节点树上临时断言验证（未落盘）。","updatedAt":"2026-12-31T08:55:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc236-lowest-common-ancestor-of-a-binary-tree`
- **对应原题**：LeetCode 236. 二叉树的最近公共祖先（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/lowest-common-ancestor-of-a-binary-tree/)｜[英文站](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/)
- **考点**：二叉树、后序遍历、递归
- **优先级**：A · 中等

### 题目描述

给定一棵二叉树，找到该树中两个指定节点的**最近公共祖先**（LCA）。

最近公共祖先的定义：对于节点 `p` 和 `q`，它是同时在以它为根的子树中包含 `p`、`q` 的**最深**节点；一个节点也可以是它自己的后代。

约束：树中节点数 $2 \le n \le 10^5$，节点值 $-10^9 \le Node.val \le 10^9$，所有节点的值互不相同，$p \ne q$，且 `p`、`q` 均存在于树中。

**LeetCode 方法名**：`lowestCommonAncestor(root, p, q)`，传入根节点 `root` 与两个目标节点 `p`、`q`，返回它们的最近公共祖先**节点**（不是节点值）。

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `root = [3,5,1,6,2,0,8,null,null,7,4]`, `p = 5`, `q = 1` | `3` | `5` 与 `1` 分居根节点 `3` 的左右子树，`3` 是分叉点 |
| `root = [3,5,1,6,2,0,8,null,null,7,4]`, `p = 5`, `q = 4` | `5` | `5` 本身就是 `4` 的祖先，节点本身可作为公共祖先 |
| `root = [1,2]`, `p = 1`, `q = 2` | `1` | 根节点 `1` 同时是 `2` 的父节点 |

树用层序数组表示，`null` 表示空位，即 LeetCode 的序列化格式。

## 题目分析

要求"最深的同时覆盖 `p`、`q` 的节点"，换一种说法：从下往上看，哪个节点**第一次把 `p` 和 `q` 聚到手**。二叉树天然的递归结构适合做这件事——用一次后序遍历（左 → 右 → 根），让每个节点向父节点汇报自己子树里"找到了谁"。

对任意节点，处理完左右子树后只有四种情况：

1. 当前节点为空，或整棵子树里既没有 `p` 也没有 `q`：返回 `None`；
2. 当前节点就是 `p` 或 `q`：直接返回当前节点，不必再往深处找——即使另一个目标在它子树里，当前节点已经是最深的公共祖先；
3. 左右子树分别返回了非空结果：说明 `p`、`q` 分处当前节点两侧，当前节点就是它们的最近公共祖先，向上返回当前节点；
4. 只有一侧返回非空：把这一侧的结果继续向上传递，告诉父节点"目标在这边，但我还没凑齐两个"。

这个返回值的语义是统一的：它要么是"子树里找到的唯一目标节点"，要么是"已经确定的 LCA"，父节点只需要关心它是不是空。

![LC 236 后序遍历示意：节点 3 为根的二叉树中，p 等于 5 与 q 等于 4；节点 2 向右找到 4 返回 4，节点 5 自身是 p 返回 5，根 3 收到左子树的 5 与右子树的空，最终答案为 5；右侧列出四条递归返回规则](/media/q-lc236-lowest-common-ancestor-of-a-binary-tree.svg)

图 1　以 `p = 5`、`q = 4` 为例：节点从左子树和右子树各自收结果，只有自身是目标或两侧都有返回时才"截停"，否则把结果继续往上送。

以示例逐层看很容易理解：节点 `2` 的右孩子 `4` 就是 `q`，返回 `4`；节点 `5` 收到右子树的 `4`，同时它自己就是 `p`，直接返回 `5`；根节点 `3` 从左子树收到 `5`、从右子树收到 `None`，于是把 `5` 继续返回，最终答案就是节点 `5`。再看 `p = 5`、`q = 1`：节点 `5` 返回自己，节点 `1` 返回自己，根节点 `3` 左右都非空，因此返回 `3`。

相比"分别记录根到 `p`、`q` 的路径再找最后一个公共节点"，后序递归不需要保存两条路径，只靠返回值一路向上传递信息，代码更短，额外空间只是递归栈。

## 参考回答

```python
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right


def lowest_common_ancestor(root, p, q):
    if root is None or root is p or root is q:
        return root

    left = lowest_common_ancestor(root.left, p, q)
    right = lowest_common_ancestor(root.right, p, q)

    # 左右子树各找到一个目标，当前节点就是最近公共祖先
    if left is not None and right is not None:
        return root

    # 只有一侧找到目标，或都没有找到（此时 left 为 None）
    return left if left is not None else right
```

提交 LeetCode 时将函数名改为 `lowestCommonAncestor`，`TreeNode` 使用官方定义即可。

### 另一种解法：记录根到两个节点的路径

先用 DFS 记录从根到 `p`、从根到 `q` 的节点路径，再从根开始同步向后走，最后一个相同的节点就是最近公共祖先。

```python
def lowest_common_ancestor(root, p, q):
    def find_path(node, target, path):
        if node is None:
            return False
        path.append(node)
        if node is target:
            return True
        if find_path(node.left, target, path) or find_path(node.right, target, path):
            return True
        path.pop()          # 这棵子树没找到，回溯时撤销
        return False

    path_p = []
    path_q = []
    find_path(root, p, path_p)
    find_path(root, q, path_q)

    lca = None
    for a, b in zip(path_p, path_q):
        if a is not b:
            break
        lca = a
    return lca
```

路径法思路更直观，但需要保存两条长度最多为树高的路径，空间是 $O(n)$ 量级（链状树）；主解法只占用递归栈，空间 $O(h)$，因此面试中优先写后序递归。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 每个节点最多被访问一次，递归返回后只做两次非空判断和一次返回 |
| 空间 | $O(h)$ | 空间开销来自递归调用栈，深度等于树高；平衡树为 $O(\log n)$，退化单链树为 $O(n)$ |

其中 $n$ 是节点总数，$h$ 是树高。算法不新建节点，返回值直接复用树中原有的节点引用。

## 关键知识点与面试追问

### 1. 如果树是二叉搜索树，能怎么优化？

对应 LeetCode 235：利用 BST 左小右大的性质，从根开始同时比较 `p`、`q` 的值——两个值都小于当前节点就往左走，都大于就往右走，一旦一个小于等于当前值、另一个大于等于当前值（或其中一个就是当前节点），当前节点就是分叉点，直接返回。迭代实现时间 $O(h)$、空间 $O(1)$，不需要遍历整棵树。

### 2. 为什么用 `root is p` 而不是 `root.val == p.val`？

LeetCode 传入的是树中节点的引用，`is` 比较对象身份，正好表达"当前节点就是目标节点 p 或 q 本身"。虽然本题保证节点值互不相同，用值比较也能过，但依赖了"值唯一"这个额外条件；一旦允许重复值，值比较可能命中错误节点，而引用比较始终准确。

### 3. 如果 p、q 不保证在树中，代码需要怎么改？

题目保证 `p`、`q` 一定存在，所以主解法省略了校验。若不保证存在，只有一个目标在树中时，递归会把那个目标一路返回到根，误把它当成答案；此时需要在入口先 DFS 确认两个节点都出现在树中，否则返回 `None`，或在递归中同时汇报找到的目标个数（左右合并后不足 2 个则返回 `None`）。

**参考资料**：[LeetCode 236 题解区](https://leetcode.cn/problems/lowest-common-ancestor-of-a-binary-tree/solution/)。
