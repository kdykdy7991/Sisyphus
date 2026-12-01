import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const docs = new Map();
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
  docs.set(d.id, d);
}
for (const d of docs.values())
  for (const id of d.related)
    assert(docs.has(id), d.id + " 引用了不存在的 " + id);
console.log("内容结构和关联校验通过，共 " + docs.size + " 条。");
