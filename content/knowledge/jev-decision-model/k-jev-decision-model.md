{"id":"k-jev-decision-model","title":"Jev 与领域决策模型","type":"knowledge","category":"领域决策模型","date":"2026-12-07","updatedAt":"2026-12-07T08:28:44.421Z","source":"《Jev 与领域决策模型》专题资料包（2026-12-07）· 专题资料/01_Jev与领域决策模型.md","summary":"从三类决策接口出发，对照 Jev 的产品定位和 Kev 的开源实现，梳理动态候选、概率校准及拒判。","tags":["Jev","Kev","领域决策模型","概率校准","拒判"],"related":["k-jev-model-finetuning","q-jev-system-one","q-kev-pointer-head","q-kev-parallel-decision","q-jev-rlcd","q-decision-calibration","q-decision-abstention","q-jev-agent-architecture","q-jev-finetune-dataset","q-jev-finetune-workflow","q-jev-finetune-evaluation","q-jev-posttraining-methods","q-jev-domain-project"],"factStatus":"产品描述、开源实现和项目方案分别标明出处。方案目标不作为实测结论。"}

## 导读

Jev 的意义不是让所有 Agent 改用一个更小的模型，而是将软件中的**局部语义判断**从开放式文本生成中分离出来：模型给出受约束的结果及概率，程序按照确定的规则组织决策，复杂分析仍交给通用大语言模型（LLM，Large Language Model）。Kev 是理解这条技术路线的一个开源实现，但不是 Jev 的内部架构复刻。

## 1. Jev 的设计思想与技术定位

### 1.1 为什么需要专门的决策模型

工单分流、意图识别、风险判定和工具筛选往往具有明确的结果空间。传统实现可以使用规则、领域分类器或通用 LLM。规则便宜且可解释，但难覆盖自然语言的表达变化；固定分类器需要重新设计类别空间或训练；通用 LLM 能处理灵活的任务描述，却可能需要生成、解析和校验输出。

2026 年 9 月 15 日，TypeSafe 发布 Jev，将其定位为 System One Model：针对软件自动化中的短决策优化，而不是与通用 LLM 竞争开放式推理能力。System One / System Two 借用了快思考与慢思考的比喻，并非两种严格的神经网络结构分类。[1]

| 方式 | 输出 | 适用范围 |
|---|---|---|
| 规则 | 确定的布尔值、计算结果 | 条件明确、可精确计算 |
| 固定类别分类器 | 固定类别分布 | 稳定、高频、有训练数据的任务 |
| Jev 类模型 | 运行时指定的结果空间与概率 | 高频且需要语义理解的局部判断 |
| 通用 LLM | 文本或结构化生成 | 开放推理、规划、解释、报告、复杂参数构造 |

### 1.2 三种核心决策类型

每次请求围绕 State（当前证据）和 Questions（待判断的问题）组织。Question 的 instructions 指定判断目标，criteria 定义选项或尺度。

| 类型 | 含义 | 示例 |
|---|---|---|
| Noul | 命题为真的概率，0～1 | 工单是否存在紧急业务影响？ |
| Choice | 从候选项中选出一项，并返回分布 | 账务、技术支持、其他 |
| Score | 在预先定义的有序等级上打分 | 0=无影响，1=轻微，2=严重，3=中断 |

Score 的 2.9 是尺度上的分数，不等于 96.7% 的正确率；Choice 的最大选项概率也不一定等于 软件开发工具包（SDK，Software Development Kit）中额外定义的 confidence 字段。Noul 的 0.02 可以表示模型非常倾向于否，并非模型很不自信。

![三种决策接口的输出语义](/media/jev-decision-model/jev-primitives-source.png)

