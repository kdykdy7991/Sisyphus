{"id":"q-coding-multi-head-attention","title":"如何手写 Multi-Head Attention？","type":"question","category":"编程与计算机基础","date":"2026-12-24","summary":"手写 Multi-Head Attention：W_Q/W_K/W_V 投影得到 [T, d_model]，按列切分成 num_heads 个 [T, head_dim] 子矩阵分头做缩放点积注意力，concat 回 [T, d_model] 后乘 W_O 输出投影；附纯 Python 可运行实现、形状变换与参数量手算。","tags":["手撕算法","大模型原理","多头拆分","矩阵运算"],"related":["q-coding-scaled-dot-product-attention","q-llm-attention","q-llm-kv-heads-memory"],"stage":"实现机制","source":"《AI Agent 工程师面试必刷80题》（2026-11-30 整理）第 74 题","status":"verified","factStatus":"工程实现题，无对应的 LeetCode 原题。练习要求（实现投影、分头、注意力、合头及输出投影）取自原题面；为免依赖第三方库，使用纯 Python 实现单序列 [T, d_model] 版本。","updatedAt":"2026-12-29T05:42:05.000Z"}

## 题目信息

- **题目 ID**：`q-coding-multi-head-attention`
- **对应原题**：无，Transformer 核心模块手写题
- **考点**：多头拆分、矩阵运算
- **优先级**：S · ★
- **练习要求**：实现投影、分头、注意力、合头及输出投影。
- **相关资料**：[参考实现（含练习及测试）](https://github.com/ombharatiya/AI-Engineer-Interview-Questions/blob/main/12-coding-challenges/01_attention.py)

### 题目描述

实现一个 `MultiHeadAttention` 类：

- 初始化传入 `d_model`（模型维度）和 `num_heads`（头数），要求 `d_model % num_heads == 0`，否则抛 `ValueError`；内部初始化四组投影权重 $W_Q, W_K, W_V, W_O$（形状均为 `[d_model, d_model]`）及对应偏置；
- `forward(x, causal=False)` 接收单条序列 `x`（形状 `[T, d_model]`，`T` 为序列长度），依次完成**线性投影 → 分头 → 各头缩放点积注意力（支持因果掩码）→ 合头 → 输出投影**，返回 `(output, attn_weights)`：`output` 形状为 `[T, d_model]`，`attn_weights` 是长度为 `num_heads` 的列表，每项是一个 `[T, T]` 注意力权重矩阵。

## 题目分析

### 1. 为什么要拆成多头，而不是一个大头

单头注意力里，所有位置共享同一组 $W_Q, W_K$ 算出的相似度——一旦某个 Query 跟多个不同语义的 Key 都有关系（比如既要看紧邻的修饰词，又要看句首的主语），单头的权重分布只能折中成一个平均分布。

多头机制把 `d_model` 维向量切给 `H` 个头，每个头只用 $d_k = d_{\text{model}} / H$ 维的子空间独立算注意力：**头 1 可以关注局部语法搭配，头 2 可以关注长距离指代关系**。各头各看各的「小房间」，最后把大家的观察结果拼起来，再通过 $W_O$ 做一次信息混合。

### 2. 五步数据形状流转（记熟这条链就不会写乱）

以 `d_model = 8`、`num_heads = 2`（所以 `head_dim = d_k = 4`）、序列长度 `T` 为例：

```
x: [T, 8]
  │  ① 乘 W_Q, W_K, W_V（各 [8, 8]）+ bias
  ▼
Q, K, V: 各 [T, 8]
  │  ② 按列切块：第 0 头取第 0..3 列，第 1 头取第 4..7 列
  ▼
Q_h, K_h, V_h: 每个头各 [T, 4]（共 2 个头）
  │  ③ 各头独立做 Softmax(Q_h · K_hᵀ / √4) · V_h
  ▼
out_h: 每个头各 [T, 4]
  │  ④ 按列拼回去（concat）：把 2 个头的结果首尾相接
  ▼
merged: [T, 8]
  │  ⑤ 乘 W_O（[8, 8]）+ b_o，混合各头信息
  ▼
output: [T, 8]
```

### 3. 手写最绕的一步：「按列切」等价于「reshape 后转置」

用 PyTorch 写经典分头是 `q.view(T, num_heads, head_dim).transpose(0, 1)`（变成 `[num_heads, T, head_dim]`），很多人不理解为什么按列切 `[h*dk : (h+1)*dk]` 就对。

其实 `view(T, H, dk)` 只是把每一行长度为 `d_model` 的向量按顺序每 `dk` 个数分成一组：前 `dk` 个数给第 0 个头，接下来 `dk` 个数给第 1 个头……这在二维矩阵上看，**恰好就是取第 `0..dk-1` 列给第 0 个头、第 `dk..2dk-1` 列给第 1 个头**！用纯 Python 的列表切片 `row[start:end]` 天然就是「reshape + transpose」的结果，还省掉了容易写反的高维 transpose 下标。

合头时则是反向操作：把第 `i` 行在各个头里的结果依次排成一条长度为 `d_model` 的列表，正好等价于 PyTorch 的 `transpose(0, 1).contiguous().view(T, d_model)`。

![以 d_model=8 num_heads=2 head_dim=4 为例展示输入矩阵经线性投影成 Q/K/V，按前 4 列和后 4 列切分成两个头分别做注意力，再按列拼回 8 列并乘 W_O 输出投影的完整数据流](/media/q-coding-multi-head-attention.svg)

图 1　多头注意力的矩阵形状变化：按列切头与合头，避开高维 transpose 下标错误。

## 参考回答

```python
import math
import random


def _matmul(a, b):
    cols = list(zip(*b))
    return [[sum(x * y for x, y in zip(row, col)) for col in cols] for row in a]


def _linear(x, w, b):
    # x: [T, in_dim]，w: [in_dim, out_dim]，b: [out_dim]
    out = _matmul(x, w)
    return [[v + bias for v, bias in zip(row, b)] for row in out]


def _attention_1head(q, k, v, causal=False):
    # 单个头的输入 q, k: [T, dk]，v: [T, dk]，返回 (out [T, dk], probs [T, T])
    dk = len(q[0])
    scale = math.sqrt(dk)
    t = len(q)
    all_probs = []
    out = []

    for i in range(t):
        scores = []
        for j in range(t):
            if causal and j > i:
                scores.append(float("-inf"))
            else:
                # q[i] 与 k[j] 分别是 Q、K 的第 i、j 行，长度都是 dk
                dot = sum(x * y for x, y in zip(q[i], k[j]))
                scores.append(dot / scale)
        m = max(scores)
        exps = [math.exp(s - m) for s in scores]
        ssum = sum(exps)
        probs = [e / ssum for e in exps]
        all_probs.append(probs)
        out.append([sum(p * v[j][d] for j, p in enumerate(probs)) for d in range(dk)])

    return out, all_probs


class MultiHeadAttention:
    # 单条序列输入 x: [T, d_model]；forward 返回 (output [T, d_model], weights_list)
    def __init__(self, d_model, num_heads, seed=42):
        if num_heads <= 0 or d_model % num_heads != 0:
            raise ValueError(f"d_model={d_model} 必须能被正整数 num_heads={num_heads} 整除")
        self.d_model = d_model
        self.num_heads = num_heads
        self.head_dim = d_model // num_heads

        # 用独立 rng 实例初始化，不污染全局随机数种子
        rng = random.Random(seed)
        limit = 1.0 / math.sqrt(d_model)

        def init_w():
            return [[rng.uniform(-limit, limit) for _ in range(d_model)] for _ in range(d_model)]

        self.w_q, self.w_k, self.w_v, self.w_o = init_w(), init_w(), init_w(), init_w()
        self.b_q = [0.0] * d_model
        self.b_k = [0.0] * d_model
        self.b_v = [0.0] * d_model
        self.b_o = [0.0] * d_model

    def forward(self, x, causal=False):
        if not x or any(len(row) != self.d_model for row in x):
            raise ValueError(f"输入 x 应为非空 [T, {self.d_model}] 矩阵")

        # 1. 线性投影：[T, d_model] -> 各 [T, d_model]
        q = _linear(x, self.w_q, self.b_q)
        k = _linear(x, self.w_k, self.b_k)
        v = _linear(x, self.w_v, self.b_v)

        # 2. 按列分头 + 3. 各头注意力
        head_outs = []
        all_weights = []
        dk = self.head_dim
        for h in range(self.num_heads):
            start, end = h * dk, (h + 1) * dk
            qh = [row[start:end] for row in q]
            kh = [row[start:end] for row in k]
            vh = [row[start:end] for row in v]
            out_h, prob_h = _attention_1head(qh, kh, vh, causal=causal)
            head_outs.append(out_h)
            all_weights.append(prob_h)

        # 4. 合头：对第 i 行，把各头的 dk 维结果按头序首尾相接，回到 [T, d_model]
        merged = [
            [val for h_out in head_outs for val in h_out[i]]
            for i in range(len(x))
        ]

        # 5. 输出投影：混合各头信息，保持输出形状 [T, d_model]
        output = _linear(merged, self.w_o, self.b_o)
        return output, all_weights


if __name__ == "__main__":
    mha = MultiHeadAttention(d_model=8, num_heads=2)
    x = [[float((i + j) % 5) / 5.0 for j in range(8)] for i in range(4)]
    out, weights = mha.forward(x, causal=True)
    print("输入形状:", len(x), "x", len(x[0]))
    print("输出形状:", len(out), "x", len(out[0]))
    print("头数与每头权重形状:", len(weights), "个", len(weights[0]), "x", len(weights[0][0]))
    print("因果掩码检查（头0第0行）:", [round(v, 4) for v in weights[0][0]])
```

几个说明：

- **为什么 `forward` 返回权重列表**：写题和调试时，返回 `[num_heads, T, T]` 的权重能立刻验证「每行和是不是 1」「上三角是不是 0」「不同头的关注位置是不是不同」。工程里 `nn.MultiheadAttention` 也有 `need_weights` 参数干同样的事。
- **偏置设为 0 可训练参数**：投影偏置初始化为 0 最简单稳妥（也可以像权重一样随机初始化，不影响算法结构）。PyTorch 的 `bias=True` 也是四组线性层各带一个 bias。
- **想支持 batch 维度 `[B, T, d_model]` 怎么扩**：最省事的写法是在外层 `return zip(*[self.forward(seq, causal) for seq in x])`，每个 batch 独立算；笔试里写清楚「输入为单序列 `[T, d_model]`」即可，不为 4D transpose 徒增出错面。

## 复杂度分析

设序列长度 $T$，模型维度 $D = d_{\text{model}}$，头数 $H$，每头维度 $d_k = D/H$。

| 步骤 | 时间复杂度 | 空间复杂度（激活值，不含权重） | 依据 |
| --- | --- | --- | --- |
| 四组线性投影 $W_Q, W_K, W_V, W_O$ | $O(4 T D^2)$ | $O(4 T D)$（峰值同时驻留 Q、K、V 约 $O(3TD)$） | 每个矩阵乘法是 `[T, D] @ [D, D]`，共 4 次 |
| 分头切片 | $O(T D)$ | $O(T D)$ | 把 $T \times D$ 个元素拷进各头子矩阵 |
| 各头缩放点积注意力（共 $H$ 个头） | $O(H \cdot 2 T^2 d_k) = O(2 T^2 D)$ | $O(H \cdot T^2) = O(T^2 H)$ 存权重（若不为返回而保留，算完即弃可降到 $O(T^2)$ 单头工作缓冲） | $H$ 个头各算 `[T, dk] @ [dk, T]` 和 `[T, T] @ [T, dk]`，$H \cdot d_k = D$ |
| 合头拼接 | $O(T D)$ | $O(T D)$ | 拷贝 $T \times D$ 个元素 |

**总时间复杂度 $O(T D^2 + T^2 D)$**：短序列时投影的 $O(T D^2)$ 主导，长序列时注意力的 $O(T^2 D)$ 主导（平方项膨胀）。
**参数量（含偏置）**：$4D^2 + 4D$（不含偏置为 $4D^2$）——**与头数 $H$ 无关**，因为 $H$ 个头共享 $D \times D$ 的总投影矩阵尺寸，只是内部切分方式不同。

## 关键知识点与面试追问

### 1. 多头注意力和多个独立小注意力层有什么区别？

- **参数与维度匹配**：把 $D$ 维切给 $H$ 个头后，每个头的维度只有 $D/H$（计算量被分摊，总参数量仍是 $4D^2$）。如果给每个头都独立配一套 $D \times D$ 的完整权重，参数量和计算量会直接膨胀 $H$ 倍。
- **输出汇合**：多头在最后有 $W_O$ 把各头结果线性组合到一起，各头之间能通过 $W_O$ 交换特征；互不连接的单层独立小模块没有这一步跨子空间融合（或者只在网络下一层隐式混合）。

### 2. 什么是 MQA 和 GQA？为什么推理时要把它们替换成 GQA？

- **MHA（Multi-Head Attention）**：$Q, K, V$ 都有 $H$ 个头（`H` 份 KV Cache）。
- **MQA（Multi-Query Attention）**：$Q$ 仍有 $H$ 个头，但 $K, V$ 所有头**共享 1 组**（KV Cache 缩小到原来的 $1/H$）。
- **GQA（Grouped-Query Attention）**：折中方案，把 $H$ 个 Query 头分成 $G$ 组，每组共享一组 $K, V$（KV Cache 缩小到 $G/H$）。例如 Llama 系列用 GQA 大幅减少长上下文推理时的 KV Cache 显存占用和读取带宽。

详细对比与 KV Cache 显存估算公式见 [MHA、GQA、MQA 区别](#/doc/q-llm-kv-heads-memory)。

### 3. 注意力头数越多越好吗？

不一定。头数太多时，每个头的维度 $d_k = D / H$ 会被切得很小（比如 $d_k = 4$），点积表达相似度的容量变弱、难以学到有区分度的语义关联；同时头数增加也不改变总计算量 $O(TD^2 + T^2D)$，但会带来更多的 kernel launch / 内存访问碎片化开销。实践中常用 `head_dim = 64` 或 `128` 作为基准（如 `d_model = 1024` 配 16 个头，`head_dim = 64`）。

### 4. 如果要把这个类改成支持 causal mask 的自注意力层并串接残差与 LayerNorm，一个标准 Transformer Block 长什么样？

现代大模型普遍采用 **Pre-LN** 结构：

```
x = x + MultiHeadAttention(LayerNorm(x), causal=True)   # 注意力子层 + 残差
x = x + FFN(LayerNorm(x))                               # 前馈子层 + 残差
```

也就是先归一化再进子层、子层输出加回原输入 `x`。而原始 2017 年 Transformer 论文用的是 **Post-LN**（`x = LayerNorm(x + Sublayer(x))`）。Pre-LN 深层堆叠时梯度更稳，训练初期不需要很小心翼翼地暖启动学习率，LayerNorm 细节见 [LayerNorm 与 RMSNorm](#/doc/q-coding-layernorm-rmsnorm)。

**参考资料**：[Self-Attention 与 Multi-Head Attention 计算过程](#/doc/q-llm-attention)、[Scaled Dot-Product Attention](#/doc/q-coding-scaled-dot-product-attention)、[MHA/GQA/MQA 与 KV Cache](#/doc/q-llm-kv-heads-memory)。
