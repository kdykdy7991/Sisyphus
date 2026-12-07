{"id":"q-jev-lora-mechanism","title":"LoRA 是如何实现参数高效微调的？为什么可以节省显存？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-jev-lora-mechanism.md","summary":"低秩更新、梯度路径、部署合并。","tags":["Jev专题","微调"],"related":["k-jev-model-finetuning"],"stage":"核心原理","status":"initial"}

## 考察点

低秩更新、梯度路径、部署合并。

## 参考回答

低秩适配（LoRA，Low-Rank Adaptation）冻结原有权重，不是把原始权重做低秩分解，而是把需要学习的权重增量表示为两个小矩阵的乘积。这样反向传播只需要更新增量参数，不必为原权重保存梯度和优化器状态。训练结束后，普通浮点线性层还可以把增量合并回原权重，部署时不需要额外计算分支。

## 深入追问

**实现：** 原权重的大小为 $m\times n$，矩阵 $A$ 为 $r\times n$，矩阵 $B$ 为 $m\times r$。$r$ 是低秩维度，$\alpha$ 是缩放参数。权重更新和可训练参数量如下。

$$
\begin{aligned}
\Delta W &= \frac{\alpha}{r}BA \\
N_{\mathrm{train}} &= r(m+n)
\end{aligned}
$$

全参训练的参数量为 $mn$。将矩阵 $B$ 初始化为零，可使初始权重增量为零。

**追问：冻结底座是否不需要反向计算？** 不是，前面可训练模块仍需梯度经过冻结层，激活和临时张量仍占显存。

**追问：是否必然无推理开销？** 兼容权重合并后可消除额外支路；未合并、多 adapter、量化 backend 等情况不能一概而论。

## 关联资料

[大模型微调技术](#/doc/k-jev-model-finetuning)
