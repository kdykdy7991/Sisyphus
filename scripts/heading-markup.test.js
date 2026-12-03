import { strict as assert } from "node:assert";
import { test } from "node:test";
import { answerHeading, headingMarkup } from "../heading-markup.js";

test("仅将三级标题的多级编号单独标记", () => {
  assert.equal(headingMarkup("2.2 为什么使用 Agent？", 3), '<span class="heading-number">2.2</span> 为什么使用 Agent？');
  assert.equal(headingMarkup("2.2 标题", 2), "2.2 标题");
  assert.equal(headingMarkup("没有编号的标题", 3), "没有编号的标题");
  assert.equal(headingMarkup("2. 深入理解", 2), '<span class="chapter-number">02</span> 深入理解');
  assert.equal(answerHeading("回答\n\n## 2. 深入理解\n"), "1. 面试回答");
  assert.equal(answerHeading("回答\n\n## 深入理解\n"), "参考回答");
});
