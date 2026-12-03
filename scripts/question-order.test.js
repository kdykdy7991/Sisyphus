import { strict as assert } from "node:assert";
import { test } from "node:test";
import { newestQuestions } from "../question-order.js";

test("按更新日期倒序，缺失时使用原日期，同日保留原顺序", () => {
  const items = [{ id: "a", date: "2026-01-01" }, { id: "b", date: "2025-01-01", updatedAt: "2026-02-01" },
    { id: "c", date: "2026-02-01" }];
  assert.deepEqual(newestQuestions(items).map((item) => item.id), ["b", "c", "a"]);
  assert.deepEqual(items.map((item) => item.id), ["a", "b", "c"]);
});