> **Jev 的三类核心文本接口**。从左到右，Noul 给出命题为真的概率，Choice 在当前候选中选择并给出分布，Score 在预设的有序尺度上评分。示例中的 2.9 是等级分数。候选数与等级数以所用版本的文档为准。
>
> 教学示意。参见 [Jev 介绍视频](https://www.bilibili.com/video/BV15zah6fEWq/)和 [TypeSafe 官方题型说明](https://docs.typesafe.ai/introduction#typesafe-primitives)。

以客服分流为例（示意请求，实际版本字段以 SDK 为准）：

```json
{
  "model": "jev-1.14.0",
  "state": "客户称已付款但订单仍显示未支付",
  "questions": {
    "route": {
      "type": "choice",
      "instructions": "选择负责调查的团队",
      "criteria": {
        "billing": "支付、扣款或退款问题",
        "technical": "软件功能或技术故障",
        "other": "以上均不适用"
      }
    },
    "urgent": {
      "type": "noul",
      "instructions": "是否有明确证据表明服务大面积中断？"
    }
  }
}
```

两个问题分别回答同一 State。不要将“是否紧急”解释为路由结果的条件概率。若一个判断依赖另一个已知结果，应由代码将该结果显式加入下一次请求。

### 1.3 版本更新、性能与使用边界

2026 年 10 月 14 日公开的 Jev 1.14.0 改善了多语言表现，并开放实验性图像输入、更长上下文和 `box`（单个边界框）输出。因此“三种题型”应理解为核心文本判断接口，而不是所有版本的能力上限。实验能力带有额外开关或版本限制，官方明确提醒尚不适合直接作为可靠生产功能。[2] 这些能力不改变本文关注的文本决策主线。

发布文章给出约 70～500 ms 的响应范围和特定工作负载上的性能优势；11 月 3 日的官方帮助文档仍列出每百万输入 Token 0.042 美元、输出不计费的直连标准价格。[1][3] 这些不是任意输入长度、并发或第三方网关下的服务等级协议（SLA，Service-Level Agreement）。[千封邮件演示](https://www.bilibili.com/video/BV15zah6fEWq/)还混合了并发请求组织优化，不能把批处理总耗时差异称为模型单请求快 50 倍。工具筛选准确率改善的演示同样需要明确候选集合、任务分布和评测口径。

LLM 也可以用约束解码、单 Token 分类、logprobs 或专门的打分头完成类似工作。Jev 的区别在优化目标与接口设计，而非“只有它能返回 JSON”。

## 2. 决策模型的架构与运行机制

### 2.1 从自回归生成到判别式输出

常规 Decoder-only LLM 根据当前上下文计算隐藏状态，再由语言模型输出头（LM Head）将其映射到词表的未归一化分数（logits），按策略选择下一个 Token；新 Token 被接入上下文，重复直至终止。键值缓存（KV Cache，Key–Value Cache）减少重复计算，但生成链条仍有顺序依赖。即使只返回一个分类标签，也可能涉及标签的多 Token 编码和输出约束。

另一种实现是在 Backbone 上训练任务输出头，直接计算候选分数。固定分类头的输出为

$$
z=Wh+b,\qquad W\in\mathbb{R}^{C\times d}
$$

其中 $h$ 是 $d$ 维隐藏状态，$b$ 是偏置，$C$ 是固定类别数。固定分类头适合已知类别集合，但不能自然表示每次请求变化的选项含义。动态决策则可对每个候选的上下文表示打分，在本次候选集合内部归一化。

![生成式、固定类别与动态候选的差异](/media/jev-decision-model/decision-readout.svg)

> **三种模型输出机制**。左侧逐词元生成结果，中间对固定类别打分，右侧对请求中临时给定的候选打分。
>
> 原创机制示意，右侧动态候选可对照 [Kev 的公开实现](https://github.com/jaredpalmer/kev#how-it-works)。

TypeSafe 公开描述 Jev 使用专门架构、并行采样器与面向校准决策的强化学习（RLCD，Reinforcement Learning for Calibrated Decisions），但没有完整公开网络结构、参数规模和输出头实现。因此不能断言它采用 Transformer、指针头（Pointer Head）或只有一次前向。以下具体机制以 Kev 开源实现为例。

### 2.2 Kev：动态候选项如何编码与打分

Kev 是 Jared Palmer 的 Jev-like 开源模型家族，提供训练、推理、评测和兼容 System One 的接口。当前仓库覆盖 Qwen3.5/3.8 Backbone；不同 checkpoint 的训练方式不同，小模型主要使用低秩适配（LoRA，Low-Rank Adaptation）与指针头，而当前 27B 路线包含全量微调，不应概括成所有 Kev 都是 LoRA。[4]

Kev 将原始 API 请求转换为文本结构：

```text
<state> 设备状态和相关证据……
<q> 根据证据选择下一步调查策略
<opt> 检查链路状态 </opt>
<opt> 检查接收机配置 </opt>
<opt> 收集缺失证据 </opt>
<decide>
```

`<decide>` 是用于决策读出的特殊位置，`</opt>` 是各候选的读出位置。Backbone 处理整个序列后，提取决定位置的向量 h_decide（d 维）与 K 个候选向量 h_opts（K×d）。源码中的 `PointerHead` 使用两组线性投影，默认投影维度 $d_p$ 为 256，并计算缩放点积：[5]

$$
\begin{aligned}
q &= W_q(h_{\mathrm{decide}}),\qquad k_i = W_k(h_{\mathrm{opt},i})\\
z_i &= \frac{k_i^\top q}{\sqrt{d_p}},\qquad p_i = \operatorname{softmax}(z/T)_i
\end{aligned}
$$

其中 $i$ 是候选索引，$q$ 和 $k_i$ 均为 $d_p$ 维向量。$W_q$、$W_k$ 是带偏置的线性映射，$T$ 是推理时使用的校准温度。每个候选通过其语义表示得到一个分数，而非占据固定的输出神经元，因此 K 可以随请求变化。`<decide>` 位于所有选项之后，因果模型能看到全部候选。候选的排列仍可能影响隐藏状态，模型结构不自动保证选项顺序不变性，需要训练扰动与独立评测。

![Kev 的 Pointer Head 读出](/media/jev-decision-model/kev-pointer.svg)

> **Kev 指针头的候选打分**。问题末尾的位置提供查询向量，各候选末尾的位置提供候选向量。逐候选做缩放点积，随后在同一问题内归一化为概率。
>
> 原创示意，依据 [Kev README](https://github.com/jaredpalmer/kev#how-it-works)和 [`kev/model.py`](https://github.com/jaredpalmer/kev/blob/main/kev/model.py)绘制。

源码阅读入口：`kev/api.py` 处理接口与题型转换；`kev/model.py` 编码、分支、Backbone 和 Pointer Head；`kev/train.py` 管理训练；`kev/checkpoint.py` 加载权重；`kev/serve.py` 承担服务端批处理与缓存；`kev/benchmark` 执行评测。[4–6]

### 2.3 多问题隔离、共享前缀与推理效率

假设同一 State 有两个独立问题 A、B。如果直接拼成普通因果序列，B 可能看到 A 的指令和候选，增加串扰。Kev 对不同 Backbone 使用两种策略：

- 纯 Attention 架构（如早期 Qwen3）：使用分支因果 Mask，每个问题只能看共享 State 及自身的合法历史，问题位置编号从 State 末尾重新开始。
- Qwen3.5/3.8 混合架构：含 Gated DeltaNet 递归层，单靠 Attention Mask 不足以隔离递归状态。当前实现让每个问题形成独立序列，并在服务推理时复用 State 的前缀缓存（包含相关层状态），再批量计算问题分支。[4]

![问题隔离与共享前缀](/media/jev-decision-model/question-isolation.svg)

> **Kev 的问题隔离和前缀复用**。纯注意力模型用分支掩码限制各问题的可见范围。混合架构为每个问题构造独立序列，再在服务推理时复用同一输入状态的前缀缓存。
>
> 原创机制示意，依据 [Kev README](https://github.com/jaredpalmer/kev#how-it-works)绘制。

服务端复用前缀与基准评测的普通逐问题行前向不是同一执行路径；仓库测试两者数值一致性。缓存必须与模型版本、实际 State 和对应编码配置匹配，不能跨不同状态盲目复用。并行也不是无限免费：候选与问题 Token 越多，计算和内存仍增长，服务可能按 Token 预算拆批。决策头避免逐 Token 生成主要节约 decode 阶段，但长 State 的 prefill 仍有成本。

### 2.4 训练目标与 RLCD

Kev 训练数据与推理输入结构一致，监督标签指出正确候选。对单个 K 选项问题，典型损失是交叉熵。对单一正确候选标签 $y$，以及已知软标签分布 $t$，分别写作

$$
L_{\mathrm{hard}}=-\log p_y,\qquad L_{\mathrm{soft}}=-\sum_i t_i\log p_i
$$

其中 $p_i$ 是模型为候选 $i$ 给出的预测概率，$t_i$ 是其软标签权重。小模型路线通常更新 LoRA 参数及决策头，Backbone 主权重冻结。当前训练源码还提供可选的 Brier、顺序分布、排列一致性等损失项；源码支持不代表所有发布 checkpoint 实际启用。[4][6]

RLCD 的训练目标是让概率反映真实结果的不确定性。基于人类反馈的强化学习（RLHF）与基于可验证奖励的强化学习（RLVR）分别侧重人类偏好和可验证的结果。官方没有公开 RLCD 完整的奖励函数、训练数据或策略更新公式，无法确认它是否采用 Brier 分数或近端策略优化（PPO，Proximal Policy Optimization）。Kev 公开的是监督交叉熵训练。[1]

## 3. 概率校准与拒判机制

### 3.1 正确率和置信度为什么不同

准确率只统计第一候选是否正确。若一批预测置信度约为 0.9 的样本实际上只有 70% 正确，即使整体准确率不错，这批输出仍表现为过度自信。校准的目标是让概率在目标数据分布上与经验频率相匹配，而非保证任何单次预测一定正确。

注意概率字段的语义：Kev 的 Choice 接口通过下式给出相对于均匀分布的集中程度

$$
\mathrm{confidence}=\frac{p_{\max}-1/K}{1-1/K},\qquad K>1
$$

其中 $K$ 是候选数，$p_{\max}$ 是最大候选概率。这个集中度不能直接当作正确概率。Score 的 confidence 反映等级分布集中程度。业务校准必须明确使用的是哪个量。[4]

原论文作者 Geoff Pleiss 的技术文章提供了校准前后的实际可靠性图（CIFAR-100，DenseNet-40）：

![校准前](/media/jev-decision-model/calibration-before.png)

> **温度缩放前的可靠性图**。作者的 CIFAR-100 实验中，DenseNet-40 的蓝色柱表示各分箱的实际正确率。多数柱落在理想对角线下方，说明模型给出的置信度偏高。
>
> 据 Geoff Pleiss [《Calibrating Neural Networks》原图图注与正文](https://geoffpleiss.com/blog/nn_calibration)整理。

![校准后](/media/jev-decision-model/calibration-after.png)

> **温度缩放后的可靠性图**。同一模型经过温度缩放后，蓝色柱更接近理想对角线，红色差距缩小。这组图比较的是置信度与实际正确率的匹配程度。
>
> 据 Geoff Pleiss [《Calibrating Neural Networks》原图图注与正文](https://geoffpleiss.com/blog/nn_calibration)整理。

### 3.2 温度缩放（Temperature Scaling）

冻结训练完成的模型，在独立校准集上求正标量 T，使温度调整后的负对数似然（NLL，Negative Log-Likelihood）最小。

$$
p_i(T)=\frac{\exp(z_i/T)}{\sum_j\exp(z_j/T)}
$$

$$
T^*=\operatorname*{arg\,min}_{T>0}\left[-\sum_n\log p_{n,y_n}(T)\right]
$$

$z_i$ 是候选 $i$ 的原始分数，$y_n$ 是第 $n$ 个样本的正确候选。温度大于 1 会使分布更平坦，小于 1 会使分布更尖锐，等于 1 时保持原分布。同一个问题的 logits 排序始终不变，故在相同数据和无拒判的情况下，argmax 准确率不变。跨样本的最大概率排序在多类别情况下可能变化，不能笼统说 Coverage–Risk 曲线一定保持不变。[7]

例如候选 logits 为 [3,1,0]，T=1 时概率约 [0.844,0.114,0.042]；T=2 时约 [0.629,0.231,0.140]。第一候选没变，但接受策略可能不同。

实际可把 T 参数化为 exp(s)，对校准集 logits 优化一个 s：

```python
# 教学示意：每个问题的候选数可以不同
log_t = torch.nn.Parameter(torch.zeros(()))
opt = torch.optim.LBFGS([log_t], max_iter=50)
def closure():
    opt.zero_grad()
    t = log_t.exp()
    losses = [F.cross_entropy(z[None] / t, y.view(1))
              for z, y in calibration_examples]
    loss = torch.stack(losses).mean()
    loss.backward()
    return loss
opt.step(closure)
T = log_t.exp().item()
```

部署时绑定 T 与模型 checkpoint、任务类型和概率字段；若加载的 Kev 已经存有温度，应先明确取得原始 logits 或关闭已有校准（仓库提供 `KEV_TEMPERATURE=1.0`），避免对已校准概率重复做未经验证的温度变换。

### 3.3 如何衡量校准质量

![可靠性曲线与风险覆盖率曲线](/media/jev-decision-model/calibration-risk.svg)

> **可靠性图与风险覆盖率曲线**。左图比较平均置信度与实际正确率，右图显示保留更多样本时，已接受预测的错误风险如何变化。
>
> 原创教学示意。指标定义参考 [Guo 等人的校准论文](https://proceedings.mlr.press/v70/guo17a.html)和 [TorchUncertainty 的 AURC 文档](https://torch-uncertainty.github.io/generated/torch_uncertainty.metrics.classification.AURC.html)。

| 指标 | 计算思想 | 解读 |
|---|---|---|
| Accuracy | 正确样本数 / 总样本数 | 判断能力 |
| 负对数似然（NLL） | 正确类别负对数概率的均值 | 对自信但错误的预测惩罚较大 |
| Brier | 计算每个样本的概率平方误差，再取均值 | 衡量概率分布与独热标签的差异；报告归一化口径 |
| 期望校准误差（ECE，Expected Calibration Error） | 按分箱样本占比加权各箱的正确率与平均置信度差值的绝对值 | 按置信度分箱衡量预测概率与实际正确频率差距；受分箱影响 |
| Reliability Diagram | 每个分箱的平均置信度与正确率 | 越接近对角线，分箱意义下越校准 |

Brier 分数和 ECE 的计算分别为

$$
\begin{aligned}\mathrm{Brier}&=\frac{1}{N}\sum_{n=1}^{N}\sum_i (p_{n,i}-y_{n,i})^2\\\mathrm{ECE}&=\sum_b\frac{n_b}{N}\left|\mathrm{acc}_b-\mathrm{conf}_b\right|\end{aligned}
$$

其中 $N$ 是样本总数，$y_{n,i}$ 是真实标签的独热编码。$n_b$ 是第 $b$ 个置信度分箱的样本数，$\mathrm{acc}_b$ 和 $\mathrm{conf}_b$ 分别是该箱的正确率和平均置信度。这里的 Brier 分数按类别求和。

NLL 与 Brier 是概率评分，不单纯衡量校准；ECE 也不能代替完整的可靠性分析。小样本或某些置信度区间样本稀少时，单个 ECE 数值易波动，应保留分箱样本量与不确定性。

### 3.4 选择性预测与拒判

拒判是系统允许模型不自动采纳的策略，不是要求模型永远输出一个“无法判断”类别。对于 Choice，可用校准后的最大概率 c 作为基础接受指标，若 c≥τ 且证据完整、业务规则允许，则接受推荐；否则收集证据、转强模型或人工处理。

$$
\mathrm{Coverage}(\tau)=\frac{\text{接受数量}}{\text{总数量}}
$$

$$
\mathrm{Risk}(\tau)=\frac{\text{接受但错误的数量}}{\text{接受数量}}
$$

扫描阈值得到 Risk–Coverage 曲线，风险–覆盖率曲线下面积（AURC，Area Under the Risk–Coverage Curve）据此计算，通常越低表示按该置信度排序保留预测的整体选择性表现越好。目标是**在给定业务错误预算下争取更多覆盖率**，而不是只报告很高的接受准确率。[8]

阈值不能看完测试集再挑。可在校准集拟合温度、结合验证或独立策略数据选择阈值（数据量充足时进一步拆分），最终在封存测试集上一次报告覆盖率、接受准确率、拒判量和置信区间。如果仅 65 个接受样本均正确，观测接受准确率为 100%，但并不证明真实错误率为零；独立同分布假设下，单侧 95% 二项上界约 4.5%。

缺失决定性证据、设备固件变化、未见故障类型和输入格式改变都会导致分布偏移。应专门构造缺失证据和新来源的评测子集，统计高置信错误、拒判覆盖率以及数据漂移，必要时重校准或下调自动化覆盖率。显式 `unknown` 选项是候选类别设计，阈值拒判是系统政策，两者可以并存。

## 4. Jev 在 Agent 系统中的应用

### 4.1 代码、局部判断与开放推理的分工

TypeSafe 在 2026 年 11 月 3 日发布文章进一步强调：**“Jev makes judgments, code makes decisions.”**（Jev 作出判断，代码作出决策。）[9]

工程分析：不要把多个可计算规则、业务权限及语义条件统统塞进一个 Choice。先让代码计算确定事实，再让模型识别难以精确表达的语义，最后由可观测的规则组合完成流转。比如退款资格与金额由代码校验，用户是否想退款由模型判断。增加业务出口时，已有判断不必全部重新定义，但仍需做端到端回归。

![Agent 的语义判断与策略门](/media/jev-decision-model/agent-gate.svg)

> **语义判断与业务策略检查**。代码先整理业务事实和权限，决策模型返回局部判断和概率。右侧的策略门合并这些信息，把请求分流到后续流程、生成模型或人工补证。
>
> 原创流程图，参考 [TypeSafe 关于语义判断与代码分工的文章](https://typesafe.ai/blog/dont-call-it-a-decision-model)。

### 4.2 两种典型使用模式

前置路由：输入请求后判断任务类型、复杂度和是否需要人工，由代码选用 FAQ 检索、轻量生成模型、强推理模型或人工队列。路由本身不应掩盖模型超时、无有效选项、证据不足或候选描述冲突；这些情况都要有明确兜底。

工作流节点判断：开发者预定义状态与转移条件。例如工单补齐上下文→语义分流→LLM 起草→决策模型检查答复覆盖度→代码权限校验与审批→发送。若未通过则回到起草，设置最大迭代数，超出则转人工。模型不负责自行创造工作流或获得执行权限。

工具选择也只是判断候选工具是否相关，不等于完整的 function calling。下游还需构造和校验参数、确认工具权限、执行并处理结果。对不可逆操作，任何概率都不能替代授权与人工审批。

### 4.3 何时值得引入

若单一稳定类别规则即可解决，优先使用规则或传统分类器。若请求需要开放式诊断、长链推理、证据解释和生成文档，则通用 LLM 仍更合适。只有在局部语义任务高频、候选明确且能定义评测与兜底时，专用决策模型才值得纳入系统；以准确率、延迟、维护成本及自动化覆盖率共同验证收益。

TypeSafe 用芯片作比喻，展示同一客服分流任务的两种设计。

![一次 Jev 调用选择客服动作](/media/jev-decision-model/typesafe-fig1.jpg)

> **一次 Jev 调用选择客服动作**。左侧的账户记录和对话一起传入一次 Choice。右侧列出处理出口，示例选中欺诈团队处理。图中的 0.99 对应这个动作选项。
>
> 据 Allie Laabs 的 [TypeSafe 原文图 1 及相邻正文](https://typesafe.ai/blog/dont-call-it-a-decision-model)整理。

![用局部语义判断和代码组合客服决策](/media/jev-decision-model/typesafe-fig2.webp)

> **用局部语义判断和代码组合客服决策**。拆开后可以看到两类节点。退款资格、金额等条件由代码计算，是否存在未授权扣款等语义问题交给 Jev。图中的 0.94 对应未授权扣款判断，最终处理出口由后续规则选出。
>
> 据 Allie Laabs 的 [TypeSafe 原文图 2 及相邻正文](https://typesafe.ai/blog/dont-call-it-a-decision-model)整理。

## 5. 领域决策模型项目实践

### 5.1 项目定位与任务设计

你的项目面向约 800 台地面站接收机的智能运维，利用已有设备监控、远程操作日志与历史故障工单，借鉴 Jev 判别式决策思想，采用 Kev/Qwen3.5-0.8B 路线开展领域微调。目标是在复杂业务状态下推荐候选处置策略，而非让模型生成任意设备命令或直接操作设备。

从工程上，可将同一设备事件的可用证据封装为 State，结合明确问题、候选处置策略及专家标签构建 Questions。以下为教学样例，不代表真实生产记录：

```json
{
  "state": "链路指标异常，设备在线，关键配置记录尚未取得",
  "questions": [{
    "qtype": "choice",
    "options": ["收集配置与链路证据", "检查本地电源", "建议远程重启"],
    "label": 0
  }]
}
```

该片段展示样本语义而非可直接提交给所有 Kev 版本的训练数据的 JSON Lines（JSONL，逐行存放 JSON）结构。实际训练需通过所选版本数据适配器转换，保留选项标识、说明、正确标签和事件来源；不能把最终故障结论泄漏到预测时本不可见的 State 中。

### 5.2 训练、校准与评测闭环

已确定的数据集方案为 1,000 Questions：训练 700、验证 100、校准 100、测试 100。以原始事件为分组单位，避免同一次故障的多个问题跨集合。训练用于学习领域决策，验证用于选模型，校准用于拟合概率及制定策略，测试独立评估。具体 LoRA 原理与训练过程见[第二篇《大模型微调技术》](#/doc/k-jev-model-finetuning)。

建议用一致的测试问题、候选项、输入证据与统计单位比较通用 LLM、未做领域微调的 Kev 和领域微调 Kev；报告准确率、NLL/ECE/Brier、覆盖率与拒判风险，以及端到端延迟和吞吐量。延迟要区分冷启动、首次 State、缓存命中、批量并发、网络和模型时间。比较中还需记录模型 checkpoint、运行硬件、精度与推理参数。

此前确定的 83/100、84/100、93/100，以及接受 65/100 且 65/65 正确、拒判 35 的数字属于方案目标口径，不能当作已独立验收的实测结论。已有独立校准实验结果也不应在没有样本归属依据的情况下绑定到本测试划分。项目的实际训练命令、超参数、模块冻结策略和最终评测以项目记录为准。

业务决策应保持推荐与执行隔离：模型提供候选及不确定性，业务服务核查设备权限、当前状态和安全约束，再由有授权的人员完成高风险操作。

## 参考资料

1. TypeSafe，2026-09-15：[Introducing System One Models & Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev)。产品定位、RLCD、发布性能口径。
2. TypeSafe，2026-10-14：[Jev 1.14](https://typesafe.ai/blog/jev-1-14)。实验能力与版本边界。
3. TypeSafe，2026-11-03：[How much does Jev cost?](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost)。官方直连价格。
4. Jared Palmer：[Kev README](https://github.com/jaredpalmer/kev)、[模型发布](https://github.com/jaredpalmer/kev/releases)。实现与评测随版本更新。
5. Kev：[model.py](https://github.com/jaredpalmer/kev/blob/main/kev/model.py)、[api.py](https://github.com/jaredpalmer/kev/blob/main/kev/api.py)、[测试](https://github.com/jaredpalmer/kev/blob/main/tests/test_model.py)。
6. Kev：[train.py](https://github.com/jaredpalmer/kev/blob/main/kev/train.py)、[checkpoint.py](https://github.com/jaredpalmer/kev/blob/main/kev/checkpoint.py)、[serve.py](https://github.com/jaredpalmer/kev/blob/main/kev/serve.py)。
7. Guo et al., ICML 2017：[On Calibration of Modern Neural Networks](https://proceedings.mlr.press/v70/guo17a.html)。Temperature Scaling 经典论文。
8. [TorchUncertainty AURC 文档](https://torch-uncertainty.github.io/generated/torch_uncertainty.metrics.classification.AURC.html)。选择性预测指标。
9. TypeSafe，2026-11-03：[Don’t Call It a Decision Model](https://typesafe.ai/blog/dont-call-it-a-decision-model)。语义判断与代码决策分工。
10. [Jev 技术介绍与演示视频](https://www.bilibili.com/video/BV15zah6fEWq/)。
