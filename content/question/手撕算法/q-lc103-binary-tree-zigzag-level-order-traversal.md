{"id":"q-lc103-binary-tree-zigzag-level-order-traversal","title":"LeetCode 103：二叉树的锯齿形层序遍历","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 103 锯齿形层序遍历：在 LC 102 分层 BFS 框架上只加一个方向开关，队列仍左→右出队，每层收集后按层号奇偶 reverse；讲清为何不必改队列出队顺序，时间 O(n)、空间 O(n)。","tags":["手撕算法","LeetCode","LC 103","BFS","二叉树"],"related":["q-lc102-binary-tree-level-order-traversal"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 20 题","updatedAt":"2026-12-31T09:05:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc103-binary-tree-zigzag-level-order-traversal`
- **对应原题**：LeetCode 103. 二叉树的锯齿形层序遍历（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/binary-tree-zigzag-level-order-traversal/)｜[英文站](https://leetcode.com/problems/binary-tree-zigzag-level-order-traversal/)
- **考点**：BFS、二叉树、分层
- **优先级**：A · 中等

### 题目描述

给定二叉树的根节点 `root`，返回**锯齿形层序遍历**结果：逐层访问节点，但方向逐层交替——第 0 层从左往右，第 1 层从右往左，第 2 层再从左往右，依此类推。

**LeetCode 方法名**：`zigzagLevelOrder`，传入根节点，返回按层的节点值列表。节点数范围为 $0 \leq n \leq 2000$，空树返回 `[]`。

| 输入 | 输出 | 原因 |
| --- | --- | --- |
| `root = [3,9,20,null,null,15,7]` | `[[3],[20,9],[15,7]]` | 第 1 层反向，20 排在 9 前 |
| `root = [1]` | `[[1]]` | 单节点 |
| `root = []` | `[]` | 空树 |

## 题目分析

分层框架与 [LC 102 的层序遍历](#/doc/q-lc102-binary-tree-level-order-traversal)完全一致：每轮开始时队列里恰好是当前层的全部节点，先固定 `size` 再逐个出队扩展。本题唯一的新增点是**方向开关**——队列依旧按左→右顺序入队出队（保证每层内部拿到的顺序稳定），只是收集完一层后，奇数层把这一层整体反转再放进结果。

![LC 103 锯齿形层序遍历：三层二叉树标注访问次序与每层方向，第 1 层箭头从 20 指向 9，第 2 层从 15 指向 7](/media/q-lc103-binary-tree-zigzag-level-order-traversal.svg)

图 1　示例树 `root = [3,9,20,null,null,15,7]` 的访问顺序。圈号是全局访问次序：第 1 层先访问 20 再访问 9，橙箭头标出层内方向；第 0、2 层从左往右。队列实际出队顺序始终是 3、9、20、15、7，方向只体现在「每一层怎么摆放」。

这个设计的省力之处：**不必为了方向去改队列结构**。出队顺序保持不变，右→左的层交给一次 `reverse()` 收尾，逻辑与 LC 102 只差两行。

## 参考回答

```python
from collections import deque

def zigzag_level_order(root):
    result = []
    if not root:
        return result

    queue = deque([root])
    left_to_right = True          # 方向开关

    while queue:
        level = []
        for _ in range(len(queue)):   # 先固定 size，只处理当前层
            node = queue.popleft()
            level.append(node.val)
            if node.left:
                queue.append(node.left)
            if node.right:
                queue.append(node.right)
        if not left_to_right:
            level.reverse()           # 奇数层整层反转
        result.append(level)
        left_to_right = not left_to_right

    return result
```

易错点集中在两处：一是反转判断要用收集后的 `level`，别在循环里一边收集一边反向插入；二是方向开关必须在每层结束处取反，漏掉会导致所有层同向。

提交 LeetCode 时将函数名改为 `zigzagLevelOrder` 即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 时间 | $O(n)$ | 每个节点入队、出队各一次；所有层反转的总移动次数不超过 $n$ |
| 空间 | $O(n)$ | 队列最多容纳最宽一层的节点，最坏接近 $n/2$；输出不计 |

## 关键知识点与面试追问

### 反转换成双端队列值得吗？

每层可以用 `deque` 按方向 `append` 或 `appendleft`，省掉反转步骤，但代码多一个分支、结果结构也要跟着换成 deque。`reverse()` 版本逻辑更直白，且总反转开销是 $O(n)$ 级别，不构成瓶颈。面试中先给 `reverse` 版，追问性能再提 deque 变体即可。

### DFS 也能做这道题吗？

能：递归时带上层号 `depth`，把节点值放进 `result[depth]`；奇数层 `insert(0, val)`（或收集后统一反转）。DFS 不需要固定层大小，因为它天然按「深度」归位。不过 `insert(0)` 在列表头部插入是 $O(\text{层长})$，最坏整树退化时总代价升到 $O(n^2)$，这层取舍要说清楚。

**参考资料**：[LeetCode 103. 二叉树的锯齿形层序遍历](https://leetcode.cn/problems/binary-tree-zigzag-level-order-traversal/)。
