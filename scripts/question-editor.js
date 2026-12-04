import { createHash, randomUUID } from "node:crypto";
import { readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Marked } from "marked";
import { idPattern, internalDocId, isAnswerHeading, publicAsset } from "../content-links.js";

const endpoint = "/__question-editor";
const documentTypes = ["knowledge", "question", "record", "reference"];
const privateDirs = new Set(["private", "inbox", "sources", "raw", "maintenance"]);
const markdown = new Marked({ gfm: true });
const loopback = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const trimBlankLines = (text) => text.replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, "");
const revisionOf = (text) => createHash("sha256").update(text).digest("hex");

class EditError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function isLocalRequest(req) {
  const host = req.headers.host;
  return loopback.has(req.socket.remoteAddress) &&
    /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host) &&
    req.headers.origin === "http://" + host;
}

async function readRequest(req) {
  const limit = 512 * 1024;
  if (Number(req.headers["content-length"]) > limit) throw new EditError(413, "编辑内容过长。");
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw new EditError(413, "编辑内容过长。");
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (value && typeof value.id === "string" && idPattern.test(value.id) &&
      (value.action === "read" || value.action === "save")) return value;
  } catch {}
  throw new EditError(400, "编辑请求无效。");
}

async function* documents(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory() && !privateDirs.has(entry.name)) yield* documents(path);
    if (entry.isFile() && entry.name.endsWith(".md")) {
      const raw = await readFile(path, "utf8");
      const meta = JSON.parse(raw.slice(0, raw.indexOf("\n")));
      yield { path, raw, meta };
    }
  }
}

async function* content(root, types) {
  for (const type of types) {
    const directory = join(root, "content", type);
    if (await realpath(directory) !== directory) continue;
    yield* documents(directory);
  }
}

export async function questionDocuments(root) {
  const questions = [];
  for await (const { raw, meta } of content(root, ["question"])) {
    if (meta.type === "question") questions.push(raw);
  }
  return questions;
}

export async function ratingDocumentIds(root) {
  const ids = new Set();
  for await (const { meta } of content(root, ["knowledge", "question"])) {
    if (meta.type === "knowledge" || meta.type === "question") ids.add(meta.id);
  }
  return ids;
}

function splitQuestion(raw) {
  const normalized = raw.replace(/\r\n/g, "\n");
  const newline = normalized.indexOf("\n");
  const body = normalized.slice(newline + 1);
  const tokens = markdown.lexer(body);
  const headings = tokens.map((token, index) => isAnswerHeading(token) ? index : -1).filter((index) => index >= 0);
  if (headings.length !== 1 || tokens.map((token) => token.raw).join("") !== body)
    throw new EditError(422, "无法定位唯一的「参考回答」章节。");
  const start = headings[0] + 1;
  const end = tokens.findIndex((token, index) => index >= start && token.type === "heading" && token.depth <= 2);
  const rawText = (token) => token.raw;
  return {
    before: tokens.slice(0, start).map(rawText).join(""),
    answer: trimBlankLines(tokens.slice(start, end === -1 ? tokens.length : end).map(rawText).join("")),
    after: end === -1 ? "" : tokens.slice(end).map(rawText).join(""),
  };
}

async function validateAnswer(root, answer) {
  const tokens = markdown.lexer(answer);
  const links = new Set();
  const assets = new Set();
  if (tokens.some((token) => token.type === "heading" && token.depth <= 2))
    throw new EditError(422, "参考回答内的小标题请使用三级标题（###）或更深的层级。");
  markdown.walkTokens(tokens, (token) => {
    if (token.type === "image") {
      if (!publicAsset(token.href) || !token.text.trim())
        throw new EditError(422, "图片需位于 /media/ 或 /images/，并填写替代文字。");
      assets.add(token.href);
    }
    if (token.type === "link" && !/^(?:https?:\/\/|mailto:)/i.test(token.href)) {
      const id = internalDocId(token.href);
      if (!id) throw new EditError(422, "内部链接请使用 #/doc/内容ID。");
      links.add(id);
    }
  });
  for (const asset of assets) {
    const path = join(root, "public", asset);
    if (await realpath(path).catch(() => "") !== path || !(await stat(path)).isFile())
      throw new EditError(422, "图片不存在：" + asset);
  }
  if (links.size) {
    for await (const { meta } of content(root, documentTypes)) {
      links.delete(meta.id);
      if (!links.size) break;
    }
    if (links.size) throw new EditError(422, "内部链接指向不存在的题目或文章：" + [...links].join("、"));
  }
}

