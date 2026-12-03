{"id":"q-interview-234","title":"如何在 CPU、GPU、NPU 等异构硬件上部署和优化端侧模型？","type":"question","category":"模型推理与部署","date":"2026-12-01","summary":"第十一批面经整理：如何在 CPU、GPU、NPU 等异构硬件上部署和优化端侧模型？","tags":["端侧部署"],"related":[],"stage":"方案改进","status":"initial","updatedAt":"2026-12-03T07:45:01.000Z","source":"用户提供的第十一批面经审核稿"}

## 参考回答
我先确定端侧任务的质量、延迟、内存和功耗约束，然后在真实目标设备上验证模型可运行性。CPU 适合控制逻辑和通用算子，小模型也可利用 SIMD；GPU 适合高并行矩阵计算，NPU 针对支持的神经网络算子和低精度执行，常有功耗优势，但支持范围依赖具体硬件和驱动。

ONNX 是模型图交换格式，ONNX Runtime 通过 Execution Provider（EP）将支持的节点或子图分配给不同后端执行，并进行图优化。不是将模型转成 ONNX 就一定加速。我要检查哪些算子在 CPU fallback、跨设备传输是否抵消收益、实际动态 shape 和 KV Cache 是否支持。若端侧能力无法满足复杂任务，优先缩小任务范围、选择确定性规则或拒判；只有在数据出端策略允许时才能分流至服务端。

## 深入理解
### 3.1 部署链路
导出模型与 tokenizer/前后处理→用相同输入校验导出前后 logits 或输出→选择 EP 与精度→图优化与编译→profiling→目标设备持续压测。对自回归生成，还需有 past/present KV 接口、生成循环和采样逻辑，导出一次单步图不等于完整 LLM 服务。分类器则可通过一次前向得到分数。

![ONNX 执行提供者和跨设备拷贝](/media/batch11-ep-partition.svg)

```python
import onnxruntime as ort
opts = ort.SessionOptions()
opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
opts.enable_profiling = True
# 示例：仅当已安装兼容 CUDA EP 时使用；具体目标可替换为设备的 EP
available = ort.get_available_providers()
providers = [p for p in ['CUDAExecutionProvider','CPUExecutionProvider']
             if p in available]
sess = ort.InferenceSession('model.onnx', sess_options=opts, providers=providers)
# 按 model input schema 构造 inputs；先 warmup，再重复测试
outputs = sess.run(None, inputs)
profile_path = sess.end_profiling()
```
注意 `sess.get_providers()` 仅表示配置的 EP，不证明所有节点实际落在该设备。结合 profiling 和设备监控核实节点分配与耗时。I/O binding、预分配、算子融合、常量折叠、适配 shape 及量化均可测试；具体优化可能受 EP 影响。离线图优化后的产物也可能依赖目标硬件。

### 3.2 异构调度不等于每层都跨设备
两个层次：图级分区由 EP 根据算子支持分配节点；任务级调度由应用根据任务类型、资源、deadline、模型可用性选择执行端。频繁 CPU↔GPU/NPU 传递可能带来同步和数据拷贝。示例（非实测）：CPU 整图 35ms；部分 GPU 计算 15ms、CPU 剩余 12ms、两次传输/同步 12ms，总计 39ms，反而更慢。优先保持计算链在同一设备，确有收益再拆分。

CPU 与集显共享物理 RAM 并不代表没有访问代价：应用、OS、CPU 和 iGPU 争用带宽及内存预算，驱动还可能需要复制/映射和同步。目标设备必须测峰值内存、持续温度/降频、能耗、首轮冷启动和稳定吞吐；不能只看标称 TOPS，也不能把 GPU 专用显存与共享 RAM 简单相加。

### 3.3 模型体积与用户体验
压缩权重、缓存与运行内存是不同指标。假设 7B 4bit 纯权重理论约 3.5GB（未含 scales 等），分发还需 tokenizer、依赖、多个文件，首次下载、校验、解压和冷启动都有成本。可按设备档位选择小 checkpoint、支持离线资源包与断点下载，使用签名或哈希验证，保留回滚版本。若考虑懒加载要测首个任务体验，而非把下载和初始化排除出端到端指标。

## 工程应用
本题是纯专题。我们的主要项目是在组织内网单机 GPU 上服务化部署，不属于已证实的 ONNX/NPU 端侧实践。若设计本地工单提取器，可以用规则或小型分类器处理固定字段，难例在组织内授权的更强模型处理；仅 CPU 且无可靠 fallback 时明确拒判，不假装完成复杂任务。

## 可能追问
- NPU TOPS 越高，LLM token/s 越高？不一定；算子支持、有效带宽、精度格式和动态 shape 都影响。
- 怎么确认量化有用？固定输入和输出，分别 profile EP、量化前后准确率、P95、内存、功耗；测试设备而非开发机。
- 多设备同时执行会更快吗？看计算与同步总成本，单个任务切图和不同任务分流分别验证。

## 参考来源
- [ONNX Runtime Execution Providers](https://onnxruntime.ai/docs/execution-providers/)
- [Graph Optimizations](https://onnxruntime.ai/docs/performance/model-optimizations/graph-optimizations.html)
- [Profiling](https://onnxruntime.ai/docs/performance/tune-performance/profiling-tools.html)
- [Quantization](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html)
