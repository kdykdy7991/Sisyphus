import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { Marked } from "marked";
import { idPattern, internalDocId, isAnswerHeading, publicAsset } from "../content-links.js";
import { archiveCategory, archiveProjects, archiveAliases } from "../project-archives.js";
import { questionStages } from "./question-stages.js";

const privateDirs = new Set(["private", "inbox", "sources", "raw", "maintenance", "学习资料"]);
const types = ["knowledge", "question", "record", "reference"];
const statuses = ["initial", "needs-research", "verified"];
const docs = new Map();
const assets = new Set();
const markdown = new Marked({ gfm: true });
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const nonempty = (value) => typeof value === "string" && value.trim().length > 0;

function idList(values, field) {
  assert(Array.isArray(values) && values.every((id) => typeof id === "string" && idPattern.test(id)), field + " 必须为 ID 数组");
  assert(new Set(values).size === values.length, field + " 存在重复 ID 或顺序冲突");
}

async function loadDirectory(dir, type) {
  assert.equal(await realpath(dir), resolve(dir), dir + " 禁止符号链接");
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const path = dir + "/" + entry.name;
    assert(!entry.isSymbolicLink(), path + " 禁止符号链接");
    if (entry.isDirectory()) {
      assert(!privateDirs.has(entry.name), path + " 不能存放原始资料");
      await loadDirectory(path, type);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    await loadDoc(path, type);
  }
}

async function loadDoc(path, type) {
  const raw = await readFile(path, "utf8");
  const newline = raw.indexOf("\n");
  assert(newline >= 0, path + " 缺少正文");
  let d;
  try { d = JSON.parse(raw.slice(0, newline)); }
  catch (error) { throw new Error(path + " 首行 JSON 无效", { cause: error }); }
  assert(isObject(d), path + " 首行必须为 JSON 对象");
  for (const field of ["id", "title", "category", "summary"])
    assert(nonempty(d[field]), path + " 缺少 " + field);
  assert.match(d.id, idPattern, path + " ID 格式无效");
  assert(!docs.has(d.id), path + " 重复 ID " + d.id);
  assert.equal(d.type, type, path + " 类型与目录不符");
  if (d.category === archiveCategory || Object.hasOwn(d, "archiveProject"))
    assert(type === "knowledge" && d.category === archiveCategory && typeof d.archiveProject === "string" &&
      Object.hasOwn(archiveProjects, d.archiveProject), path + " 项目档案分类无效");
  assert(typeof d.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date) &&
    !Number.isNaN(Date.parse(d.date)) && new Date(d.date).toISOString().startsWith(d.date), path + " 日期无效");
  if (Object.hasOwn(d, "updatedAt")) assert(typeof d.updatedAt === "string" &&
    (/^\d{4}-\d{2}-\d{2}$/.test(d.updatedAt) || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(d.updatedAt)) &&
    !Number.isNaN(Date.parse(d.updatedAt)) && new Date(d.updatedAt).toISOString().startsWith(d.updatedAt), path + " 更新日期无效");
  assert(Array.isArray(d.tags) && d.tags.every(nonempty), path + " 标签字段无效");
  assert(!["track", "trackOrder", "project"].some((field) => Object.hasOwn(d, field)), path + " 请在专题或项目 JSON 中编排题目");
  idList(d.related, path + " related");
  if (type === "record") {
    for (const field of ["company", "role", "round", "result"])
      assert(nonempty(d[field]), path + " 缺少 " + field + "，未知时填未记录");
    if (Object.hasOwn(d, "answerRefs")) {
      assert(Array.isArray(d.answerRefs), path + " answerRefs 必须为数组");
      const seenRefs = new Set();
      for (const ref of d.answerRefs) {
        assert(isObject(ref) && typeof ref.id === "string" && idPattern.test(ref.id),
          path + " answerRefs 条目缺少合法 id");
        assert(!seenRefs.has(ref.id), path + " answerRefs 存在重复问答 id " + ref.id);
        seenRefs.add(ref.id);
        assert(Array.isArray(ref.questions) && ref.questions.length > 0 &&
          ref.questions.every((n) => Number.isInteger(n) && n > 0),
          path + " answerRefs.questions 必须为原始问题编号数组：" + ref.id);
      }
    }
  }
  if (Object.hasOwn(d, "simulated")) assert.equal(typeof d.simulated, "boolean", path + " simulated 无效");
  for (const field of ["source", "factStatus"])
    if (Object.hasOwn(d, field)) assert(nonempty(d[field]), path + " " + field + " 无效");

  const body = raw.slice(newline + 1);
  const tokens = markdown.lexer(body);
  assert(body.trim(), path + " 正文为空");
  if (type === "question") {
    const headings = tokens.filter(isAnswerHeading);
    assert.equal(headings.length, 1, path + " 需要一个 ## 参考回答 章节");
    const next = tokens.slice(tokens.indexOf(headings[0]) + 1).find((token) => token.type !== "space");
    assert(next && !(next.type === "heading" && next.depth <= 2), path + " 参考回答为空");
    assert(questionStages.includes(d.stage), path + " 考查层次无效");
    if (Object.hasOwn(d, "status")) assert(statuses.includes(d.status), path + " 答案状态无效");
    if (Object.hasOwn(d, "parent"))
      assert(typeof d.parent === "string" && idPattern.test(d.parent), path + " parent 无效");
    if (Object.hasOwn(d, "followups")) idList(d.followups, path + " followups");
  } else {
    assert(!["parent", "followups", "stage", "status"].some((field) => Object.hasOwn(d, field)), path + " 使用了面试题专属字段");
  }

  const links = [];
  markdown.walkTokens(tokens, (token) => {
    if (token.type === "image") {
      assert(publicAsset(token.href), path + " 图片须位于 /media/ 或 /images/：" + token.href);
      assert(nonempty(token.text), path + " 图片缺少替代文字：" + token.href);
      assets.add(token.href);
    }
    if (token.type === "link" && !/^(?:https?:\/\/|mailto:)/i.test(token.href)) {
      const id = internalDocId(token.href);
      assert(id, path + " 内部链接必须使用内容 ID：" + token.href);
      links.push(id);
    }
  });
  docs.set(d.id, { ...d, links, path });
}