async function saveQuestion(root, question, parts, input) {
  if (input.revision !== revisionOf(question.raw))
    throw new EditError(409, "这道题已在其他窗口或文件中更新。请复制当前编辑内容，关闭窗口后重新打开再合并。");
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const answer = typeof input.answer === "string" ? trimBlankLines(input.answer.replace(/\r\n?/g, "\n")) : "";
  if (!title || !answer.trim() || /[\r\n]/.test(title))
    throw new EditError(422, "请输入单行题目标题和参考回答。");
  if (title === question.meta.title && answer === parts.answer) return;

  const newline = question.raw.indexOf("\n");
  const eol = question.raw[newline - 1] === "\r" ? "\r\n" : "\n";
  const updatedAt = new Date().toISOString();
  const header = JSON.stringify({ ...question.meta, title, updatedAt });
  let body = question.raw.slice(newline + 1);
  if (answer !== parts.answer) {
    await validateAnswer(root, answer);
    body = (parts.before.replace(/\n+$/, "") + "\n\n" + answer +
      (parts.after ? "\n\n" + parts.after : "\n")).replace(/\n/g, eol);
  }
  const edited = header + eol + body;
  if (splitQuestion(edited).after !== parts.after)
    throw new EditError(422, "参考回答影响了后续章节，请检查代码围栏等 Markdown 语法是否闭合。");

  const temp = join(dirname(question.path), ".question-edit-" + randomUUID());
  try {
    const info = await stat(question.path);
    await writeFile(temp, edited, { flag: "wx", mode: info.mode & 0o777 });
    if (await realpath(question.path).catch(() => "") !== question.path ||
      await readFile(question.path, "utf8") !== question.raw)
      throw new EditError(409, "保存时题目文件发生变化，请重新打开编辑。");
    await rename(temp, question.path);
  } finally {
    await rm(temp, { force: true });
  }
}

export function questionEditorMiddleware(root, logger, localOnly = true) {
  const saving = new Set();
  return async (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    try {
      if (req.method !== "POST") throw new EditError(405, "不支持此操作。");
      if (localOnly && !isLocalRequest(req)) throw new EditError(403, "请从本机开发站点打开编辑功能。");
      if (!/^application\/json\b/i.test(req.headers["content-type"]))
        throw new EditError(415, "编辑请求须使用 JSON。");
      const input = await readRequest(req);
      for await (const question of content(root, ["question"])) {
        if (question.meta.id !== input.id || question.meta.type !== "question") continue;
        const parts = splitQuestion(question.raw);
        if (input.action === "read") {
          res.end(JSON.stringify({ title: question.meta.title, answer: parts.answer, revision: revisionOf(question.raw) }));
          return;
        }
        if (saving.has(question.path)) throw new EditError(409, "正在保存这道题，请稍后重试。");
        saving.add(question.path);
        try {
          await saveQuestion(root, question, parts, input);
        } finally {
          saving.delete(question.path);
        }
        res.end(JSON.stringify({ saved: true }));
        return;
      }
      throw new EditError(404, "找不到这道题的 Markdown 文件。");
    } catch (error) {
      res.statusCode = error instanceof EditError ? error.status : 500;
      if (res.statusCode === 500) logger.error(String(error));
      res.end(JSON.stringify({ message: res.statusCode === 500 ? "无法读取或保存题目文件。" : error.message }));
    }
  };
}

export function questionEditor() {
  return {
    name: "local-question-editor",
    apply: "serve",
    async configureServer(server) {
      const root = await realpath(server.config.root);
      server.middlewares.use(endpoint, questionEditorMiddleware(root, server.config.logger));
    },
  };
}
