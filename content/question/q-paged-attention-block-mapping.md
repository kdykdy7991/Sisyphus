{"id":"q-paged-attention-block-mapping","title":"PagedAttention 解决什么问题？逻辑块与物理块如何映射？Block 大小如何选择？","type":"question","category":"模型推理与部署","date":"2026-12-24","summary":"整理 PagedAttention 借鉴操作系统分页管理解决 KV Cache 显存碎片、预分配浪费与动态增长问题，给出 Block Table 逻辑块到物理块的映射机制、6 逻辑块 / 8 物理块 / 每块 4 Token 槽位与固定映射的交互演示规格，以及 Block 大小在显存利用率与计算效率间的权衡和常见追问。","tags":["PagedAttention","Block Table","逻辑块","物理块","显存碎片","Prefix Cache","vLLM"],"related":["q-llm-flash-paged-attention","q-inference-flash-vs-paged","q-kv-cache-memory-formula","q-cache","q-llm-vllm-scheduler","q-llm-inference-sizing","k-llm-inference-deployment"],"stage":"性能影响","status":"initial","source":"用户搜集整理的他人面经问答（2026-12-24）","factStatus":"外部面经整理稿，不是本人面试记录；映射顺序 L0→P5、L1→P1、L2→P7、L3→P3、L4→P0、L5→P6 与 Block 大小 16/32 均为教学示例，不代表某一具体引擎的实现参数；结论为通用技术口径。","updatedAt":"2026-12-24T09:41:36.000Z"}

## 考察意图

这是推理引擎内存管理的高频题。面试官想看候选人能否讲清三件事：一是「为什么连续预分配会浪费显存」（生成长度未知、预留与碎片）；二是能否说出分页方案的核心数据结构——每个请求维护 Block Table 做逻辑块到物理块的映射，从而做到物理非连续、按需分配，并顺势引出 Prefix Cache 共享的基础；三是能否把 Block 大小当成工程权衡题，而不是死记一个数值（内部碎片与块表/调度/GPU Kernel 效率之间的取舍）。两个常见追问分别考「PagedAttention 是否改变单 Token 缓存大小」和「是否完全消除碎片」，用于识别把分页管理和 GQA/量化混为一谈、或把内部碎片也误认为被消除的候选人。

## 参考回答

PagedAttention 借鉴操作系统的分页内存管理机制，主要解决 KV Cache 的显存碎片、预分配浪费和动态增长问题。

传统连续内存分配方式通常需要为每个请求预留连续的 KV Cache 空间，但请求的实际生成长度难以提前确定，容易造成显存浪费和碎片化。

PagedAttention 将 KV Cache 划分为固定大小的 Block，每个 Block 可以存储一定数量 Token 的 K、V。

每个请求维护一张 Block Table，将逻辑 Block 映射到 GPU 显存池中的物理 Block。随着序列增长，系统按需分配新的物理 Block，无需保证物理地址连续。

这种机制可以提高显存利用率，支持更多并发请求，并为 Prefix Cache 等缓存共享机制提供基础。

### 逻辑块与物理块映射

当前序列长度 9 Token，Block Table：L0 → P5 | L1 → P1 | L2 → P7，已分配 Block 3，已用 Token 槽位 9，内部空闲槽位 3。

拖动滑块模拟序列增长，观察 Block 按需分配以及逻辑地址到物理地址的映射。

| 交互规格 | 默认值 | 说明 |
| --- | --- | --- |
| 逻辑 Block 数 | 6 | L0～L5，按序列顺序逻辑连续 |
| GPU 物理 Block 数 | 8 | P0～P7，显存池中物理离散 |
| 每 Block Token 槽位 | 4 | 固定大小 |
| 序列长度滑块 | 9 Token | 范围 1～24 Token |
| 逻辑→物理映射 | L0→P5、L1→P1、L2→P7、L3→P3、L4→P0、L5→P6 | 固定映射，突出物理离散 |
| 实时输出 | Block Table、已分配 Block 数、已用槽位、内部空闲槽位 | 蓝色为已分配 Block，浅灰为空闲空间 |

### Block 大小如何选择？

Block 大小主要是在显存利用率与计算效率之间进行权衡。

| 对比维度 | 较小 Block | 较大 Block |
| --- | --- | --- |
| 内部碎片 | 较少 | 较多 |
| 分配粒度 | 更精细 | 更粗 |
| Block Table 大小 | 较大 | 较小 |
| 调度管理开销 | 较高 | 较低 |
| Prefix Cache 共享粒度 | 更精细 | 更粗 |
| GPU Kernel 效率 | 可能较低 | 可能较高 |

