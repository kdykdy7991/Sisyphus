{"id":"q-alert-agent-sampling-config","type":"question","date":"2026-12-04","category":"Prompt 与上下文工程","stage":"个人项目","status":"initial","summary":"以模型推荐配置为基线，区分推理模式、请求输出预算和服务实测配置。","tags":["采样参数","Qwen3.8","vLLM"],"related":["q-interview-141","q-agent-event-replay-run-config","q-cache"],"source":"用户提供的 llm-sampling-parameters.zip","title":"告警研判 Agent 如何选择模型推理采样参数？","updatedAt":"2026-12-04T07:20:02.808Z","factStatus":"官方模型卡参数已核对；项目实际配置和调参结果待核对"}

## 参考回答

我会以模型卡中对应推理模式的采样配置为基线，再用项目任务验证。告警研判包含故障假设分析、多轮工具调用和结构化报告。调参时固定模型版本、模板、工具定义、上下文和评测任务，逐项比较任务完成率、工具调用正确性、报告证据质量和总推理成本。遇到重复生成、调用异常或提前终止时，先通过执行轨迹区分采样、上下文与运行时问题，再做对照。

## Qwen3.8-27B 官方推荐参数

Qwen3.8-27B 模型卡对两种模式给出了不同的采样起点。[官方模型文档](https://huggingface.co/Qwen/Qwen3.8-27B)

| 参数 | Thinking 模式 | Non-thinking 模式 |
|---|---:|---:|
| Temperature | **1.0** | 0.7 |
| Top-p | **0.95** | 0.80 |
| Top-k | 20 | 20 |
| Min-p | 0.0 | 0.0 |
| Presence Penalty | 0.0 | 1.5 |
| Repetition Penalty | 1.0 | 1.0 |

## 输出预算与验证

### Q4：Max Tokens 和 Max Model Len 有什么区别？

![Max Tokens 与 Max Model Len](/media/q-import-405482eb74cedf007c0c67f5.svg)

- `max_model_len`：推理引擎允许的总上下文长度，包括输入和输出。
- `max_tokens`：单次请求允许生成的最大 Token 数量。

例如，已有部署材料中的 `max_model_len=262144` 并不意味着每次请求都可以生成 262144 个 Token，还需要扣除输入上下文占用，并满足请求级输出长度限制。

## 证据边界

上传整理稿将官方推荐值作为实践基线。表格来自 Qwen3.8-27B 模型卡，具体服务是否支持、实际采用哪些参数，以及是否做过调参对照，需核对部署配置和真实请求记录。

- [vLLM Sampling Parameters](https://docs.vllm.ai/en/stable/api/vllm/sampling_params/)
