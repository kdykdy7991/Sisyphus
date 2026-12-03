{"id":"q-rag-document-layout-ingest","title":"如何设计复杂 PDF、扫描件和多栏文档的离线解析链路？","type":"question","category":"RAG 与知识检索","date":"2026-12-02","summary":"第九批面经整理：如何设计复杂 PDF、扫描件和多栏文档的离线解析链路？","tags":[],"related":["rag-end-to-end","rag-chunking"],"stage":"工程实践","status":"initial","source":"本地技术与面试问答原稿 Q175–Q179、Q183；K124、K125、K250；用户提供的第九批面经审核稿","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T07:12:33.000Z"}

## 参考回答
我会先按页识别文档类型：有可靠文字层的 PDF 优先直接提取文本与坐标，扫描页或文字层损坏时才做 OCR；混合 PDF 不能简单按文件整体分类。之后通过版面分析识别标题、正文、表格、图片、页眉页脚，恢复阅读顺序与标题层级，再做结构化清洗、分块和索引。关键不是将 PDF 变成一串 Markdown，而是保留页码、坐标、原文和文档版本，让每段检索证据可以回到原始资料。

离线部署时，我会将解析和 OCR 模型固定版本，使用独立 Worker 与任务队列；对低置信度文字、错列、残缺表格进行质量检测或人工复核。LLM/VLM 可以辅助识别复杂布局或提取字段，但不能未经验证擅自修正数值、设备型号和公式。

## 深入理解
![离线文档解析分流和质检链路](/media/batch09-layout-ingest.svg)

### 3.1 为什么不能直接提取 PDF 文本？
PDF 通常保存绘制对象、字体与坐标，文本存储顺序不一定等于人的阅读顺序。两栏正文可能左右交叉，表格单元格可能失去行列关系；扫描 PDF 根本没有真实文字层，部分扫描件有不准确的隐藏 OCR 层。因此“能提取字符”不代表能够正确阅读。

![双栏阅读顺序与表格关系](/media/batch09-layout-reading.svg)

| 环节 | 输入→输出 | 常见故障 |
|---|---|---|
| 类型探测 | 页→文字层覆盖率、图像比例 | 隐藏 OCR 层乱码 |
| OCR | 页面/区域图像→字词、bbox、置信度 | 型号、0/O、小数点错认 |
| 版面分析 | 页面→标题、文本、表格等区域 | 两栏交错、跨页表格 |
| 阅读顺序 | 区域与坐标→结构树 | 页眉混入正文、脚注错位 |
| 表格恢复 | 单元格与坐标→行列关系 | 合并单元格、重复表头、单位丢失 |
| 规范化 | 结构树→Markdown/JSON | 过滤误删条件、引用失真 |

例如一个设备参数表同时含“额定电压”和“极限电压”，只保留单元格中的数字而不保存表头就会引发错误。应以 `Table` 对象维护行列关系、原始单元格位置、跨页关系；检索子块可以按行构造自然语言，但必须映射回表格原文。

### 3.2 关键数据结构与执行流程
```json
{"version_id":"manual-v2","page":12,"block_id":"p12-b07",
 "type":"table","bbox":[72,180,510,330],"heading_path":["故障处理","供电"],
 "text":"...","table_cells":[{"row":1,"col":2,"text":"12 V"}],
 "parser_revision":"parser-v3","quality_flags":["check_units"]}
```
```python
for page in document.pages:
    native = extract_text_and_geometry(page)
    text = native if usable(native) else run_ocr(render(page))
    regions = layout_analyze(page, text)
    blocks = restore_order_and_tables(regions)
    save_page_result(page, blocks, quality_checks(blocks))
# 所需页全部通过或经人工确认后，再生成 Chunk 并发布索引
```
`bbox` 必须声明坐标系、原点、页旋转、单位和图像缩放关系；页码应明确物理页和印刷页的差异。缓存按源文件哈希、解析配置和模型版本计算。按页持久化成功结果，失败页可重试，若部分页缺失应标记不完整，不能静默作为完整知识库发布。

### 3.3 解析质量如何评估
使用有标注的页型集合：文本型、扫描型、双栏、表格、含公式和混合页。文字可测 CER（字符编辑距离/金标字符数），表格测关键单元格准确率、行列关联及跨页恢复，阅读顺序测区域对的前后顺序正确率。最终还要用故障排查问题做端到端检索测试。OCR 置信度不是事实正确性保证；数字、单位、型号优先人工或规则抽检。保留未清洗原文与处理日志，允许重建。

## 项目实践
可在离线知识库中评估 Docling 等解析器，配合本地 OCR 与结构化质量检测；具体项目采用的解析模型、OCR 引擎及版本须按实际配置回答。不要把 PDF 转 Markdown 本身视作完整的解析能力。

## 可能追问
- **什么时候用 VLM？** 复杂图表、表格或 OCR 失败时可选用；保留原图与证据位置，数值需要核验。
- **如何删除页眉页脚？** 利用重复位置、内容及跨页频率判断，不对重复文本盲删，安全警告可能每页都重复。
- **无法解析某页怎么办？** 记录失败页和原因，重试或人工补录；查询若依赖缺失证据，应说明限制。

## 参考来源
- [Docling 官方项目](https://github.com/docling-project/docling)
- [Docling OCR 说明](https://github.com/docling-project/docling/blob/main/docs/concepts/OCR.md)
