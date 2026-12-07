{"id":"q-llm-speculative-decoding","title":"Speculative Decoding 是怎样加速推理的？MTP 和它是什么关系？","type":"question","related":["k-llm-inference-deployment"],"category":"大语言模型原理","date":"2026-12-07","updatedAt":"2026-12-07T07:09:34.699Z","source":"《大语言模型专题_完整接入包》 · q-llm-speculative-decoding.md","summary":"解释候选预测、验证、接受与回滚以及实际加速条件。","tags":["大语言模型"],"stage":"核心原理","status":"initial"}

## 考察点

解释候选预测、验证、接受与回滚以及实际加速条件。

## 参考回答

普通 decode 每步只能依赖前一个 token。推测解码先由较轻量的 draft 模型或预测模块给出几个候选，再由目标模型并行验证，尽量一次 target 前向提交多个 token。MTP 是预测多个未来 token 的训练/模型能力，可以用来提供候选，但不等于保证每次都接受多个 token。

## 深入实现

Greedy 时 draft [A,B,C]，target 验证发现第二位置应为 D，则保留 A、提交 D，丢弃依赖 B 的后续候选。随机采样的经典算法以 min(1,p(x)/q(x)) 接受候选，拒绝后按正残差 max(0,p−q) 归一化采样，保持 target 分布；不是简单比较 argmax。引擎需撤销未接受候选的 KV 和解码状态。

## 追问

**为什么 speculative decoding 可能变慢？**

接受率低、draft 代价高、验证 kernel 不高效或 batch 已饱和，收益可能抵不过额外计算。

**开启后怎么验证效果？**

固定模型与输入负载，比较 target 迭代次数、接受 token 数、TTFT、TPOT、吞吐、显存及业务质量。

## 关联专题资料

[大模型推理机制与部署优化](#/doc/k-llm-inference-deployment)（第 7.1 节）。
