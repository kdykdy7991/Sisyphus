{"id": "q-cache", "title": "KV Cache 和 Prefix Cache 分别缩短哪些推理阶段？", "type": "question", "category": "推理与部署", "date": "2026-12-01", "summary": "用预填充与解码解释两种缓存的作用层次与命中条件。", "tags": ["KV Cache", "Prefix Cache", "TTFT"], "related": ["cache", "q-ctx-prefix-fold", "q-cache-ttft"], "track": "agent-context", "trackOrder": 9, "stage": "核心原理", "status": "initial", "project": "none", "source": "既有题 q-cache；阶段二 POC 文章 D-INFER-01/02", "factStatus": "通用原理", "followups": ["q-cache-ttft"]}

## 参考回答

这两种缓存不在同一层。

普通 KV Cache 作用于**单请求的自回归解码**。因果注意力下历史位置的 K、V 不再变化，缓存起来后每生成一个新 token 就不用重算历史表示；每一步的新位置必须用**自己的 Q** 去和历史 K 匹配，所以 Q 不缓存。它主要省的是逐步解码的重复计算，代价是显存占用随并发和序列长度增长。

Prefix Cache 作用于**跨请求的输入预填充**。多个请求如果模型配置兼容、token 前缀完全一致，引擎可以跳过命中前缀的 Prefill，直接复用对应的 KV 块。它减少的是首 token 之前的计算，不减少上下文长度，也不能替代压缩。命中要求精确前缀，不是“意思相近”；在稳定系统提示词前插入时间戳，会让后续大量块失效。

所以判断性能问题时我会分开测：首 token 延迟看 Prefill 与缓存命中，后续 token 间隔看解码。输入很短、输出很长时，总耗时可能主要在解码，单看端到端延迟会误判收益。

## 证据边界

通用机制题。资料中的单次实验命中率属于特定实验口径，不作为生产平均值；本回答未引用任何项目数字。
