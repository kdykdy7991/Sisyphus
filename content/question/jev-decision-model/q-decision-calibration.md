{"id":"q-decision-calibration","title":"模型准确率已经不错，为什么还需要概率校准？Temperature Scaling 怎么做？","type":"question","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:29:43.101Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 面试问答/q-decision-calibration.md","summary":"准确率与校准、独立数据、部署。","tags":["Jev专题","领域决策模型"],"related":["k-jev-decision-model"],"stage":"核心原理","status":"initial"}

## 考察点

准确率与校准、独立数据、部署。

## 参考回答

准确率看第一候选是否正确，校准关注模型说自己有多大把握时实际有多可靠。例如一组置信度约 90% 的预测只有 70% 正确，就是过度自信。因为我的决策模型后面有拒判策略，所以仅看准确率不够。

温度缩放（Temperature Scaling）的做法是冻结模型，在独立校准集上拿到原始分数（logits），记作 $z$，用正数温度 $T$ 计算调整后的候选概率。

$$
p(T)=\operatorname{softmax}(z/T)
$$

在校准集上选择使负对数似然（NLL，Negative Log-Likelihood）最小的 $T$。温度大于 1 时分布更平坦，小于 1 时更尖锐。每题概率最高的候选保持不变。之后在独立测试集看 NLL、期望校准误差（ECE，Expected Calibration Error）、Brier 分数和可靠性曲线，并检查拒判策略。

## 深入追问

**追问：为什么不能直接用已有 confidence？**

先确认字段语义。Kev 的 Choice confidence 可能是对均匀基线做归一化的分布集中度，并不直接等于最大候选概率 $p_{\max}$。温度需绑定 checkpoint 和目标概率字段，已校准输出不能盲目再应用温度。

**追问：温度校准能提高准确率吗？**

对同一题的正温度缩放不改变候选排序，未拒判的 top-1 准确率不变。拒判后的接受准确率、覆盖率可能变化；多类别跨样本置信度排序也可能变化。

## 关联知识

[《Jev 与领域决策模型》](#/doc/k-jev-decision-model)，第 3 节。
