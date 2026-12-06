{"id":"q-interview-382","title":"如何实现稳定去重，保留每个元素首次出现的记录及原始下标？","type":"question","category":"编程与计算机基础","date":"2026-12-01","updatedAt":"2026-12-05T18:35:00.000Z","summary":"现场手写 Python：一趟遍历用 setdefault 保序去重并记录每个元素首次出现的下标，讲清不可哈希元素与相等语义边界。","tags":["Python","去重","dict","手写代码"],"related":["q-interview-367","q-interview-368-1"],"stage":"实现机制","status":"verified","source":"用户提供《26_英伟达Agent测试开发》面经，原条目 382、383-1、383-2；补充 Python 官方文档（dict 保序、fromkeys、setdefault、数据模型）；核验日期 2026-12-05","factStatus":"机制与边界来自 Python 官方文档；复杂度为通行口径（官方不承诺 Big-O）；未引用个人项目"}

## 题目信息

- 问题类型：实现机制（现场手写代码）
- 出现频次：1 份面经，3 处原问
- 出处：英伟达 Agent 测试开发面经，面试现场要求把代码写在聊天窗口里

## 考察意图

这不是考算法技巧，而是考**能不能当场写出一段正确、可运行的 Python**。面试官沿着三个问题逐层加压：先让你去重并返回首次位置，再用「两个 3」这种具体例子确认你真的理解「首次」的含义，最后让你把代码写出来。因此考察点有四层：

1. **稳定去重**：去掉重复元素但保留原来的先后顺序。
2. **首次下标**：拿到每个元素第一次出现的位置，而不是最后一次。
3. **语言机制**：是否知道 `dict` 保序、`setdefault` 的语义，而不是只会调 `set`。
4. **边界意识**：不可哈希元素、相等语义、复杂度这些追问能不能接住。

## 参考回答

这题我用哈希表一趟遍历就能解决。关键是既要去重、又要拿到每个元素第一次出现的位置。

我的写法是：准备一个 dict，按遍历顺序用 `setdefault` 把每个元素映射到它当前的下标。`setdefault` 只在 key 不存在时才写入，所以第二次遇到同一个元素时不会覆盖——留下来的就是首次下标。遍历结束后，dict 的键就是去重后的元素，值就是各自的首次下标；又因为 Python 3.7 起 dict 保证插入顺序，键的顺序正好是原来的顺序。

```python
def dedup_with_first_index(items):
    first = {}
    for i, x in enumerate(items):
        first.setdefault(x, i)   # key 已存在时不覆盖 → 保留首次下标
    return list(first), first    # 去重列表, {元素: 首次下标}

items = [3, 1, 3, 2, 1]
unique, first = dedup_with_first_index(items)
# unique = [3, 1, 2]
# first  = {3: 0, 1: 1, 2: 3}
```

如果只想要去重列表，更短的是 `list(dict.fromkeys(items))`——`fromkeys` 按参数顺序建键、重复键只留第一次，再借 dict 保序就得到稳定去重。但它拿不到下标，这题还得用上面那种记录式写法。

## 深入理解

### setdefault 为什么能拿到「首次」而不是「末次」

核心就在 `setdefault(key, default)` 的语义：**key 已存在就返回它的现值，不写入；不存在才把 default 插进去并返回 default**。所以：

```python
first.setdefault(x, i)   # 首次遇到 x：写入 i；再次遇到：返回旧 i，不覆盖
```

对比一下如果用普通赋值 `first[x] = i`，每次遇到都会覆盖，最后留下的是**末次下标**，恰好答反了面试官「两个 3，我想拿到 3 第一次出现的位置」那个追问。

下图用 `[3, 1, 3, 2, 1]` 走一遍，看 `first` 是怎么逐步定格的：

![首下标去重遍历过程](/media/dedup-first-index-trace.svg)

> 图：本专题自绘。`setdefault` 在元素重复出现时跳过写入，因此 dict 中保留的是首次下标；遍历结束后 `list(first)` 即稳定去重结果。

### dict 保序是这道题的第二个支点

去重结果之所以还是原顺序，靠的是 dict 的插入顺序保证：

- **Python 3.7 起**，语言规范明确保证 dict 保留插入顺序——这是可以依赖的特性。
- **Python 3.6** 的 CPython 也保序，但那是实现细节，不是语言保证；更早的版本不保序。

因此 `list(dict.fromkeys(items))` 和 `list(first)` 的「稳定」结论，成立前提是 3.7+。另外注意：**插入顺序 ≠ 排序顺序**，要按值排序得另用 `sorted(first.items())`。

