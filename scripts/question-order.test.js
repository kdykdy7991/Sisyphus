import { strict as assert } from "node:assert";
import { test } from "node:test";
import { sortQuestions } from "../question-order.js";

test("按更新日期倒序，缺失时使用原日期，同日保留原顺序", () => {
  const items = [{ id: "a", date: "2026-01-01" }, { id: "b", date: "2025-01-01", updatedAt: "2026-02-01" },
    { id: "c", date: "2026-02-01" }];
  const ratings = new Map([["a", 5], ["b", 1]]);
  assert.deepEqual(sortQuestions(items, "", ratings).map((item) => item.id), ["b", "c", "a"]);
  assert.deepEqual(sortQuestions(items, "time-asc", ratings).map((item) => item.id), ["a", "b", "c"]);
  assert.deepEqual(sortQuestions(items, "rating-asc", ratings).map((item) => item.id), ["b", "a", "c"]);
  assert.deepEqual(sortQuestions(items, "rating-desc", ratings).map((item) => item.id), ["a", "b", "c"]);
  assert.deepEqual(items.map((item) => item.id), ["a", "b", "c"]);
});

test("同一天按具体更新时间排序，只有日期的旧数据仍可排序", () => {
  const items = [{ id: "old", date: "2026-12-03", updatedAt: "2026-12-03" },
    { id: "later", date: "2026-12-01", updatedAt: "2026-12-03T05:20:33.000Z" },
    { id: "earlier", date: "2026-12-01", updatedAt: "2026-12-03T02:00:00.000Z" }];
  assert.deepEqual(sortQuestions(items, "", new Map()).map((item) => item.id), ["later", "earlier", "old"]);
});