async function checkSequences(file, reservedId) {
  const groups = JSON.parse(await readFile(file, "utf8"));
  assert(isObject(groups), file + " 必须为 JSON 对象");
  for (const [id, group] of Object.entries(groups)) {
    const field = file + " " + id;
    assert(idPattern.test(id), field + " ID 无效");
    assert(isObject(group) && nonempty(group.title), field + " 缺少 title");
    if (Object.hasOwn(group, "section"))
      assert(file === "tracks.json" && id !== reservedId && !group.mergedInto &&
        nonempty(group.section) && group.section === group.section.trim() && !/[\r\n]/.test(group.section),
        field + " 分组名称须为非空单行文本");
    if (id === reservedId) {
      assert(group.title === "其他技术问题" && !Object.hasOwn(group, "mergedInto"), field + " 保留专题定义无效");
    }
    idList(group.questions, field + " questions");
    for (const q of group.questions)
      assert(docs.get(q)?.type === "question", field + " 引用了不存在的题目或非题目 " + q);
    if (Object.hasOwn(group, "mergedInto")) {
      const target = group.mergedInto;
      assert(file === "tracks.json" && typeof target === "string" && idPattern.test(target) &&
        target !== id && Object.hasOwn(groups, target) && isObject(groups[target]) &&
        !Object.hasOwn(groups[target], "mergedInto"),
        field + " 合并目标须为直接可访问的其他专题");
      assert(Array.isArray(groups[target].questions) && group.questions.every((id) => groups[target].questions.includes(id)),
        field + " 合并目标缺少原题目");
    }
    if (Object.hasOwn(group, "related")) {
      assert(file === "tracks.json", field + " 不支持 related");
      idList(group.related, field + " related");
      for (const ref of group.related) assert(docs.has(ref), field + " 关联不存在 " + ref);
    }
  }
}

for (const type of types) await loadDirectory("content/" + type, type);
for (const [old, target] of Object.entries(archiveAliases))
  assert(idPattern.test(old) && !docs.has(old) && docs.get(target)?.category === archiveCategory,
    "项目档案旧链接无效：" + old + " → " + target);
for (const d of docs.values()) {
  for (const id of [...d.related, ...d.links]) assert(docs.has(id), d.path + " 引用不存在 " + id);
  for (const ref of d.answerRefs ?? []) {
    assert(docs.has(ref.id), d.path + " answerRefs 引用不存在 " + ref.id);
    assert(docs.get(ref.id).type === "question", d.path + " answerRefs 必须指向面试问答 " + ref.id);
  }
  if (d.parent) assert(docs.get(d.parent)?.followups?.includes(d.id),
    d.path + " 主问题不存在或未登记此追问 " + d.parent);
  for (const id of d.followups ?? []) assert(docs.get(id)?.type === "question" && docs.get(id).parent === d.id,
    d.path + " 追问不存在或 parent 未指回 " + id);
}
for (const d of docs.values()) {
  const visited = new Set();
  for (let item = d; item; item = docs.get(item.parent)) {
    assert(!visited.has(item.id), d.path + " 存在追问循环 " + item.id);
    visited.add(item.id);
  }
}
for (const href of assets) {
  const asset = resolve("public" + href);
  assert.equal(await realpath(asset).catch(() => ""), asset, "静态资源不存在或为符号链接 " + href);
  assert((await stat(asset)).isFile(), "静态资源不是文件 " + href);
}
async function findUnreferencedMedia(directory = "media") {
  const unused = [];
  for (const entry of await readdir("public/" + directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const path = directory + "/" + entry.name;
    if (entry.isDirectory()) unused.push(...await findUnreferencedMedia(path));
    else if (!assets.has("/" + path)) unused.push("public/" + path);
  }
  return unused;
}

for (const path of (await findUnreferencedMedia()).sort())
  console.warn("正式内容未引用的媒体资源：" + path);

await checkSequences("tracks.json", "other");
await checkSequences("projects.json");
console.log("内容结构、专题、项目与引用校验通过，共 " + docs.size + " 条。");
