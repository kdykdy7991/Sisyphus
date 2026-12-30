{"id":"q-prefix-rewrite-miss","title":"为什么改写前缀会让后面的 Prefix Cache 失效？","type":"question","date":"2026-12-22","updatedAt":"2026-12-22T06:24:46.890Z","category":"模型推理与部署","stage":"核心原理","summary":"从因果注意力和 vLLM 块哈希两个层面解释后文相同为何仍需重新计算。","tags":["Harness","Prefix Cache","KV Cache"],"related":["record-company-b-1","q-context","q-cache","q-refold-evidence-safety","q-refold-batch-prefix"],"status":"verified","source":"某公司 B 一面第 13 题（17:27）及 vLLM Automatic Prefix Caching 设计文档","factStatus":"基于因果注意力和 vLLM 块缓存实现，业务例句为示意"}

## 参考回答

**因为缓存里存的是模型在特定前文下算出来的中间状态。后半句的字没变，它在不同前文里的计算结果也可能不一样。**

举个例子，第一次输入“设备 A **已**断电，请分析告警原因”，第二次把“已”换成“未”。后面都是“请分析告警原因”，但模型处理“告警”时，能看到前面不同的设备状态。即使两种写法的 Token 数相同，后续位置在深层网络里产生的 Key 和 Value 也可能不同。如果把旧缓存直接接上去，就可能把“已断电”的上下文带进“未断电”的判断。

vLLM 的做法是按块缓存 KV。每个完整块的缓存键既取决于本块的 Token，也取决于前一个块的哈希。中间某块变了，后面每一块依赖的父哈希就跟着变。所以对照旧请求，**通常只能复用第一个变化块之前连续相同的完整块。原来的缓存可能还在，只是新请求匹配不上它。**

### 能不能画一下，为什么连没改的 C 也要重算？

假设模型配置和缓存隔离条件相同，旧块还在缓存里。下图的每个字母代表一个对齐的完整 Token 块，`S` 是稳定的开头。

![仅追加 D 可复用 S、A、B、C，中间把 B 改成 b 后只能复用 S、A](/media/batch07-prefix-blocks.svg)

| 请求 | 输入块 | 相对原请求可复用的块 |
|---|---|---|
| 原请求 | `S A B C` | 首次计算，保存各块 KV |
| 只追加 | `S A B C D` | `S A B C`，因为后加的 D 不会影响前面的位置 |
| 中间改写 | `S A b C D` | `S A`，从 b 开始与旧前缀分叉 |

用简化的缓存键表示，旧 C 的键是 `hash(旧 B 的哈希, C 的 Token)`，新 C 的键是 `hash(新 b 的哈希, C 的 Token)`。第二个参数完全一样，第一个参数已经不同。实际实现还会纳入 LoRA、多模态输入或缓存隔离盐等信息。

### 如果面试官追问“这只是哈希设计导致的吗？”

根本原因在模型计算。因果注意力允许当前位置读取此前的位置，所以在末尾追加 D 时，旧位置看不到未来的 D，原有计算仍然成立。改写较早的 B 时，后续 C 能看到不同的前文，前面各层的输出可能改变，再传到更深层的 K、V。父哈希把这种依赖编码进了缓存键，避免把不同前文下的结果混用。

因此在 Harness 里，我们尽量把稳定的系统提示和工具定义放在前面，历史卡片生成后保持原样，把新增证据追加到后面。这样能保留更长的公共前缀。

## 延伸阅读

[vLLM 官方 Automatic Prefix Caching 设计说明](https://docs.vllm.ai/en/latest/design/prefix_caching/) · [KV Cache 与 Prefix Cache 基础](#/doc/q-cache) · [某公司 B 一面第 13 题](#/doc/record-company-b-1)
