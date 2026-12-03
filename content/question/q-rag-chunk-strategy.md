{"id":"q-rag-chunk-strategy","title":"技术文档如何进行分块？如何解决跨块证据缺失？","type":"question","category":"RAG 与知识检索","date":"2026-12-01","summary":"第九批面经整理：技术文档如何进行分块？如何解决跨块证据缺失？","tags":["RAG","检索"],"related":["rag-chunking","q-interview-035","q-rag-evidence-assembly","q-interview-113-2"],"stage":"技术选型","source":"原问答 Q058–Q060、Q063、Q067，外部面经 25 第 362 题\nraw_result3 面经出现频次：3 份面经，3 处原问\n09_京东零售平台算法开发.md:83，原条目 113-1。该出处的上级提问为 提到RAG，如何提高召回的准确性？。\n　讲一下切块的策略是怎么切的，有什么策略，各有什么优势？\n10_网龙科技.md:50，原条目 126。\n　你的项目使用了什么分块策略以及为什么要使用这个分块策略？\n25_字节跳动火山引擎.md:103，原条目 362。\n　在 RAG 中，如何选择不同的文本切块策略？；用户提供的第九批面经审核稿","status":"initial","factStatus":"通用原理","updatedAt":"2026-12-03T07:12:33.000Z"}

## 参考回答
我会优先按文档结构而非纯字符数切分：保留标题层级、段落、列表、表格和代码边界，再使用 Embedding 模型的 tokenizer 控制块长。块太小容易丢失上下文，太大则语义混杂、召回不精准，而且进入生成模型的证据成本更高。

对于跨块证据，固定 overlap 只能覆盖局部边界，不适合跨章节条件和多步流程。我会用较小的子块进行召回，命中后根据标题路径、父章节 ID 和相邻块关系扩展必要上下文，保持同版本与权限。通过实际问题的证据跨度和检索评测确定 Chunk Size、Overlap 和扩展策略，而不是机械地使用某个行业默认值。

## 深入理解
![滑窗、结构块与跨块证据](/media/batch09-chunk-strategies.svg)

### 3.1 选择方法
| 策略 | 适用 | 风险 |
|---|---|---|
| 固定 token 滑窗 | 无明显结构的长文本、基线 | 切断语义，重复索引 |
| 递归分块 | 标题→段落→句子→token | 分隔符需针对语言、代码和表格 |
| 结构分块 | 手册、规范、Markdown、表格 | 章节过长仍需二级切分 |
| 语义分块 | 主题变化明显的长段落 | 相似度阈值与额外模型成本 |
| 父子块 | 小块检索，大块恢复上下文 | 父块过长需预算与权限验证 |

比如手册写着“满足 A 条件才允许重启”，下一段是“按以下步骤重启”。只召回步骤会使生成模型漏掉 A 条件。Overlap 能解决相邻短跨度，但父章节或显式前置条件引用更可靠。

### 3.2 Chunk Size 与 Overlap 怎么定
假设连续 10,000 token，窗口 W=500、重叠 O=100，则步长 S=400；窗口数约 `1+ceil((10000−500)/400)=25`，最后一个窗口不足 500。若 O=0，20 个窗口。长期重复开销近似 W/(W−O)=1.25 倍，边界会有差异。重叠越大，重复召回和索引成本越高。可以在 256/512/768 token 等候选值上做对照（示例而非默认最优），包含标题前缀及 tokenizer 的实际预算；注意生成模型和 Embedding tokenizer 可能不同。

### 3.3 按句子边界分块的伪代码
```python
def chunk_sentences(sentences, budget):
    buf = []
    for s in sentences:
        # tokenize 要对最终序列计数，计入分隔符及标题前缀
        if token_len(s) > budget:
            if buf: yield join(buf); buf = []
            yield from hard_split_tokens(s, budget)
            continue
        if buf and token_len(join(buf + [s])) > budget:
            yield join(buf); buf = []
        buf.append(s)
    if buf: yield join(buf)
```
真实实现需要保存原文 offset；长句优先按分号/子句拆，再按 token 边界硬切；切分器必须保证推进、避免空块和死循环。不要把 unicode 字符或字节数当 token 数。表格按行组切时重复表头、单位与适用条件，代码尽量以函数/类边界保留语义。

![子块命中后恢复父章节证据](/media/batch09-chunk-parent.svg)

### 3.4 父子块与邻块如何协作
索引子块 `child_id, parent_id, prev_id, next_id, heading_path, version_id, source_span`。查询先定位子块，若发现指代词、未闭合步骤、缺少表头或前提条件，再按边界扩展相邻块/父块。按原文跨度合并，限制扩展 Token，禁止跨版本拼接。每个扩展片段再次检查 ACL；引用记录原始页码及跨度。不要无条件每个命中块都附左右两个块。

## 项目实践
适合接收机手册、卫星通信故障处理文档等技术资料。已有项目确切 Chunk Size、Overlap 和解析器需要从配置确认；上面的方法是优化设计。与 [q-rag-evidence-assembly](#/doc/q-rag-evidence-assembly) 的区别：本题关注入库时如何保留结构，后者关注检索后的上下文选择。

## 可能追问
- **重叠是否越多越好？** 不是，重复文本会占据 Top-K 和生成上下文，应测跨块问题覆盖率和重复率。
- **不同粒度索引是否都要建？** 根据需求选择；多个层级可提高召回但增加更新、融合和去重成本。
- **怎么验证跨块方案？** 用金标事实跨度，分别测单块、Overlap、父子块、动态邻块扩展的证据覆盖、正确率和成本。

## 参考来源
- [Azure AI Search：Chunking 与 overlap](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-chunk-documents)
- [Docling：文档结构和解析](https://github.com/docling-project/docling)
