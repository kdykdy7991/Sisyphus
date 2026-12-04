import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, realpath, rm, stat } from "node:fs/promises";
import { basename, extname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import { idPattern, internalDocId, isAnswerHeading, publicAsset } from "../content-links.js";
import { archiveCategory, archiveAliases } from "../project-archives.js";
import { questionStages } from "./question-stages.js";
import { atomicWrite } from "./atomic-content.js";

const markdown = new Marked({ gfm: true });
const readZip = fileURLToPath(new URL("./question-zip.py", import.meta.url));
const hash = (data) => createHash("sha256").update(data).digest("hex");
const images = /\.(?:svg|png|jpe?g|gif|webp|avif)$/i;

export class QuestionImportError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

function unpack(archive) {
  return new Promise((resolve, reject) => {
    const child = execFile("python3", [readZip], { timeout: 10000, maxBuffer: 40 * 1024 * 1024 }, (error, stdout) => {
      if (error) {
        reject(error.code === "ENOENT" ? new QuestionImportError("导入功能需要 Python 3。", 503) : new QuestionImportError("ZIP 解析失败或超时。"));
        return;
      }
      try {
        const result = JSON.parse(stdout);
        if (!result.entries) throw new QuestionImportError(result.message || "无法读取 ZIP。");
        resolve(new Map(Object.entries(result.entries)));
      } catch (failure) { reject(failure); }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(archive);
  });
}

function parseQuestion(path, text) {
  const source = text.replace(/\r\n?/g, "\n").trim();
  const newline = source.indexOf("\n");
  let meta = {};
  let body = source;
  if (source.startsWith("{")) {
    try { meta = JSON.parse(source.slice(0, newline)); }
    catch { throw new QuestionImportError(`${path} 的首行 JSON 无法读取。`); }
    if (!meta || Array.isArray(meta) || typeof meta !== "object" || (meta.type && meta.type !== "question"))
      throw new QuestionImportError(`${path} 不是题目文档。`);
    body = source.slice(newline + 1).trimStart();
  }
  const heading = markdown.lexer(body)[0];
  const title = meta.title ?? (heading?.type === "heading" && heading.depth === 1 ? heading.text : "");
  if (typeof title !== "string" || !title.trim() || /[\r\n]/.test(title))
    throw new QuestionImportError(`${path} 缺少题目标题。请使用一级标题或首行 JSON 的 title。`);
  if (heading?.type === "heading" && heading.depth === 1) body = body.slice(heading.raw.length).trimStart();
  const embeddedId = /^\x60(q-[a-z0-9-]+)\x60[ \t]*(?:\r?\n|$)/.exec(body);
  if (embeddedId) body = body.slice(embeddedId[0].length).trimStart();
  const name = posix.basename(path, posix.extname(path));
  const id = meta.id ?? embeddedId?.[1] ?? (/^q-[a-z0-9-]+$/.test(name) ? name : undefined);
  if (id !== undefined && (typeof id !== "string" || !idPattern.test(id) || id.length > 120 || Object.hasOwn(archiveAliases, id)))
    throw new QuestionImportError(`${path} 的题目 ID 无效。`);

  const tokens = markdown.lexer(body);
  const headings = tokens.filter((token) => token.type === "heading" && token.depth === 2 &&
    /^(?:\d+[.、．)]\s*)?(?:参考回答|参考答案|面试回答|回答|答案)$/.test(token.text.trim()));
  const answer = headings[0];
  const answerStart = tokens.slice(tokens.indexOf(answer) + 1).find((token) => token.type !== "space");
  if (headings.length !== 1 || !answerStart || (answerStart.type === "heading" && answerStart.depth <= 2))
    throw new QuestionImportError(`${path} 需要一个带正文的二级「参考回答」或「面试回答」标题。`);
  // Locate the heading through the token order so identical text inside code stays intact.
  const offset = tokens.slice(0, tokens.indexOf(answer)).reduce((start, token) => body.indexOf(token.raw, start) + token.raw.length, 0);
  const start = body.indexOf(answer.raw, offset);
  if (start < 0) throw new QuestionImportError(`${path} 无法定位参考回答。`);
  body = body.slice(0, start) + "## 参考回答\n\n" + body.slice(start + answer.raw.length).trimStart();
  return { id, title: title.trim(), path, body, meta };
}

function questionBody(question, entries, assets, publicIds) {
  let body = question.body;
  const directory = posix.dirname(question.path);
  const edits = [];
  let cursor = 0;
  for (const token of markdown.lexer(body)) {
    const offset = body.indexOf(token.raw, cursor);
    if (offset < 0) throw new QuestionImportError(`${question.path} 的 Markdown 格式无法保留。`);
    cursor = offset + token.raw.length;
    let raw = token.raw;
    markdown.walkTokens([token], (part) => {
      if (part.type === "link" && !/^(?:https?:\/\/|mailto:)/i.test(part.href) && !publicIds.has(internalDocId(part.href)))
        throw new QuestionImportError(`${question.path} 引用了不存在的内容：${part.href}`);
      if (part.type !== "image") return;
      if (!part.text.trim()) throw new QuestionImportError(`${question.path} 的图片缺少替代文字。`);
      if (publicAsset(part.href)) {
        assets.references.add(part.href);
        return;
      }
      let asset;
      try { asset = posix.normalize(posix.join(directory, decodeURIComponent(part.href))); }
      catch { throw new QuestionImportError(`${question.path} 的图片路径无效。`); }
      if (/^[/\\]|[:?#]/.test(part.href) || !images.test(asset) || !entries.has(asset))
        throw new QuestionImportError(`${question.path} 的图片不在 ZIP 中：${part.href}`);
      const data = Buffer.from(entries.get(asset), "base64");
      const extension = extname(asset).toLowerCase();
      const href = `/media/q-import-${hash(data).slice(0, 24)}${extension}`;
      assets.files.set(href, data);
      const alt = part.text.replaceAll("\\", "\\\\").replaceAll("[", "\\[").replaceAll("]", "\\]");
      raw = raw.replace(part.raw, () => `![${alt}](${href})`);
    });
    if (raw !== token.raw) edits.push({ offset, length: token.raw.length, raw });
  }
  for (const { offset, length, raw } of edits.reverse()) body = body.slice(0, offset) + raw + body.slice(offset + length);

  for (const [path, code] of entries) {
    const relative = posix.relative(directory, path);
    if (relative.startsWith("../") || !path.endsWith(".py") || !body.includes("\x60" + relative + "\x60")) continue;
    const fence = "\x60".repeat(Math.max(3, ...Array.from(code.matchAll(/\x60+/g), (match) => match[0].length + 1)));
    body += `\n\n## 示例代码 · ${basename(path)}\n\n${fence}python\n${code.trimEnd()}\n${fence}`;
  }
  if (markdown.lexer(body).filter(isAnswerHeading).length !== 1)
    throw new QuestionImportError(`${question.path} 无法规范化参考回答。`);
  return body.trim() + "\n";
}

export async function prepareQuestionImport(root, archive, documents) {
  const entries = await unpack(archive);
  const byTitle = Map.groupBy(documents.filter(({ meta }) => meta.type === "question"), ({ meta }) => meta.title.trim());
  const questions = [...entries].filter(([path]) => /\.md$/i.test(path) && !/^readme\.md$/i.test(posix.basename(path)))
    .map(([path, text]) => {
      const question = parseQuestion(path, text);
      if (question.id) return question;
      const matches = byTitle.get(question.title) || [];
      if (matches.length > 1) throw new QuestionImportError(`${path} 与多道题同名，请明确指定题目 ID。`);
      question.id = matches[0]?.meta.id || "q-import-" + hash(question.title).slice(0, 16);
      return question;
    });
  if (!questions.length || questions.length > 24) throw new QuestionImportError("ZIP 需要包含 1 至 24 个题目 Markdown 文件。");
  const ids = new Set(questions.map(({ id }) => id));
  if (ids.size !== questions.length) throw new QuestionImportError("ZIP 中有重复题目 ID。");
  const current = new Map(documents.map((doc) => [doc.meta.id, doc]));
  const publicIds = new Set([...current.keys(), ...ids]);
  const assets = { files: new Map(), references: new Set() };
  const timestamp = new Date().toISOString();
  const changes = questions.map((question) => {
    const { id, title, meta } = question;
    const previous = current.get(id);
    if (previous && previous.meta.type !== "question") throw new QuestionImportError(`${id} 已被其他类型的文档使用。`);
    const body = questionBody(question, entries, assets, publicIds);
    const summary = markdown.lexer(body).find((token) => token.type === "paragraph")?.text.replace(/\s+/g, " ").slice(0, 120) || title;
    const header = previous ? { ...previous.meta } : {
      id, type: "question", date: timestamp.slice(0, 10),
      category: typeof meta.category === "string" && meta.category.trim() && meta.category !== archiveCategory ? meta.category.trim() : "待分类",
      stage: questionStages.includes(meta.stage) ? meta.stage : "工程实践", status: "initial",
      summary, tags: Array.isArray(meta.tags) ? meta.tags.filter((tag) => typeof tag === "string" && tag.trim()) : [],
      related: Array.isArray(meta.related) ? [...new Set(meta.related)] : [], source: "用户上传的问答整理稿",
    };
    if (header.related.some((link) => !publicIds.has(link))) throw new QuestionImportError(`${id} 的 related 包含不存在的内容 ID。`);
    if (typeof meta.summary === "string" && meta.summary.trim()) header.summary = meta.summary.trim();
    const path = previous?.path || join(root, "content", "question", id + ".md");
    return { id, title, category: header.category, stage: header.stage, body, previous, path,
      raw: JSON.stringify({ ...header, title, updatedAt: timestamp }) + "\n\n" + body };
  });
  for (const href of assets.references) {
    if (assets.files.has(href)) continue;
    const path = join(root, "public", href);
    if (await realpath(path).catch(() => "") !== path || !(await stat(path)).isFile())
      throw new QuestionImportError(`找不到现有图片：${href}`);
  }
  const revision = hash(JSON.stringify([hash(archive), ...changes.map(({ previous, path }) => [path, previous?.raw])]));
  return { revision, changes, assets: assets.files };
}

export async function publishQuestionImport(root, { changes, assets }) {
  const applied = [];
  try {
    for (const [href, data] of assets) {
      const path = join(root, "public", href);
      try {
        await atomicWrite(path, data, false);
        applied.push({ path, raw: data });
      } catch (error) {
        if (error.code !== "EEXIST" || await realpath(path) !== path || !(await readFile(path)).equals(data)) throw error;
      }
    }
    for (const { path, previous, raw } of changes) {
      if (previous && (await realpath(path).catch(() => "") !== path || await readFile(path, "utf8") !== previous.raw))
        throw new QuestionImportError("题目在导入期间已更新，请重新上传并预览。", 409);
      await atomicWrite(path, raw, Boolean(previous));
      applied.push({ path, previous, raw });
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const { path, previous, raw } of applied.reverse()) {
      try {
        if (await realpath(path).catch(() => "") !== path || !(await readFile(path)).equals(Buffer.from(raw))) continue;
        if (previous) await atomicWrite(path, previous.raw, true);
        else await rm(path, { force: true });
      } catch (failure) { rollbackErrors.push(failure); }
    }
    if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], "题目导入失败，无法完整撤回部分写入。");
    if (error.code === "EEXIST") throw new QuestionImportError("目标文件已存在，请重新预览。", 409);
    throw error;
  }
}
