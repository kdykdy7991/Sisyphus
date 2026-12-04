{"id":"q-database-index-coverage","title":"B+ 树索引为什么适合数据库？聚簇索引、二级索引、覆盖索引与回表有什么关系？","type":"question","category":"编程与计算机基础","date":"2026-12-02","summary":"从存储页、范围访问和查询投影判断索引适用性。","tags":[],"related":["database-async-foundations"],"stage":"核心原理","status":"needs-research","source":"本地技术与面试问答原稿 Q141–Q143；K224、K235","factStatus":"通用原理；示例为教学或验证方案","updatedAt":"2026-12-03T08:32:55.000Z"}

## 参考回答

存储引擎面向页读取，B+ 树高扇出有利于减少层级，叶子有序便于范围访问；哈希适合等值定位而不天然支持范围。以 InnoDB 为例，二级索引为匹配项保存主键，剩余所需列不在索引时通常要再查聚簇索引。若过滤和投影所需字段已能从索引取得，可以形成覆盖。联合索引要按实际查询计划、选择性和写入成本判断，不能只加宽索引追求覆盖。

延伸阅读：[配套资料](#/doc/database-async-foundations)。
