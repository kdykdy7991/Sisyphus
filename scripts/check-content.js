import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const docs = new Map();
const tracks = JSON.parse(await readFile("tracks.json", "utf8"));
const stages = [
  "基础定义", "技术背景", "核心原理", "实现机制", "技术对比", "技术选型",
  "工程实践", "性能影响", "异常与边界", "个人项目", "实验评测",
  "架构质疑", "方案改进",
];
const statuses = ["initial", "needs-research", "verified"];
for (const name of await readdir("content")) {
  if (!name.endsWith(".md")) continue;
  const file = await readFile("content/" + name, "utf8");
  const [header, ...lines] = file.split("\n");
  const d = JSON.parse(header);
  for (const field of ["id", "title", "category", "summary"])
    assert.equal(typeof d[field], "string", name + " 缺少 " + field);
  assert.match(d.id, /^[a-z0-9][a-z0-9-]*$/);
  assert(!docs.has(d.id), "重复 ID " + d.id);
  assert(
    ["question", "record", "reference", "knowledge"].includes(d.type),
    name + " 未知类型",
  );
  assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/);
  assert(
    Array.isArray(d.tags) && d.tags.every((t) => typeof t === "string"),
    name + " 标签字段无效",
  );
  assert(Array.isArray(d.related), name + " 关联字段无效");
  if (d.type === "question")
    assert(
      lines.some((s) => s.trim() === "## 参考回答"),
      name + " 缺少答案章节",
    );
  if (d.track) assert(tracks[d.track], d.id + " 引用了不存在的专题 " + d.track);
  if (d.stage) assert(stages.includes(d.stage), d.id + " 考查层次无效");
  if (d.status) assert(statuses.includes(d.status), d.id + " 答案状态无效");
  if (d.trackOrder !== undefined)
    assert(
      Number.isInteger(d.trackOrder) && d.trackOrder > 0,
      d.id + " trackOrder 无效",
    );
  for (const field of ["parent", ...(d.followups || [])])
    if (field) assert(typeof field === "string", d.id + " 关联 ID 无效");
  docs.set(d.id, d);
}
for (const d of docs.values()) {
  for (const id of d.related)
    assert(docs.has(id), d.id + " 引用了不存在的 " + id);
  if (d.parent) assert(docs.has(d.parent), d.id + " 主问题不存在 " + d.parent);
  for (const id of d.followups || [])
    assert(docs.has(id), d.id + " 追问不存在 " + id);
  if (d.parent)
    assert(
      (docs.get(d.parent).followups || []).includes(d.id),
      d.id + " 未登记在主问题的 followups 中",
    );
}
console.log("内容结构、专题与关联校验通过，共 " + docs.size + " 条。");
