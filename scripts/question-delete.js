import { mkdir, mkdtemp, readFile, realpath, unlink, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { Marked } from "marked";
import { internalDocId, isAnswerHeading } from "../content-links.js";
import { atomicWrite } from "./atomic-content.js";

const markdown = new Marked({ gfm: true });

export class QuestionDeleteError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

function removeId(meta, key, id) {
  if (!meta[key]?.includes(id)) return false;
  meta[key] = meta[key].filter((value) => value !== id);
  return true;
}

function unlinkMarkdown(body, id) {
  if (!body.includes(id)) return body;
  const source = body.replace(/\r\n/g, "\n");
  const edits = [];
  let cursor = 0;
  let located = true;
  for (const block of markdown.lexer(source)) {
    const start = source.indexOf(block.raw, cursor);
    if (start < 0) located = false;
    else cursor = start + block.raw.length;
    const links = new Map();
    markdown.walkTokens([block], (token) => {
      if (token.type !== "link" || internalDocId(token.href) !== id) return;
      const count = links.get(token.raw)?.count || 0;
      links.set(token.raw, { count: count + 1, label: token.text });
    });
    if (!links.size) continue;
    if (!located) throw new QuestionDeleteError("无法准确定位正文链接，请先手动解除此处引用。");
    let text = block.raw;
    for (const [raw, { count, label }] of links) {
      if (text.split(raw).length - 1 !== count)
        throw new QuestionDeleteError("正文链接与代码或原文中的相同文字重叠，请先手动解除此处引用。");
      text = text.replaceAll(raw, () => label);
    }
    edits.push({ start, end: cursor, text });
  }
  if (!edits.length) return body;
  let output = source;
  for (const { start, end, text } of edits.reverse()) output = output.slice(0, start) + text + output.slice(end);
  let dangling = false;
  const tokens = markdown.lexer(output);
  markdown.walkTokens(tokens, (token) => {
    if (token.type === "link" && internalDocId(token.href) === id) dangling = true;
  });
  if (dangling) throw new QuestionDeleteError("正文仍有指向该题的链接，请先手动解除此处引用。");
  return body.includes("\r\n") ? output.replaceAll("\n", "\r\n") : output;
}

function updateDocument({ path, raw, meta }, id, timestamp) {
  const next = { ...meta };
  const related = removeId(next, "related", id);
  const followups = removeId(next, "followups", id);
  const parent = next.parent === id;
  if (parent) delete next.parent;
  const newline = raw.indexOf("\n");
  const body = raw.slice(newline + 1);
  let updatedBody;
  try { updatedBody = unlinkMarkdown(body, id); }
  catch (error) {
    if (error instanceof QuestionDeleteError) error.message = `「${meta.title}」：${error.message}`;
    throw error;
  }
  if (!related && !followups && !parent && updatedBody === body) return null;
  if (updatedBody !== body) {
    if (!updatedBody.trim()) throw new QuestionDeleteError(`「${meta.title}」需要手动解除正文中的引用。`);
    if (meta.type === "question") {
      const tokens = markdown.lexer(updatedBody);
      const headings = tokens.filter(isAnswerHeading);
      const answer = tokens.slice(tokens.indexOf(headings[0]) + 1).find((token) => token.type !== "space");
      if (headings.length !== 1 || !answer || (answer.type === "heading" && answer.depth <= 2))
        throw new QuestionDeleteError(`「${meta.title}」需要手动解除正文中的引用。`);
    }
    next.updatedAt = timestamp;
  }
  const eol = raw[newline - 1] === "\r" ? "\r\n" : "\n";
  return { path, raw, updated: JSON.stringify(next) + eol + updatedBody };
}

async function assertCurrent({ path, raw }) {
  if (await realpath(path).catch(() => "") !== path || await readFile(path, "utf8") !== raw)
    throw new QuestionDeleteError("处理期间有文档已更新，请重新确认删除。");
}

export async function deleteQuestion(root, question, documents) {
  const id = question.meta.id;
  const timestamp = new Date().toISOString();
  const changes = documents.filter((doc) => doc !== question).map((doc) => updateDocument(doc, id, timestamp)).filter(Boolean);
  for (const name of ["tracks.json", "projects.json"]) {
    const path = join(root, name);
    const raw = await readFile(path, "utf8");
    const groups = JSON.parse(raw);
    let changed = false;
    for (const group of Object.values(groups)) {
      if (removeId(group, "questions", id)) changed = true;
      if (removeId(group, "related", id)) changed = true;
    }
    if (changed) changes.push({ path, raw, updated: JSON.stringify(groups, null, 2) + "\n" });
  }

  const privateRoot = join(root, "private");
  const trashRoot = join(privateRoot, "deleted-questions");
  for (const directory of [privateRoot, trashRoot]) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    if (await realpath(directory) !== directory) throw new QuestionDeleteError("删除归档目录无效。");
  }
  const backup = await mkdtemp(join(trashRoot, `${id}-${timestamp.slice(0, 10)}-`));
  for (const entry of [question, ...changes]) {
    await assertCurrent(entry);
    const copy = join(backup, relative(root, entry.path));
    await mkdir(dirname(copy), { recursive: true, mode: 0o700 });
    await writeFile(copy, entry.raw, { flag: "wx", mode: 0o600, flush: true });
  }

  const applied = [];
  try {
    for (const change of changes) {
      await assertCurrent(change);
      await atomicWrite(change.path, change.updated, true);
      applied.push(change);
    }
    await assertCurrent(question);
    await unlink(question.path);
  } catch (error) {
    const rollbackErrors = [];
    for (const change of applied.reverse()) {
      try {
        await assertCurrent({ path: change.path, raw: change.updated });
        await atomicWrite(change.path, change.raw, true);
      } catch (failure) { rollbackErrors.push(failure); }
    }
    if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], `删除未能完整撤回，原文件备份在 ${backup}。`);
    throw error;
  }
}