### 边界一：不可哈希元素

dict 的键、set 的元素都要求可哈希。列表、字典、集合这类可变对象不能作键，会抛 `TypeError: unhashable type`：

```python
dedup_with_first_index([[1, 2], [1, 2]])   # TypeError
```

处理方式是把元素换成可哈希代理，同时保留原对象：

```python
def dedup_unhashable(items):
    first, out = {}, []
    for x in items:
        key = tuple(x) if isinstance(x, list) else x   # 或 json.dumps(x, sort_keys=True)
        if key not in first:
            first[key] = len(out)
            out.append(x)
    return out, first
```

### 边界二：相等语义的坑

dict 按「哈希相等 + `==` 相等」判断是不是同一个 key。Python 的数字比较规则会带来反直觉结果：`1`、`1.0`、`True` 互为相等且哈希相同，所以它们会被当成同一个元素：

```python
dedup_with_first_index([1, 1.0, True, 0])   # unique = [1, 0]，first = {1: 0, 0: 3}
```

如果业务上认为它们不同，就不能直接拿原值当键，得把「类型 + 值」一起编码成键。这也是面试官追问「你怎么定义重复」时该主动说清的点。

### 复杂度口径

一趟遍历、dict 增删查平均 O(1)，所以整套写法是 **O(n) 时间、O(k) 额外空间**（k 为不同元素个数）。要说明两点：

- Python 官方语言文档**不承诺 Big-O**；「dict 操作平均 O(1)、冲突严重时最坏 O(n)」是 CPython 实现与通行口径，不是语言规范保证。
- 如果写成 `list(dict.fromkeys(items))` 再对每个元素做 `items.index(x)` 取下标，那是 O(n²)——因为 `list.index` 每次线性扫描。这正是不能只图写法短的理由。

### 如果要「所有」出现位置

面试官可能把问题升级成「记录每个元素出现的所有下标」。把默认值换成列表即可：

```python
positions = {}
for i, x in enumerate(items):
    positions.setdefault(x, []).append(i)
# [3, 1, 3, 2, 1] → {3: [0, 2], 1: [1, 4], 2: [3]}
```

注意这里的默认值 `[]` 每次都会构造一个新表达式（只有 key 缺失时才被插入），这和 `dict.fromkeys(keys, [])` 不同——后者会让所有键**共享同一个列表对象**，改一个会影响全部。`fromkeys` 配可变默认值时应改用 `{k: [] for k in keys}` 或 `defaultdict(list)`。

## 项目实践

这是算法手写题，不涉及个人项目，也不编造面试现场表现。与同一份英伟达面经里的笔试题 [Q367 / Q368-1](#/doc/q-interview-367) 同属「按 ID 去重保留首条」主题，但那边问的是笔试解题思路与耗时，本题是现场手写代码，考察形式不同；业务系统里的实体消歧与模糊去重见 [Q300-2](#/doc/q-interview-300-2)，两者不是一类问题。

## 可能追问

- **为什么不用 `set` 去重？** `set` 去重快但丢顺序，也拿不到首次下标；这题两个要求都依赖顺序信息。
- **`dict.fromkeys` 一定比 `set` 快吗？** 不一定。纯去重 `list(set(x))` 通常更快，只是不保序；`fromkeys` 是**保序方案**里简洁高效的一种，不是绝对最快。
- **元素不可哈希怎么办？** 转成可哈希代理（tuple、`json.dumps(sort_keys=True)`）作键，同时保留原对象，见上文边界一。
- **`1` 和 `True` 算重复吗？** 按 Python 默认相等语义算，会被合并；业务上要区分就把类型编进键。
- **数据量很大、不能全放内存怎么去重？** 一趟遍历不能承载全量时，需按可哈希分桶落地、外部排序或去重后合并；这已超出本题手写范围，核心仍是先用稳定标识定义「重复」。

## 参考来源

- [Python 官方文档 — Mapping Types: dict（保序、fromkeys、setdefault）](https://docs.python.org/3/library/stdtypes.html#mapping-types-dict)
- [Python 语言参考 — Data model（字典保序与键的可哈希要求）](https://docs.python.org/3/reference/datamodel.html)
- [Dictionary Operations Complexity（dict 操作复杂度通行口径）](https://pythoncomplexity.com/builtins/dict)

> 核查日期：2026-12-05。本题由空壳稿重写，保留原 Q ID 与三处原始问法，补全考察意图、可运行代码、遍历状态图与边界追问；状态由 `needs-research` 更新为 `verified`。
