{"id":"archive-rag-retrieval","title":"混合检索：从默认配置到可重跑的排名门禁","type":"knowledge","category":"项目档案","archiveProject":"rag-system","date":"2026-12-02","summary":"记录 Dense、BM25、RRF、重排、阈值与离线基线的真实边界。","tags":["Chroma","BM25","RRF","黄金集"],"related":["archive-rag-system","rag-hybrid-rrf","rag-evaluation-diagnostics"],"source":"SKDY-RAG-SERVER；实现基线 4056dd3，带日期的历史验收另行标注","factStatus":"实现与验收边界见正文"}

## 实际走哪条检索路径

`config/settings.yaml` 的提交默认值是 Chroma 向量库、BM25、RRF。稠密与稀疏候选分别为 20，最终返回上限为 10，RRF 常数 60，重排后端为 none。配置出现 cross encoder 或 LLM 的可选项，不说明该实例实际启用了重排。默认切分尺寸 1024、重叠 200 是配置值，不能直接当作所有加载器最终输出的 Token 数。

在 `HybridSearch` 的普通分支，先跑 Dense 再跑 Sparse，实现是串行，不推定双路并行。两路都有数据时融合；某路不可用时可以走单路。启用 Dense 最低相似度约束时行为不同，Dense 成为准入门槛，Sparse 也要遵守可接受片段集合，不能靠 Sparse 绕过阈值。融合后核对元数据过滤，以覆盖 Sparse 路径未做的过滤。通用原理见[混合检索与 RRF](#/doc/rag-hybrid-rrf)。

## 为什么要固定排名快照

项目的 CI 评测使用 deterministic-hash-v1 与合成小语料，覆盖关键词、中文语义、多栏、表格、扫描标识、来源定位与无答案等 8 类用例。基线冻结候选 ID、显著排序和聚合指标，不包含延迟或实际片段文本。密集索引在独立重建中的接近分数顺序有轻微漂移；报告记录 4 次重建，首相关位最多 3 → 4，MRR 差 −0.012，于是对 Dense 设置 1 位宽限和 0.02 指标容差。BM25 与融合用片段 ID 辅助打破平分，基线保持更严。

Dense 与 Hybrid 的无答案用例有已知误召回；Sparse 离线基线该用例为空。Hybrid + Rerank 快照明确记录 SKIPPED / degraded，因为默认未配置真实重排后端。这能检验退化契约，不能证明重排有效。需要真实 Embedding 或 Reranker 结果时，另录同一查询集、模型版本、门槛、P95 与排序数据，不能把确定性假向量结果写成业务精度。

## 来源

- `config/settings.yaml`，`src/core/query_engine/hybrid_search.py`、`fusion.py`，`src/application/services/search_service.py`。
- `tests/fixtures/retrieval_golden/baselines/README.md` 和四个基线 JSON，`tests/integration/test_eval_baseline_gate.py`、`scripts/eval_gate.py`。
- 证据以 `4056dd3` 树中源文件为准，本次整理没有重跑真实检索负载。
