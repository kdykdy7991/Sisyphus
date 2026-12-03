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
