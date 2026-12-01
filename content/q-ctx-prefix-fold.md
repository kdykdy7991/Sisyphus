{"id": "q-ctx-prefix-fold", "title": "Folding 会不会破坏 Prefix Cache？你怎么权衡？", "type": "question", "category": "项目答辩", "date": "2026-12-01", "summary": "考察压缩与前缀缓存的相互影响的工程权衡。", "tags": ["Prefix Cache", "Folding", "技术权衡"], "related": ["cache", "ctx-compaction", "q-ctx-folding", "q-ctx-async"], "track": "agent-context", "trackOrder": 10, "stage": "技术选型", "status": "initial", "project": "router-agent", "source": "阶段二 POC 文章 D-INFER-02、既有题 Q120", "factStatus": "既有资料项目口径/待核实", "followups": ["q-ctx-async"]}

## 参考回答

会有影响，而且影响方向是可以分析的。缓存命中依赖从序列开头匹配相同 token 前缀，压缩如果改写了靠前的内容，后面原本相同的内容也会失去命中；越早改写，影响范围越大。

我自己的取舍是三条。第一，**能局部就不全量**：只对已完成或过时的轨迹做折叠，尽量不动系统提示词、工具定义和当前任务目标这些稳定前缀。第二，**不为缓存牺牲上下文质量**：如果为了保命中而把过时历史一直留着，上下文膨胀带来的 prefill 和干扰可能比缓存收益更大。第三，**联合评测**：同一批任务上比较平均输入 token、缓存命中量、首 token 延迟和任务成功率，而不是单独优化某一项。

要说清一个边界：局部 Folding 的目标是“尽量保护稳定前缀”，不是零损失保证。压缩后缓存命中下降多少，必须实测，不能靠推断。既有整理稿中的一次缓存实验记录是特定条件下的观测，不代表生产平均，也不等于 Folding 带来的收益。

## 证据边界

项目机制与实验数字来自既有整理稿，属待核实口径。此处不声称已验证缓存与压缩的联合收益。
