{"id":"q-kev-parallel-decision","title":"Kev 如何共享 State 并隔离多个问题？为什么决策推理可能更快？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-kev-parallel-decision.md","summary":"分支 Mask、混合架构、缓存与性能。","tags":["Jev专题","领域决策模型"],"related":["k-jev-decision-model"],"stage":"性能影响","status":"initial"}

## 考察点

分支 Mask、混合架构、缓存与性能。

## 参考回答

我会区分两个方面。第一，它用指针头（Pointer Head） 直接读出候选分数，没有通常的逐 Token 文本生成循环。第二，同一 State 的多个独立问题可以共享前缀处理，但要防止问题之间串扰。

在早期纯注意力主干网络（Attention Backbone） 中，Kev 使用分支因果掩码（Mask），让各问题只看 State 和自己。Qwen3.5/3.8 存在递归层，Attention Mask 不能隔离所有层，所以当前实现用独立问题行并复用 State 前缀状态。服务可以批量处理多个分支，避免重复做前缀预填充（prefill）。

## 深入追问

**追问：为什么不是问题越多也没有额外成本？**

每个问题的指令、候选与输出仍需计算。长输入、Token 预算、缓存复制、并发排队、传输都会影响实际延迟；共享前缀不是免费计算。

**追问：如何证明比通用大语言模型（LLM）快？**

在相同任务、输入证据、硬件和服务口径下记录冷启动、首次请求、缓存命中、并发吞吐与第 50、95 百分位延迟（p50、p95）。不能将端到端批处理加速归因于单模型，也不能把公开演示当作本项目实测。

## 关联知识

[《Jev 与领域决策模型》](#/doc/k-jev-decision-model)，第 2 节。
