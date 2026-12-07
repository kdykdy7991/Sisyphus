{"id":"q-interview-171","title":"模型量化的原理是什么？如何选择量化方法并验证效果？","type":"question","category":"模型推理与部署","date":"2026-12-01","summary":"第十一批面经整理：模型量化的原理是什么？如何选择量化方法并验证效果？","tags":["量化"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-07T02:29:43.237Z","source":"用户提供的第十一批面经审核稿"}

## 参考回答
量化用较低位宽的数值近似原始高精度权重、激活或 KV Cache，减少存储与访存开销，有适配内核时也可能提高计算吞吐。整数量化通常用 scale 和 zero point 将浮点数映射到整数网格；浮点低精度格式则用有限的指数、尾数表示，并常配合分块缩放。量化粒度越细通常越能适应局部数值分布，但 scale 元数据和 kernel 实现更复杂。

训练后量化（PTQ）在训练结束后降低数值精度，可使用校准数据。量化感知训练（QAT）在训练过程中模拟量化误差，让模型适应低精度。工程上按硬件、模型 checkpoint、量化对象和实际任务要求选方法。我的项目部署已有 NVFP4 权重、使用 FP8 KV Cache，不能说这些量化权重是我从零训练得到的。要评估工具调用、任务成功率、长上下文精度，以及冷、热缓存下的首 Token 延迟（TTFT）、吞吐和显存，不能用位宽推导速度倍数。

## 深入理解
### 3.1 INT 量化的手算
仿射量化：

$$q=\mathrm{clip}(\mathrm{round}(x/s)+z,q_{min},q_{max}),\quad \hat{x}=s(q-z)$$

$s$ 是量化步长，$z$ 是零点。对称 INT4 的一个示例使用整数范围 $[-7,7]$，零点取 0。这组权重的最大绝对值为 1.4，步长取为

$$
s=\frac{\max_i\lvert x_i\rvert}{7}=\frac{1.4}{7}=0.2
$$

原始权重、量化结果和反量化结果如下。

$$
\begin{aligned}
x &= [-1.4,-0.22,0.18,1.0] \\
q &= [-7,-1,1,5] \\
\hat{x} &= [-1.4,-0.2,0.2,1.0]
\end{aligned}
$$

第二、三项的反量化误差均为正 0.02。实际 signed INT4 可表示 [-8,7]，不同实现的对称范围、舍入和 scale 选择不同。越大的离群值可能使其余数值落在更粗的网格上。

![量化网格与误差](/media/batch11-quant-grid.svg)

per-tensor 共用一个 scale；per-channel 每输出通道等维度有 scale；group-wise 将一组权重共享 scale。以 128 个 4 位权重共用一个 FP16 缩放系数为例。忽略其他元数据，压缩倍数需计入缩放系数。

$$
\frac{256\ \mathrm{B}}{64\ \mathrm{B}+2\ \mathrm{B}}\approx 3.88
$$

### 3.2 FP4 与 INT4 不是一种编码
INT4 是整数网格；FP4 具有符号、指数、尾数，低精度浮点本身的间隔通常不均匀。NVFP4 常采用 E2M1 低精度数据配合 16 元素块级 scale（如 FP8 scale）及更高层级缩放；具体 checkpoint 的权重/激活精度与 kernel 以其量化配置为准。不要把 NVFP4 简称为 INT4。W4A16 指权重 4bit、激活高精度；W4A4 则涉及激活量化，两者计算路径不同。FP8 KV Cache 又是第三类量化对象，减少历史状态载荷。

### 3.3 PTQ、QAT 及典型方法
| 方法 | 机制 | 代价 |
|---|---|---|
| 简单 round-to-nearest | 按范围量化到最近值 | 快，但可能对离群值和重要权重不敏感 |
| GPTQ | 利用近似二阶信息与校准输入逐步降低权重量化误差 | 量化过程较复杂、依赖校准数据 |
| AWQ | 利用激活统计保护重要权重通道，通过缩放减小低位宽误差 | 需要校准与支持相应内核 |
| QAT | 训练中模拟低精度的舍入/截断等误差 | 需额外训练、数据及算力 |

PTQ 是方法类别，GPTQ/AWQ 可属于 PTQ；FP4/INT4 是数值格式，不能将它们作为同一维度的互斥方法。Q8 也是格式/方案相关名称，不同库定义不能直接等同。对于量化现有模型的实施方案：固定原始 checkpoint、准备代表性校准数据（不使用最终测试集来调参）、确定目标格式和 granularity、量化并保存 scales/config、加载到目标引擎检查实际 kernel，再进行质量及性能对照。

![量化实施与质量门禁](/media/batch11-quant-pipeline.svg)

### 3.4 为什么 INT4 不一定更快
权重更小一般降低读权重带宽压力，但实际延迟还包含反量化、矩阵乘法、KV 读写、非量化层、采样和通信。例如，假设每步只计入权重读取、其他计算和反量化。

$$
\begin{aligned}
T_{\mathrm{base}} &= (12+8)\ \mathrm{ms}=20\ \mathrm{ms} \\
T_{\mathrm{INT4}} &= (3+8+4)\ \mathrm{ms}=15\ \mathrm{ms}
\end{aligned}
$$

这个例子里的速度比约为 1.33。若内核不适配，额外耗时可能超过权重读取省下的时间。低位权重不能自动使用相应的低精度 Tensor Core 算法；高并发下 bottleneck 也可能转向 attention 或 KV。

评测使用同一任务集、采样条件、工具证据、模型架构与输入输出分布，控制缓存冷暖；量化前后记录分类准确率、工具选择、参数合法性、任务拆分、报告可用性、长上下文与高风险失败；并测显存、TTFT、TPOT、吞吐。示意门槛：必须满足关键安全规则、质量非劣界限和 SLA，不能预设一个所有业务都适用的通过率。如果有量化前后模型不兼容的情况，明确它是跨 checkpoint 对照而不单纯归因于量化。

## 项目实践
已知部署使用 NVFP4 量化 checkpoint 和 FP8 KV Cache，硬件为 Blackwell 48GB。前者是权重/可能的激活量化方案的一部分，后者是运行期缓存精度配置。是否自己生成了量化权重、使用哪种 calibration 及实测增益，需要真实记录支持；未确认的不要写。FP8 KV 的理论载荷变化见 [q-cache](#/doc/q-cache)，容量完整测算见 [q-llm-inference-sizing](#/doc/q-llm-inference-sizing)。

## 可能追问
- scale 本身也量化会怎样？进一步减少元数据但产生二级误差，具体格式决定计算路径。
- 量化会影响概率校准吗？会改变 logits 分布；判别式模型应重新在校准集拟合和验证阈值。
- 量化和 LoRA 一样吗？不是；量化改变数值表示，LoRA 学习低秩参数增量，QLoRA 将低精度基座和适配器训练结合。

## 参考来源
- [vLLM Quantization](https://docs.vllm.ai/en/stable/features/quantization/)
- [NVIDIA TensorRT Quantization Schemes](https://docs.nvidia.com/deeplearning/tensorrt/latest/inference-library/quantized-types-schemes.html)
- [GPTQ](https://arxiv.org/abs/2210.17323)、[AWQ](https://arxiv.org/abs/2306.00978)
- [ONNX Runtime Quantization](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html)
