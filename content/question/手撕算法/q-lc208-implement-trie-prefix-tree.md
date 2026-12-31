{"id":"q-lc208-implement-trie-prefix-tree","title":"LeetCode 208：实现 Trie（前缀树）","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"LeetCode 208 实现 Trie（前缀树）（优先级 A·中等）：每个节点用哈希表存子字符映射，插入沿字符逐层建节点并在末尾打结束标记；search 走完路径且末节点有结束标记，startsWith 只要求路径存在。单次操作时间 O(m)、空间 O(总字符数)。","tags":["手撕算法","LeetCode","LC 208","字典树"],"related":[],"stage":"实现机制","status":"verified","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 48 题","factStatus":"LeetCode 208 原题，难度中等，题面、示例与约束取自 LeetCode 中文站；参考实现为纯标准库 Python，已在示例与边界用例上临时运行验证（未落盘）。","updatedAt":"2026-12-31T09:00:00.000Z"}

## 题目信息

- **题目 ID**：`q-lc208-implement-trie-prefix-tree`
- **对应原题**：LeetCode 208. 实现 Trie (前缀树)（中等）
- **题目链接**：[LeetCode 中文站](https://leetcode.cn/problems/implement-trie-prefix-tree/)｜[英文站](https://leetcode.com/problems/implement-trie-prefix-tree/)
- **考点**：字典树、哈希表、字符串前缀
- **优先级**：A · 中等

### 题目描述

**Trie**（发音类似 "try"）是一种树形数据结构，用于高效地存储和检索字符串数据集中的键。这一数据结构有相当多的应用情景，例如自动补完和拼写检查。

请你实现 `Trie` 类：

- `Trie()` 初始化前缀树对象；
- `void insert(String word)` 向前缀树中插入字符串 `word`；
- `boolean search(String word)` 如果字符串 `word` 在前缀树中，返回 `true`（即，在检索之前已经插入）；否则返回 `false`；
- `boolean startsWith(String prefix)` 如果之前已经插入的字符串 `word` 的前缀之一为 `prefix`，返回 `true`；否则返回 `false`。

约束：$1 \le \text{word.length}, \text{prefix.length} \le 2000$；`word` 和 `prefix` 仅由小写英文字母组成；调用 `insert`、`search`、`startsWith` 的次数不超过 $3 \times 10^4$。

**LeetCode 方法名**：按题目给出的类接口实现 `Trie` 的四个方法，不接收额外输入；`insert` 无返回值，`search` 与 `startsWith` 返回布尔值。

| 操作 | 结果 | 原因 |
| --- | --- | --- |
| `insert("apple")` | — | 建出 `a → p → p → l → e` 路径，`e` 节点标记为单词结尾 |
| `search("apple")` | `true` | 路径走通且 `e` 是单词结尾 |
| `search("app")` | `false` | 路径走通，但 `p` 处没有单词结尾标记 |
| `startsWith("app")` | `true` | 前缀路径 `a → p → p` 存在 |
| `insert("app")` | — | 复用前 3 个节点，在第三个节点补上结尾标记 |
| `search("app")` | `true` | 路径走通且第三个节点已有结尾标记 |

## 题目分析

前缀树的核心是**把公共前缀合并成同一条路径**：插入 `apple` 和 `app` 时，前 3 个字符 `a → p → p` 共用同一串节点，只有后续分叉才新增节点。于是查询某个前缀只需要沿树走一遍，时间与字符串长度成正比，而与已存单词总数无关。

![Trie 中插入 apple 与 app 的节点结构：根节点沿 a、p、p、l、e 逐层建点，第三个节点和末尾节点分别带绿色结束标记](/media/q-lc208-implement-trie-prefix-tree.svg)

图 1　插入 `apple` 和 `app` 后的前缀树。前 3 层公共前缀共享节点；绿色「结尾」标记区分「路径走通」和「单词存在」。

这里唯一需要额外设计的是**单词结尾标记**。只靠节点存在与否，无法区分 `search("app")` 和 `startsWith("app")`：两者的路径都走通了，但只有真正插入过的单词才在末节点打上结束标记。因此每个节点要存两样东西：

- `children`：字符到子节点的映射，用 Python `dict` 实现，查找是 $O(1)$；
- 一个结束标记：可以直接在节点字典里放哨兵键 `"#"`，也可以用一个独立布尔字段。

`startsWith(prefix)` 只检查字符路径能不能走完；`search(word)` 走完后还要额外确认末节点带有结束标记。两者共用同一套「沿路径下行」的逻辑，差别只在最后那一步判断。

## 参考回答

```python
class Trie:
    def __init__(self):
        self.root = {}
        self.END = "#"          # 哨兵键，标记某个节点是单词结尾

    def insert(self, word):
        node = self.root
        for ch in word:
            node = node.setdefault(ch, {})
        node[self.END] = True

    def search(self, word):
        node = self._walk(word)
        return node is not None and self.END in node

    def startsWith(self, prefix):
        return self._walk(prefix) is not None

    def _walk(self, s):
        node = self.root
        for ch in s:
            if ch not in node:
                return None
            node = node[ch]
        return node
```

`dict` 本身既是子节点容器也是节点表示，`setdefault` 一句完成「有则复用、无则新建」。`search` 与 `startsWith` 共用的 `_walk` 让「路径是否存在」只写一次。提交 LeetCode 时把 `startsWith` 保持原名（LeetCode 的接口就是驼峰命名），其余方法直接对应即可。

### 另一种解法：节点类写法

如果不想用哨兵键，可以定义显式的节点类，可读性更直观，也更容易扩展到统计单词频次等需求：

```python
class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_end = False


class Trie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, word):
        node = self.root
        for ch in word:
            if ch not in node.children:
                node.children[ch] = TrieNode()
            node = node.children[ch]
        node.is_end = True

    def search(self, word):
        node = self._find(word)
        return node is not None and node.is_end

    def startsWith(self, prefix):
        return self._find(prefix) is not None

    def _find(self, s):
        node = self.root
        for ch in s:
            if ch not in node.children:
                return None
            node = node.children[ch]
        return node
```

两种写法等价：哨兵键版本把 `is_end` 塞进同一个 `dict`，代码更短；节点类版本字段语义更清晰。面试时写其中一种并说清另一种即可。

## 复杂度分析

| 指标 | 复杂度 | 依据 |
| --- | --- | --- |
| 单次 `insert` / `search` / `startsWith` 时间 | $O(m)$ | 只沿字符串的 $m$ 个字符逐层走，每层做一次哈希表查找或插入，均摊 $O(1)$ |
| 空间 | $O(S)$ | $S$ 为所有已插入单词的字符总数（按共享前缀去重后的节点数），每个节点存一个字典和可选的结束标记 |

这里 $m$ 是操作字符串的长度，$S$ 是树中节点总数。注意空间上界是「不同前缀的数量」而不是「单词数 × 长度」，公共前缀被共享后只存一份。

## 关键知识点与面试追问

### 1. 为什么不用哈希集合直接存所有单词？

哈希集合能 $O(m)$ 判断完整单词是否存在，但不能 $O(m)$ 判断前缀：要么预先把每个单词的所有前缀都存进去，空间变成 $O(S \cdot m)$，要么遍历全部单词逐个比较。前缀树的优势正是**前缀关系天然由树结构表达**，`startsWith` 无需额外存储或遍历。

### 2. 字符集固定为小写字母时，可以用数组代替字典吗？

可以。若字符集是 26 个小写字母，节点可用长度为 26 的数组 `children = [None] * 26`，下标 `ord(ch) - ord('a')` 直接定位，查找是严格 $O(1)$ 且常数更小。代价是每个节点固定占 26 个槽位，节点稀疏时更浪费内存；字典写法按实际出现的字符分配，更适合字符集大或稀疏的场景。

### 3. 如果要支持删除单词，需要改什么？

删除时不能直接把路径上的节点删掉，因为其他单词可能共享这段前缀。做法是先走通路径并检查 `is_end`，然后把末节点的结束标记清除；再自底向上回溯，**只有当某个节点既不是单词结尾、又没有子节点时**才把它从父节点中移除。这样能保证共享前缀不被误删。

**参考资料**：[LeetCode 208 题解区](https://leetcode.cn/problems/implement-trie-prefix-tree/solution/)。
