{"id":"q-cache","title":"KV Cache 与 Prefix Cache 的工作原理是什么？为什么只缓存 K 和 V？","type":"question","category":"模型推理与部署","date":"2026-12-01","summary":"第十一批面经整理：KV Cache 与 Prefix Cache 的工作原理是什么？为什么只缓存 K 和 V？","tags":["KV Cache","Prefix Cache","TTFT"],"related":["cache","q-ctx-prefix-fold","q-agent-scaling-bottleneck"],"stage":"核心原理","status":"initial","source":"既有题 q-cache；阶段二 POC 文章 D-INFER-01/02；用户提供的第十一批面经审核稿","factStatus":"通用原理","updatedAt":"2026-12-07T02:29:43.237Z"}

## 参考回答
键值缓存（KV Cache）保存自回归模型每个注意力层里历史 Token 的键（Key，K）和值（Value，V）。在因果注意力下，追加新 token 不会改变历史位置的 K、V；新 token 只需要生成自己的 Q、K、V，并用当前 Q 查询所有历史 K、V。因此不需要重复计算历史 token 的各层投影，也不需要保存历史 Q 来服务未来 token。普通 KV Cache 主要减少逐步 decode 的重复计算；Prefill 会建立初始缓存。

Prefix Cache 则让具有相同 token 前缀的不同请求复用已计算的 KV 块，主要减少后续请求的 prefill。它不是对输出答案的缓存，解码成本仍然存在，首 Token 延迟（TTFT）还可能包括排队和其余输入的预填充。

## 深入理解
### 3.1 为什么缓存 K、V 而不是 Q
在单个注意力头中，隐藏向量 $h_t$ 分别投影为查询、键和值。

$$
\begin{aligned}
q_t &= h_t W_Q \\
k_t &= h_t W_K \\
v_t &= h_t W_V
\end{aligned}
$$

$$o_t=\mathrm{softmax}(q_t K_{1:t}^{\top}/\sqrt{d_h}) V_{1:t}$$

新 token 的输出只依赖当前查询和所有可见的 K/V，旧 q_i 只用于计算旧位置输出。每层按当前位置追加 K/V。若采用 RoPE，要保持位置、模型权重、输入和 attention 语义一致；不能把其他位置或模型的缓存直接拼接。对于标准全注意力 causal decoder，缓存把每次完整历史重算的 attention 成本从约 O(t²d) 降为单步 O(td)，而不是 O(1)；每步还要经过 MLP、投影等层。

![新查询读取历史 KV](/media/batch11-kv-attention.svg)

```python
# 单 attention 层示意；忽略 batch 变长、位置编码及 GQA 广播
q, k, v = project(h_new)
q, k = apply_rope(q, k, pos)
K = append(cache.K, k)
V = append(cache.V, v)
o = softmax(q @ K.transpose(-1,-2) / sqrt(head_dim)) @ V
cache.K, cache.V = K, V
```
真实引擎通过块管理或预分配避免每步 concat 复制整个缓存。形状示例 `[batch, kv_heads, seq_len, head_dim]`；每层 K 和 V 各一份。GQA 让多个 Q head 共享较少的 KV heads，减少存储；MHA、GQA、MLA、混合 attention 等结构不能使用同一个实际估算公式。

### 3.2 Prefill 与跨请求 Prefix Cache
![跨请求 KV 块复用](/media/batch11-prefix-blocks.svg)
请求 A：系统指令+历史 A+B+当前输入 X；请求 B：系统指令+历史 A+B+新输入 Y。若前缀 token 和缓存身份一致，可复用共享块，计算剩余后缀及生成步骤。典型块缓存的身份包括父块哈希、当前块 token 以及必要的额外身份（例如多模态或隔离 salt）。不同模型版本、适配器或租户隔离配置不能随意混用。块大小与精确缓存实现因引擎和模型而异；前缀改写后的后续块一般不能直接复用旧 KV。

### 3.3 显存公式和 TTFT
普通 attention 每个序列的 KV 数据载荷：

$$M=2\,L\,H_{KV}\,d_h\,T\,s$$

例：32 层、8 KV heads、head dim=128、FP16 每值 2 字节，单个 Token 的数据载荷可代入上式计算。

$$
2\times 32\times 8\times 128\times 2\ \mathrm{B}=128\ \mathrm{KiB}
$$

32k Token 占 4 GiB，改用 FP8 后的数据载荷约为 2 GiB。实际有 scales、块尾浪费、工作区和共享等因素。FP8 不保证 TTFT 或 TPOT 变快，需核验量化 attention kernel 与精度。

缓存命中仍可能慢，因为请求排队、剩余后缀 prefill、attention 仍读取前缀 K/V、网络和 tokenizer、首 token 计算等没有消失。即便几乎全命中，某些引擎仍需计算最后 token 以得到 logits。比较实际 cached tokens/eligible input tokens、冷暖 TTFT、排队时间及总任务成本，不用单一命中率判断。

## 项目实践
目前配置 FP8 KV Cache、262144 最大序列长度与 4 活跃序列上限；已记录的一组两次 6705 token 请求中，共命中 4800/13410（35.79%），只代表这组测试口径，不推导其他任务或缓存压缩收益。与 [q-ctx-prefix-fold](#/doc/q-ctx-prefix-fold) 配合复习上下文折叠改写位置。该模型的具体缓存字节数应读取 checkpoint config 和引擎日志，不能套用上述示例层数。

## 可能追问
- 为什么训练不普遍使用生成 KV Cache？训练通常整段并行计算并需要反向传播；逐 token cache 不是常规训练优化。
- 缓存完整上下文能否无限增长？显存与每步 attention 读取成本仍增长，受模型与引擎长度、块容量限制。
- 为什么共享相同文本后缀不够？该后缀隐藏状态依赖此前上下文和位置，不能只按文本相同复用。

## 参考来源
- [Hugging Face Cache Explanation](https://huggingface.co/docs/transformers/v4.57.0/cache_explanation)
- [vLLM Prefix Caching Design](https://docs.vllm.ai/en/latest/design/prefix_caching/)
- [vLLM Quantized KV Cache](https://docs.vllm.ai/en/stable/features/quantization/quantized_kvcache/)
