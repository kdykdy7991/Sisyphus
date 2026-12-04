{"id":"q-interview-exam26-14","title":"如何实现一个分页 HTTP API 客户端，完整获取记录、处理错误并按指定规则排序？","type":"question","category":"编程与计算机基础","date":"2026-12-01","summary":"面经整理待审，见 1 份面经。","tags":["编程与计算机基础"],"related":[],"stage":"工程实践","status":"needs-research","updatedAt":"2026-12-03T08:32:55.000Z"}

## 题目信息

- 问题类型：工程实践
- 出现频次：1 份面经，1 处原问

## 考察意图

待编写

## 参考回答

待编写

## 深入理解

待编写

## 项目实践

待编写

## 来源

- `26_英伟达Agent测试开发.md:168–193`，原条目 `exam26-14`。笔试回忆版，原资料注明有 AI 辅助还原。

  > 14. 分页查询电影标题
  >
  > 任务：给定字符串 substr，调用以下电影搜索接口，以 Title=substr 为查询条件，获取所有分页的结果，并提取每条记录的 Title：
  >
  > https://jsonmock.hackerrank.com/api/movies/search/
  >
  > 将电影标题按忽略大小写的顺序排序；忽略大小写后相同的，进一步按原始标题排序。没有匹配结果时返回空数组 \[\]。
  >
  > 请求要求：
  >
  > - 使用 requests 库。
  > - 每次请求设置 5 秒超时。
  >
  > - 在解析每次响应的内容之前，调用 raise_for_status() 检查 HTTP 状态。
  > - 获取全部分页结果。
  >
  > 函数：
  >
  > def getMovieTitles(substr):
  >     pass
  >
  > 输入格式：输入一行字符串 substr。
  >
  > 输出格式：返回排序后的电影标题字符串数组。
  >
  > 约束：1 &lt;= len(substr) &lt;= 100