例如，Block 大小为 16 Token 时，一条 33 Token 的序列需要分配 3 个 Block，共 48 个槽位，剩余 15 个空闲槽位。

工程上常见的 Block 大小有 16、32 Token，具体需要结合推理框架、GPU Kernel 和请求长度分布进行选择。

### 常见追问

1. **PagedAttention 能降低单个 Token 的 KV Cache 大小吗？**

不能。它优化的是 KV Cache 的分配、管理和共享方式。降低单个 Token 的缓存大小需要使用 GQA、MQA、MLA 或 KV Cache 量化等技术。

2. **PagedAttention 会完全消除显存碎片吗？**

不会。固定大小的 Block 可以避免 KV Cache 池内因不同大小的连续内存分配而产生的外部碎片，但序列最后一个未写满的 Block 仍然存在内部碎片。

## 深入理解

### 三类显存浪费与分页方案各自的作用

| 问题 | 连续预分配的成因 | PagedAttention 的作用 |
| --- | --- | --- |
| 预分配浪费 | 生成长度未知，只能按最大上下文一次性预留连续空间，实际用不完 | 按需分配 Block，用多少分多少 |
| 外部碎片 | 不同请求申请/释放不同大小的连续块，中间留下无法复用的空洞 | 固定大小 Block + 统一显存池，消除池内外部碎片 |
| 内部碎片 | 序列长度不是 Block 大小的整数倍，最后一个 Block 写不满 | 只能减小而不能消除（调小 Block 可降低，但增加块表与调度开销） |

把这张表与两个常见追问对照，就能避免两类常见混答：一是把「省显存」笼统说成「每 Token 缓存变小」（单 Token 占用由 $2LH_{kv}D_hS$ 决定，见 [KV Cache 显存如何计算？公式与实例计算。](#/doc/q-kv-cache-memory-formula)）；二是说「彻底消除碎片」（只消除了外部碎片，内部碎片仍在）。

### 逻辑连续、物理离散与 Block Table

逻辑块 L0、L1、L2 在序列视角上首尾相接，但通过 Block Table 可以落到显存池中任意空闲物理块（示例中为 P5、P1、P7）。这带来两个直接收益：

1. **按需增长**：写满当前 Block 的 4 个槽位后，才向 Block Table 追加一条映射并分配下一个物理块，无需为未来长度预留连续地址。
2. **共享基础**：不同请求若共享相同前缀（如同一 System Prompt），其对应逻辑块可以映射到同一批物理块，配合引用计数实现 Prefix Cache；这也是分页机制相对连续分配的重要扩展，详见 [KV Cache 与 Prefix Cache 的工作原理是什么？为什么只缓存 K 和 V？](#/doc/q-cache)。

示例中 9 Token 占 3 个物理块（$4+4+1$），第 3 块只用了 1 个槽位、留 3 个内部空闲槽位，正好对应「内部碎片仍存在」这一追问。

### Block 大小的两难与工程取值

Block 大小 $B_{tok}$ 把两类相反的开销绑在一起：

- **调小**：最后一个 Block 的平均内部碎片约为 $B_{tok}/2$ 槽位，浪费更少、Prefix Cache 共享更细；但同样长度的序列需要更多 Block，Block Table 更大、调度与地址翻译开销更高，单个 Block 内的 Token 数过少也不利于 GPU Kernel 批量访存。
- **调大**：块表小、管理轻、Kernel 效率更好；但内部碎片与共享粒度变粗。

33 Token / Block 大小 16 的算例说明这一点：$\lceil 33/16\rceil=3$ 个 Block、48 个槽位、15 个空闲槽位。工程上 16、32 是常见折中，需结合推理框架实现、GPU Kernel 与请求长度分布实测选择，而不是越大或越小越好。PagedAttention 与 FlashAttention 的分工区别见 [FlashAttention 和 PagedAttention 有什么区别？两者能一起用吗？](#/doc/q-llm-flash-paged-attention)，它在 vLLM 高并发调度中的角色见 [介绍一下 vLLM，它如何处理高并发和长上下文请求？](#/doc/q-llm-vllm-scheduler)。

## 证据边界

本条为他人面经问答的整理稿，不是本人面试记录。分页机制、Block Table 映射与 Block 大小权衡均为通用技术口径。交互演示中的「6 个逻辑块 / 8 个物理块 / 每块 4 槽位」与固定映射 L0→P5、L1→P1、L2→P7、L3→P3、L4→P0、L5→P6，以及「Block 大小 16、32」为教学示例，用于说明逻辑连续、物理离散与按需分配，不代表某一具体推理引擎的实现参数；实际 Block 大小、显存池组织与 Prefix Cache 共享策略以对应框架源码与文档为准。
