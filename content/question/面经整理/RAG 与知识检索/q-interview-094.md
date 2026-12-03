{"id":"q-interview-094","title":"Embedding 向量是如何生成的？如何进行模型选型与领域适配？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：Embedding 向量是如何生成的？如何进行模型选型与领域适配？","tags":["RAG","向量检索"],"related":[],"stage":"实现机制","status":"initial","updatedAt":"2026-12-03T07:12:33.000Z","source":"用户提供的第九批面经审核稿"}

## 参考回答
Embedding 模型把输入文本转换为固定维度的稠密向量。文本先经 tokenizer 转成 token ID，经过 Transformer 得到逐 token 的隐藏状态，再用模型规定的 pooling 方法（如 mean pooling 或 last-token pooling）聚合成句段向量，按需归一化。模型通常经过检索或对比学习训练，使相关 query-document 在向量空间中更接近，不相关内容更远。

入库时批量编码文档 Chunk，查询时用兼容的模型和配置编码用户问题，再以余弦相似度、内积或 L2 距离查找候选。短问题与长文档是非对称检索，应按模型说明使用 query 指令或对应编码方法。选型不能只看通用榜单，还要在中文领域文档、错误码、短查询和多语言场景上评估 Recall@K、MRR、吞吐、维度和部署成本。

## 深入理解
![Embedding 从文本到相似度](/media/batch09-embedding-pipeline.svg)

### 3.1 从 Token 到向量
设 token 序列长度 L、隐藏维度 d，Transformer 输出矩阵 H∈R^(L×d)。若采用 mean pooling，则 `v = Σ(mask_i × h_i) / Σ(mask_i)`，padding 不参与平均；若模型采用 last-token pooling，则取最后一个有效 token 的隐藏状态，具体必须遵循模型说明，不能统一套用 CLS。L2 归一化为 `v_hat = v / ||v||₂`。同一模型可能支持降维（例如 MRL），必须使用模型支持的截断与归一化方式并重测质量。

### 3.2 为什么相关文本更近？
训练常用成对 query、正例文档、负例文档。简化的 InfoNCE 损失：

$$L=-\log\frac{\exp(s(q,d^+)/\tau)}{\exp(s(q,d^+)/\tau)+\sum_j\exp(s(q,d^-_j)/\tau)}$$

其中 s 可以是余弦或内积，τ 控制 logits 的缩放。优化让正确文档相对负例得分更高。领域难负例（hard negative）例如“E17 低电压”与“E71 低电压”语义高度相似却指向不同错误码，有助于区分关键条件；不能把同样正确的文档错误标成负例。

![正负样本与向量空间示意](/media/batch09-embedding-space.svg)

### 3.3 相似度如何算
假设 q=(1,1)，a=(2,2)，b=(1,0)。cos(q,a)=1，cos(q,b)=1/√2≈0.707。内积会受向量长度影响；归一化后内积等于余弦，平方 L2 = 2−2cos，此时排序等价。未归一化时不等价，索引 metric 必须匹配模型与编码配置。

示例使用公开 Qwen3-Embedding 模型，仅展示编码方式，不代表项目的具体 checkpoint：
```python
from sentence_transformers import SentenceTransformer
m = SentenceTransformer('Qwen/Qwen3-Embedding-0.6B')
docs = ['E17 告警：检查电源输入', 'E71 告警：检查通信链路']
D = m.encode_document(docs, normalize_embeddings=True)
Q = m.encode_query(['E17 怎么排查？'], normalize_embeddings=True)
scores = Q @ D.T
```
某些模型依赖显式任务指令、不同 prompt 或 tokenizer；按实际模型卡确认 `encode_query` 配置，不随意在文档端复制查询指令。

### 3.4 如何选型与适配
固定 Chunk、查询、金标和候选数，比较本地候选模型；先通过 Flat 精确检索看向量质量，再测试 ANN 索引参数造成的损失。短查询如“掉线了”先通过会话补齐设备身份，或保留原词并扩展查询，不让模型擅自引入原因。领域适配先尝试检索指令、同义词和混合检索；若已有大量高质量 query-positive-negative 数据，再考虑对比学习微调。模型升级必须重建或并行维护新向量空间；相同维度并不代表向量可兼容。

## 项目实践
Agent 平台使用 Qwen 系列 Embedding，搭配 BM25 与 RRF。面试前确认 RAG 系统实际模型版本、维度、pooling、归一化与检索 metric；不把示例中的 0.6B 当成已确认型号。

## 可能追问
- **Embedding 维度越高越好吗？** 不一定，维度影响表达能力与索引成本，需比较业务 Recall、延迟和存储。
- **BM25 是 Embedding 吗？** 它用词项和文档统计计算匹配分数，逻辑稀疏维度是词表规模；不等同于神经稠密向量。
- **为什么不能直接用生成模型最后隐藏层？** 未经过检索目标训练的表示不一定适合句段相似度；pooling 也影响质量。

## 参考来源
- [Sentence Transformers：检索编码方法](https://www.sbert.net/docs/sentence_transformer/usage/usage.html)
- [Qwen3-Embedding-0.6B 模型卡](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B)
