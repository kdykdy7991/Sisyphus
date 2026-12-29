import { Marked } from "marked";
import DOMPurify from "dompurify";
import katex from "katex";
import "katex/dist/katex.min.css";
import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";
import mermaidURL from "mermaid/dist/mermaid.min.js?url";
import { icon } from "./icons.js";
import { docHref, internalDocId, isAnswerHeading, publicAsset } from "./content-links.js";
import { editQuestion, questionGroupsControl, questionGroupsDialog } from "./question-organizer-ui.js";
import { ratingControl } from "./ratings.js";
import { contentId, writeClipboard } from "./content-id.js";
import { answerHeading, headingMarkup } from "./heading-markup.js";

for (const [name, grammar] of Object.entries({
  python,
  javascript,
  json,
  bash,
}))
  hljs.registerLanguage(name, grammar);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
const themeVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
function mathToken(level, name, regex, delimiter) {
  return {
    name,
    level,
    start: (src) => src.indexOf(delimiter),
    tokenizer(src) {
      const match = regex.exec(src);
      if (match) return { type: name, raw: match[0], text: match[1].trim() };
    },
    renderer(token) {
      return (
        '<span class="reader-math" data-display="' +
        (level === "block") +
        '">' +
        esc(token.text) +
        "</span>"
      );
    },
  };
}
const keyEmphasis = {
  name: "keyEmphasis",
  level: "inline",
  start: (src) => src.indexOf("=="),
  tokenizer(src) {
    const match = /^==([^=\n]+)==/.exec(src);
    if (match) return { type: "keyEmphasis", raw: match[0], text: match[1] };
  },
  renderer(token) {
    return '<strong class="r-key">' + esc(token.text) + "</strong>";
  },
};
const md = new Marked({
  gfm: true,
  hooks: {
    processAllTokens(tokens) {
      for (let i = 0; i < tokens.length - 2; i++) {
        const [paragraph, space, caption] = tokens.slice(i, i + 3);
        const image = paragraph.tokens?.[0];
        if (paragraph.type !== "paragraph" || paragraph.tokens.length !== 1 ||
            image?.type !== "image" || !publicAsset(image.href) || space.type !== "space" ||
            caption.type !== "blockquote" || !/^\*\*[^*\n]+\*\*。/.test(caption.text)) continue;
        tokens.splice(i, 3, {
          type: "captionedFigure",
          image,
          tokens: caption.tokens,
        });
      }
      return tokens;
    },
  },
  extensions: [
    mathToken("block", "displayMath", /^\$\$([\s\S]+?)\$\$(?:\n|$)/, "$$"),
    mathToken("inline", "inlineMath", /^\$(?!\$)([^$\n]+?)\$/, "$"),
    keyEmphasis,
    {
      name: "captionedFigure",
      renderer({ image, tokens }) {
        return '<figure class="r-figure">' + this.parser.parseInline([image]) +
          "<figcaption>" + this.parser.parse(tokens) + "</figcaption></figure>";
      },
    },
  ],
  renderer: {
    heading({ tokens, depth }) {
      return `<h${depth}>${headingMarkup(this.parser.parseInline(tokens), depth)}</h${depth}>`;
    },
    html({ text }) {
      return esc(text);
    },
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      const id = internalDocId(href);
      if (!id && !/^(?:https?:\/\/|mailto:)/i.test(href)) return label;
      return `<a href="${esc(id ? docHref(id) : href)}"${title ? ` title="${esc(title)}"` : ""}${id ? "" : ' rel="noreferrer noopener"'}>${label}</a>`;
    },
    image({ href, text }) {
      if (!publicAsset(href)) return esc(text);
      return (
        '<button class="r-image" aria-label="放大图片"><img loading="lazy" src="' +
        esc(href) +
        '" alt="' +
        esc(text) +
        '"></button>'
      );
    },
    code({ lang, text }) {
      const language = (lang || "").split(/\s+/)[0];
      if (language === "mermaid")
        return (
          '<figure class="r-diagram"><pre>' + esc(text) + "</pre></figure>"
        );
      const code = hljs.getLanguage(language)
        ? hljs.highlight(text, { language }).value
        : esc(text);
      return (
        '<div class="r-code"><div><small>' +
        esc(language || "text") +
        "</small><button data-copy>复制代码</button></div><pre><code>" +
        code +
        "</code></pre></div>"
      );
    },
  },
});
export function prose(body) {
  return DOMPurify.sanitize(md.parse(body), {
    FORBID_TAGS: ["style", "form", "iframe", "svg"],
    FORBID_ATTR: ["style"],
  });
}
function questionParts(d) {
  const tokens = md.lexer(d.body);
  const at = tokens.findIndex(isAnswerHeading);
  if (at < 0) return ["", d.body];
  const raw = (token) => token.raw;
  return [tokens.slice(0, at).map(raw).join(""), tokens.slice(at + 1).map(raw).join("")];
}
// 只取「参考回答」正文，到下一个二级标题为止，便于复用带多个章节的问答。
function answerBody(q) {
  const tokens = md.lexer(q.body);
  const at = tokens.findIndex(isAnswerHeading);
  if (at < 0) return "";
  const out = [];
  for (let i = at + 1; i < tokens.length; i++) {
    if (tokens[i].type === "heading" && tokens[i].depth <= 2) break;
    out.push(tokens[i].raw);
  }
  return out.join("");
}
function recordAnswerRefs(d, docs) {
  const refs = d.answerRefs;
  if (!Array.isArray(refs) || !refs.length) return "";
  const seen = new Set();
  const blocks = [];
  for (const ref of refs) {
    if (!ref || typeof ref.id !== "string" || seen.has(ref.id)) continue;
    const q = docs.find((item) => item.id === ref.id);
    if (!q || typeof q.body !== "string") continue;
    seen.add(ref.id);
    const answer = answerBody(q);
    if (!answer.trim()) continue;
    const labels = (Array.isArray(ref.questions) ? ref.questions : []).map((n) => "Q" + n).join("、") || "回答 " + (blocks.length + 1);
    blocks.push(`<article class="r-answer-ref">
      <h3><span>${esc(labels)}</span> <a href="${docHref(q.id)}">${esc(q.title)}</a></h3>
      <div class="r-prose answer-text">${prose(answer)}</div>
      <button type="button" class="answer-toc-back">返回目录</button>
    </article>`);
  }
  if (!blocks.length) return "";
  return `<section class="r-prose r-answer-refs"><h2>参考回答</h2>${blocks.join("")}</section>`;
}
function questionAnswer(d, docs, { ancestors = [] } = {}) {
  const [prompt, answer] = questionParts(d);
  const path = [...ancestors, d.id];
  const followups = (d.followups || []).map((id) => docs.find((item) => item.id === id))
    .filter((item) => item && !path.includes(item.id));
  return `${prompt.trim() ? `<div class="r-prose question-prompt">${prose(prompt)}</div>` : ""}
    <div class="r-prose answer-text"><h2>${headingMarkup(answerHeading(answer), 2)}</h2>${prose(answer)}</div>
    ${followups.length ? `<section class="r-follow" aria-label="连续追问"><p class="follow-label">连续追问</p>
      <ol>${followups.map((item) => `<li class="follow-item">
        <h3><a href="${docHref(item.id)}">${esc(item.title.replace(/^追问[：:]/, ""))}</a></h3>
        ${ratingControl(item.id)}
        ${questionAnswer(item, docs, { ancestors: path })}
      </li>`).join("")}</ol></section>` : ""}`;
}
const questionEditorDialog = `<dialog class="question-editor" aria-labelledby="question-editor-title">
  <form>
    <h2 id="question-editor-title">编辑题目</h2>
    <label>题目标题<input name="title" type="text" required></label>
    <label>参考回答<textarea name="answer" rows="12" required aria-describedby="question-editor-help"></textarea></label>
    <p id="question-editor-help">支持 Markdown，回答内的小标题从 ### 开始。</p>
    <p class="question-editor-status" role="status" aria-live="polite" hidden></p>
    <div class="question-editor-actions">
      <button type="button" class="mode-button" data-cancel>取消</button>
      <button type="submit" class="mode-button" disabled>保存</button>
    </div>
  </form>
</dialog>`;
const questionDeleteDialog = `<dialog class="question-editor" data-delete-dialog aria-labelledby="question-delete-title">
  <form>
    <h2 id="question-delete-title">删除题目？</h2>
    <p data-delete-title></p>
    <p>题目将移入私有归档。追问会保留，指向这道题的链接会解除。</p>
    <p class="question-editor-status" role="status" aria-live="polite" hidden></p>
    <div class="question-editor-actions">
      <button type="button" class="mode-button" data-cancel autofocus>取消</button>
      <button type="submit" class="mode-button" disabled>确认删除</button>
    </div>
  </form>
</dialog>`;

function mountQuestionEditor(button, dialog, id) {
  const form = dialog.querySelector("form");
  const { title, answer } = form.elements;
  const save = form.querySelector('[type="submit"]');
  const cancel = form.querySelector("[data-cancel]");
  const status = form.querySelector("[role=status]");
  let revision;
  let busy = false;
  const showStatus = (message = "") => {
    status.textContent = message;
    status.hidden = !message;
  };
  button.onclick = async () => {
    revision = undefined;
    busy = true;
    title.disabled = answer.disabled = save.disabled = cancel.disabled = true;
    form.reset();
    showStatus("正在读取题目…");
    dialog.showModal();
    try {
      const current = await editQuestion(id, { action: "read" });
      title.value = current.title;
      answer.value = current.answer;
      revision = current.revision;
      title.disabled = answer.disabled = save.disabled = false;
      showStatus();
      title.focus();
    } catch (error) {
      showStatus(error.message);
    } finally {
      busy = cancel.disabled = false;
      if (!revision) cancel.focus();
    }
  };
  cancel.onclick = () => dialog.close();
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!revision || busy) return;
    busy = true;
    title.readOnly = answer.readOnly = save.disabled = cancel.disabled = true;
    showStatus("正在保存…");
    try {
      await editQuestion(id, { action: "save", title: title.value, answer: answer.value, revision });
      location.reload();
    } catch (error) {
      showStatus(error.message);
      busy = title.readOnly = answer.readOnly = save.disabled = cancel.disabled = false;
    }
  };
}

function mountQuestionDelete(button, dialog, id, destination) {
  const form = dialog.querySelector("form");
  const status = dialog.querySelector('[role="status"]');
  const cancel = dialog.querySelector("[data-cancel]");
  const confirm = dialog.querySelector('[type="submit"]');
  const title = dialog.querySelector("[data-delete-title]");
  let revision;
  let deleting = false;
  const showStatus = (message = "") => {
    status.textContent = message;
    status.hidden = !message;
  };
  button.onclick = async () => {
    revision = undefined;
    title.textContent = "";
    confirm.disabled = cancel.disabled = true;
    showStatus("正在核对题目…");
    dialog.showModal();
    try {
      const current = await editQuestion(id, { action: "delete-info" });
      title.textContent = current.title;
      revision = current.revision;
      confirm.disabled = false;
      showStatus();
    } catch (error) { showStatus(error.message); }
    finally { cancel.disabled = false; cancel.focus(); }
  };
  cancel.onclick = () => dialog.close();
  dialog.addEventListener("cancel", (event) => {
    if (deleting || cancel.disabled) event.preventDefault();
  });
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!revision || deleting) return;
    deleting = confirm.disabled = cancel.disabled = true;
    showStatus("正在归档并删除…");
    try {
      await editQuestion(id, { action: "delete", revision });
      history.replaceState(null, "", destination);
      location.reload();
    } catch (error) {
      revision = undefined;
      deleting = cancel.disabled = false;
      showStatus(error.message);
      cancel.focus();
    }
  };
}

export function renderReader(d, docs, api, directory, organize) {
  const question = d.type === "question";
  const editable = window.questionEditing && question;
  const parent = docs.find((item) => item.id === d.parent);
  const { items: book = [], context, backHref, backLabel } = directory || {};
  const position = book.indexOf(d);
  const showPager = position >= 0 && book.length > 1;
  const pageLink = (item, direction, label) => item
    ? `<a class="icon-button" rel="${direction}" aria-label="${label}" title="${label}" href="${docHref(item.id)}${context ? "?" + context : ""}">${icon("chev", 16)}</a>`
    : `<button class="icon-button" type="button" aria-label="${label}" disabled>${icon("chev", 16)}</button>`;
  const toc = !question && (d.answerRefs?.length || (d.body.match(/^##[ \t]+/gm) || []).length >= 3);
  const facts = d.type === "record" ? `<dl class="r-record-facts">${[
    ["日期", d.date], ["公司", d.company], ["岗位", d.role], ["轮次", d.round], ["结果", d.result],
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value || "未记录")}</dd></div>`).join("")}</dl>` : "";
  return `<div class="reader${toc ? " has-toc" : ""}">
    ${parent ? `<nav class="parent-reference" aria-label="主问题"><a class="reader-back" href="${docHref(parent.id)}">${icon("back")}<span>返回主问题：${esc(parent.title)}</span></a></nav>` : ""}
    <header class="r-head">
      ${backHref || showPager ? `<div class="r-head-nav">
        ${backHref ? `<a class="reader-back" href="${esc(backHref)}">${icon("back", 16)}<span>${esc(backLabel)}</span></a>` : ""}
        ${showPager ? `<nav class="r-next" aria-label="连续阅读">
          ${pageLink(book[position - 1], "prev", question ? "上一题" : "上一篇")}
          <span aria-label="第 ${position + 1} 项，共 ${book.length} 项">${position + 1} / ${book.length}</span>
          ${pageLink(book[position + 1], "next", question ? "下一题" : "下一篇")}
        </nav>` : ""}
      </div>` : ""}
      <h1>${esc(d.title)}</h1>
      <div class="r-head-actions">
        ${question || d.type === "knowledge" ? ratingControl(d.id) : ""}
        <div class="r-tools">
          ${contentId(d.id)}
          <button class="icon-button" data-fav aria-label="收藏" title="收藏" aria-pressed="${!!api.fav(d.id)}">${icon("bookmark")}</button>
          ${editable ? `<button type="button" class="icon-button" data-edit-question aria-label="编辑题目" title="编辑题目">${icon("edit")}</button>` : ""}
          ${organize ? questionGroupsControl : ""}
          ${editable ? '<button type="button" class="mode-button" data-delete-question>删除题目</button>' : ""}
        </div>
      </div>
    </header>
    ${toc ? '<nav class="r-toc" aria-label="本篇目录"><p class="toc-title">本篇目录</p><div class="toc-links"></div></nav>' : ""}
    <div class="r-paper">
      ${facts}
      ${question ? questionAnswer(d, docs) : `<article class="r-prose">${prose(d.body)}</article>${recordAnswerRefs(d, docs)}`}
    </div>
    ${editable ? questionEditorDialog + questionDeleteDialog : ""}
    ${organize ? questionGroupsDialog : ""}
  </div>`;
}
async function copyText(text, button, done) {
  button.textContent = await writeClipboard(text) ? done : "请手动复制";
  setTimeout(() => (button.textContent = button.dataset.original || "复制代码"), 1500);
}
let mermaidLoader;
function loadMermaid() {
  if (!mermaidLoader)
    mermaidLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = mermaidURL;
      script.onload = () => resolve(window.mermaid);
      script.onerror = () => {
        mermaidLoader = null;
        reject(new Error("图表组件加载失败"));
      };
      document.head.append(script);
    });
  return mermaidLoader;
}
let diagramId = 0;
function mountThresholdDemo(table) {
  if (table?.rows[0]?.cells[3]?.textContent.trim() !== "准入结果") return;
  const rows = [...table.querySelectorAll("tbody tr")];
  if (!rows.length || rows.some(row => row.cells.length !== 4)) return;
  const relevant = row => row.cells[2].textContent.trim() === "相关";
  const total = rows.filter(relevant).length;
  const panel = document.createElement("div");
  panel.className = "threshold-demo";
  panel.innerHTML = `<label>最低相似度 <strong></strong>
    <input type="range" min="0.20" max="0.90" step="0.01" value="0.66">
    </label><output></output>`;
  table.before(panel);
  const slider = panel.querySelector("input");
  const percent = (hits, count) => count ? Math.round(100 * hits / count) + "%" : "—";
  slider.oninput = () => {
    panel.querySelector("strong").textContent = slider.valueAsNumber.toFixed(2);
    const kept = rows.filter(row => {
      const pass = Number(row.cells[1].textContent) >= slider.valueAsNumber;
      row.cells[3].textContent = pass ? "保留" : "过滤";
      row.classList.toggle("admitted", pass);
      return pass;
    });
    const hits = kept.filter(relevant).length;
    panel.querySelector("output").textContent =
      `保留 ${kept.length} 条　精确率 ${percent(hits, kept.length)}　召回率 ${percent(hits, total)}`;
  };
  slider.oninput();
}
function mountKvCacheCalculator(tables) {
  const table = [...tables].find((t) => t?.rows[0]?.cells[0]?.textContent.trim() === "可编辑参数");
  if (!table) return;
  const panel = document.createElement("div");
  panel.className = "kvcalc";
  panel.innerHTML = `<div class="kvcalc-grid">
    <label>Attention 层数<input type="number" min="1" max="256" step="1" value="32" data-kv="L"></label>
    <label>KV Head 数量<input type="number" min="1" max="256" step="1" value="8" data-kv="Hkv"></label>
    <label>Head Dimension<input type="number" min="1" max="1024" step="1" value="128" data-kv="Dh"></label>
    <label>上下文 Token 数<input type="number" min="1" step="1" value="32768" data-kv="N"></label>
    <label>并发序列数<input type="number" min="1" step="1" value="4" data-kv="B"></label>
    <label>KV Cache 精度<select data-kv="S">
      <option value="4">FP32 · 4 Bytes</option>
      <option value="2" selected>BF16 · 2 Bytes</option>
      <option value="2">FP16 · 2 Bytes</option>
      <option value="1">FP8 · 1 Byte</option>
      <option value="1">INT8 · 1 Byte</option>
      <option value="0.5">INT4 · 0.5 Byte</option>
    </select></label>
  </div>
  <div class="kvcalc-out">
    <div>单 Token 占用 <output data-kv="tok"></output></div>
    <div>单序列占用 <output data-kv="seq"></output></div>
    <div class="kvcalc-total">KV Cache 理论总显存 <output data-kv="total"></output></div>
  </div>
  <p class="kvcalc-note">M = 2 × L × H_kv × D_h × N × B × S；不含模型权重、量化元数据、运行时缓冲区及 Block 分配开销，也不考虑前缀共享。</p>`;
  table.before(panel);
  const num = (k) => {
    const v = Number(panel.querySelector(`[data-kv="${k}"]`).value);
    return Number.isFinite(v) && v > 0 ? v : 1;
  };
  const update = () => {
    const bytes = 2 * num("L") * num("Hkv") * num("Dh") * Number(panel.querySelector('[data-kv="S"]').value);
    const seq = bytes * num("N") / 1024 ** 3;
    panel.querySelector('[data-kv="tok"]').textContent = (bytes / 1024).toFixed(2) + " KiB";
    panel.querySelector('[data-kv="seq"]').textContent = seq.toFixed(3) + " GiB";
    panel.querySelector('[data-kv="total"]').textContent = (seq * num("B")).toFixed(3) + " GiB";
  };
  panel.querySelectorAll("input, select").forEach((el) => (el.oninput = update));
  update();
}
function mountPagedAttentionDemo(tables) {
  const table = [...tables].find((t) => t?.rows[0]?.cells[0]?.textContent.trim() === "交互规格");
  if (!table) return;
  const LOGICAL = 6, PHYSICAL = 8, SLOTS = 4, MAP = [5, 1, 7, 3, 0, 6];
  const rev = Object.fromEntries(MAP.map((p, l) => [p, l]));
  const panel = document.createElement("div");
  panel.className = "pa-demo";
  panel.innerHTML = `<div class="pa-head">
    <label><span>当前序列长度 <strong data-pa="len"></strong> Token</span>
      <input type="range" min="1" max="24" step="1" value="9" data-pa="slider">
    </label>
    <div class="pa-stats">
      <div>已分配 Block <output data-pa="blocks"></output></div>
      <div>已用 Token 槽位 <output data-pa="used"></output></div>
      <div>内部空闲槽位 <output data-pa="free"></output></div>
    </div>
  </div>
  <div class="pa-table">Block Table <span data-pa="table"></span></div>
  <svg class="pa-svg" viewBox="0 0 900 430" role="img" aria-label="PagedAttention 逻辑块与物理块映射示意"></svg>
  <p class="pa-note">逻辑连续、物理离散、按需分配：蓝色为已分配 Block 与已填 Token 槽位，浅蓝虚线为块内空闲槽位，浅灰为未分配空间；连线为逻辑块到物理块的映射（L0→P5、L1→P1、L2→P7、L3→P3、L4→P0、L5→P6）。</p>`;
  table.before(panel);
  const slider = panel.querySelector('[data-pa="slider"]');
  const svg = panel.querySelector("svg");
  const ink = "var(--ink, #172338)", muted = "var(--muted, #475569)";
  const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));
  const update = () => {
    const N = slider.valueAsNumber;
    const blocks = Math.ceil(N / SLOTS);
    const free = blocks * SLOTS - N;
    panel.querySelector('[data-pa="len"]').textContent = N;
    panel.querySelector('[data-pa="blocks"]').textContent = blocks;
    panel.querySelector('[data-pa="used"]').textContent = N;
    panel.querySelector('[data-pa="free"]').textContent = free;
    panel.querySelector('[data-pa="table"]').textContent =
      MAP.slice(0, blocks).map((p, l) => `L${l}→P${p}`).join("  |  ");
    const out = [];
    const a = (s) => out.push(s);
    // 逻辑块行
    a(`<text x="24" y="26" font-size="14" font-weight="700" fill="${ink}">逻辑 Block（序列视角，连续）</text>`);
    const lx = (i) => 24 + i * 144;
    const lcx = (i) => lx(i) + 66;
    const ly = 44, lw = 132, lh = 62;
    for (let i = 0; i < LOGICAL; i++) {
      const alloc = i < blocks;
      const x = lx(i);
      a(`<rect x="${x}" y="${ly}" width="${lw}" height="${lh}" rx="8" fill="${alloc ? "#eff6ff" : "#f1f5f9"}" stroke="${alloc ? "#3b82f6" : "#cbd5e1"}" stroke-width="${alloc ? 1.6 : 1}" />`);
      a(`<text x="${x + 10}" y="${ly + 19}" font-size="12" font-weight="700" fill="${alloc ? "#1e3a8a" : "#64748b"}">L${i}</text>`);
      a(`<text x="${x + lw - 10}" y="${ly + 19}" font-size="10" fill="${alloc ? "#1d4ed8" : "#94a3b8"}" text-anchor="end">${alloc ? `→ P${MAP[i]}` : "未分配"}</text>`);
      for (let j = 0; j < SLOTS; j++) {
        const idx = i * SLOTS + j;
        const sx = x + 9 + j * 30, sy = ly + 28;
        if (idx < N) {
          a(`<rect x="${sx}" y="${sy}" width="24" height="26" rx="4" fill="#2563eb" />`);
          a(`<text x="${sx + 12}" y="${sy + 18}" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">${idx + 1}</text>`);
        } else if (alloc) {
          a(`<rect x="${sx}" y="${sy}" width="24" height="26" rx="4" fill="#dbeafe" stroke="#93c5fd" stroke-dasharray="2 2" />`);
        } else {
          a(`<rect x="${sx}" y="${sy}" width="24" height="26" rx="4" fill="#e2e8f0" />`);
        }
      }
    }
    // 映射连线
    for (let i = 0; i < blocks; i++) {
      const x1 = lcx(i), y1 = ly + lh, p = MAP[i], x2 = 24 + p * 108 + 48, y2 = 254;
      a(`<path d="M${x1},${y1} C${x1},180 ${x2},180 ${x2},${y2}" fill="none" stroke="#3b82f6" stroke-width="2" stroke-opacity="0.75" />`);
      a(`<circle cx="${x1}" cy="${y1}" r="3" fill="#3b82f6" />`);
      a(`<circle cx="${x2}" cy="${y2}" r="3" fill="#3b82f6" />`);
    }
    // 物理块行
    a(`<text x="24" y="240" font-size="14" font-weight="700" fill="${ink}">GPU 物理 Block（显存池，离散）</text>`);
    const py = 254, pw = 96, ph = 56;
    for (let p = 0; p < PHYSICAL; p++) {
      const l = rev[p], alloc = l !== undefined && l < blocks;
      const x = 24 + p * 108;
      a(`<rect x="${x}" y="${py}" width="${pw}" height="${ph}" rx="8" fill="${alloc ? "#eff6ff" : "#f1f5f9"}" stroke="${alloc ? "#3b82f6" : "#cbd5e1"}" stroke-width="${alloc ? 1.6 : 1}" />`);
      a(`<text x="${x + 8}" y="${py + 18}" font-size="12" font-weight="700" fill="${alloc ? "#1e3a8a" : "#64748b"}">P${p}</text>`);
      if (alloc) a(`<text x="${x + pw - 8}" y="${py + 18}" font-size="10" fill="#1d4ed8" text-anchor="end">← L${l}</text>`);
      for (let j = 0; j < SLOTS; j++) {
        const idx = l !== undefined ? l * SLOTS + j : -1;
        const sx = x + 7.5 + j * 21, sy = py + 25;
        if (alloc && idx < N) {
          a(`<rect x="${sx}" y="${sy}" width="18" height="24" rx="3" fill="#2563eb" />`);
          a(`<text x="${sx + 9}" y="${sy + 17}" font-size="10" font-weight="700" fill="#ffffff" text-anchor="middle">${idx + 1}</text>`);
        } else if (alloc) {
          a(`<rect x="${sx}" y="${sy}" width="18" height="24" rx="3" fill="#dbeafe" stroke="#93c5fd" stroke-dasharray="2 2" />`);
        } else {
          a(`<rect x="${sx}" y="${sy}" width="18" height="24" rx="3" fill="#e2e8f0" />`);
        }
      }
    }
    // 图例
    a(`<rect x="24" y="340" width="16" height="16" rx="3" fill="#2563eb" /><text x="46" y="353" font-size="12" fill="${muted}">已填 Token 槽位</text>`);
    a(`<rect x="186" y="340" width="16" height="16" rx="3" fill="#dbeafe" stroke="#93c5fd" stroke-dasharray="2 2" /><text x="208" y="353" font-size="12" fill="${muted}">块内空闲槽位（内部碎片）</text>`);
    a(`<rect x="430" y="340" width="16" height="16" rx="3" fill="#e2e8f0" /><text x="452" y="353" font-size="12" fill="${muted}">未分配 Block</text>`);
    a(`<line x1="580" y1="348" x2="614" y2="348" stroke="#3b82f6" stroke-width="2" /><text x="624" y="353" font-size="12" fill="${muted}">逻辑→物理映射</text>`);
    a(`<text x="24" y="392" font-size="12" fill="${muted}">按需分配：写满当前 Block 后分配下一个物理块；逻辑块连续，物理块可分散在显存池任意位置。</text>`);
    a(`<text x="24" y="414" font-size="12" fill="${muted}">当前 ${N} Token = ${esc(blocks)} 个 Block × 4 槽位，最后一个 Block 留 ${esc(free)} 个内部空闲槽位。</text>`);
    svg.innerHTML = out.join("");
  };
  slider.oninput = update;
  update();
}
function mountBatchingDemo(tables) {
  const table = [...tables].find((t) => t?.rows[0]?.cells[0]?.textContent.trim() === "交互规格");
  if (!table) return;
  const REQS = [{ id: "A", steps: 3 }, { id: "B", steps: 5 }, { id: "C", steps: 8 }, { id: "D", steps: 4 }, { id: "E", steps: 3 }];
  const COLOR = { A: "#3b82f6", B: "#f97316", C: "#22c55e", D: "#a855f7", E: "#ec4899" };
  const SLOTS = 3;
  const simulate = (mode) => {
    const pending = REQS.map((r) => ({ ...r, done: 0 }));
    let active = [];
    const fill = () => { while (active.length < SLOTS && pending.length) active.push(pending.shift()); };
    const grid = [];
    fill();
    while (active.length) {
      const row = Array(SLOTS).fill("");
      active.forEach((r, i) => { row[i] = r.id; r.done++; });
      grid.push(row);
      active = active.filter((r) => r.done < r.steps);
      if (mode === "continuous" || !active.length) fill();
    }
    const iters = grid.length;
    const used = grid.flat().filter(Boolean).length;
    return { grid, iters, util: (100 * used / (iters * SLOTS)).toFixed(1) };
  };
  const panel = document.createElement("div");
  panel.className = "bdemo";
  panel.innerHTML = `<div class="bdemo-head">
    <div class="bdemo-modes">
      <button type="button" data-bd-mode="static">静态批处理</button>
      <button type="button" data-bd-mode="continuous">连续批处理</button>
    </div>
    <div class="bdemo-stats">
      <div>全部请求完成所需迭代 <output data-bd="iters"></output></div>
      <div>示例调度槽位利用率 <output data-bd="util"></output></div>
    </div>
  </div>
  <svg class="bdemo-svg" viewBox="0 0 900 276" role="img" aria-label="静态批处理与连续批处理调度时间轴"></svg>
  <p class="bdemo-note">假设 A～E 均已到达，每次迭代处理一个生成 Token（A=3、B=5、C=8、D=4、E=3），忽略 Prefill 和调度开销；槽位利用率不等于实际 GPU 利用率。</p>`;
  table.before(panel);
  const svg = panel.querySelector("svg");
  const ink = "var(--ink, #172338)", muted = "var(--muted, #475569)";
  const buttons = [...panel.querySelectorAll("[data-bd-mode]")];
  const render = (mode) => {
    const { grid, iters, util } = simulate(mode);
    panel.querySelector('[data-bd="iters"]').textContent = iters + " 次";
    panel.querySelector('[data-bd="util"]').textContent = util + "%";
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.bdMode === mode)));
    const out = [];
    const a = (s) => out.push(s);
    const x0 = 92, cw = 62, y0 = 48, ch = 46, gap = 8;
    a(`<text x="24" y="34" font-size="13" font-weight="700" fill="${ink}">${mode === "static" ? "静态批处理" : "连续批处理"} · 3 个并发槽位</text>`);
    for (let c = 0; c < iters; c++) {
      a(`<text x="${x0 + c * cw + cw / 2 - 6}" y="34" font-size="11" fill="${muted}" text-anchor="middle">${c + 1}</text>`);
    }
    for (let r = 0; r < SLOTS; r++) {
      const y = y0 + r * (ch + gap);
      a(`<text x="24" y="${y + 29}" font-size="12" fill="${muted}">槽位 ${r + 1}</text>`);
      for (let c = 0; c < iters; c++) {
        const id = grid[c][r];
        const x = x0 + c * cw;
        a(`<rect x="${x}" y="${y}" width="${cw - 4}" height="${ch}" rx="6" fill="${id ? COLOR[id] : "#e2e8f0"}" />`);
        if (id) a(`<text x="${x + (cw - 4) / 2}" y="${y + 29}" font-size="14" font-weight="700" fill="#ffffff" text-anchor="middle">${id}</text>`);
      }
    }
    let lx = 24;
    for (const r of REQS) {
      a(`<rect x="${lx}" y="236" width="14" height="14" rx="3" fill="${COLOR[r.id]}" /><text x="${lx + 20}" y="248" font-size="12" fill="${muted}">${r.id}(${r.steps})</text>`);
      lx += 74;
    }
    a(`<rect x="${lx}" y="236" width="14" height="14" rx="3" fill="#e2e8f0" /><text x="${lx + 20}" y="248" font-size="12" fill="${muted}">空闲</text>`);
    svg.innerHTML = out.join("");
  };
  buttons.forEach((b) => (b.onclick = () => render(b.dataset.bdMode)));
  render("continuous");
}
function mountSpeculativeDecodingDemo(tables) {
  const findTable = (title) => [...tables].find((t) => t?.rows[0]?.cells[0]?.textContent.trim() === title);
  const TOKENS = ["设备", "可能", "存在", "供电", "异常"];
  const ink = "var(--ink, #172338)", muted = "var(--muted, #475569)";

  // 组件 1：接受—拒绝过程
  const t1 = findTable("接受过程规格");
  if (t1) {
    const panel = document.createElement("div");
    panel.className = "spdemo";
    panel.innerHTML = `<div class="spdemo-head">
      <label><span>连续接受的草稿 Token 数 <strong data-sp="acc"></strong> / 5</span>
        <input type="range" min="0" max="5" step="1" value="3" data-sp="slider1">
      </label>
      <div class="spdemo-stats">
        <div>草稿接受比例 <output data-sp="ratio"></output></div>
        <div>本轮推进 Token 数 <output data-sp="adv"></output></div>
      </div>
    </div>
    <svg class="spdemo-svg" viewBox="0 0 900 400" role="img" aria-label="投机解码的接受与拒绝过程"></svg>
    <p class="spdemo-note">图 3：标准投机解码的接受与拒绝过程。首次拒绝后，后续草稿被丢弃；忽略 EOS 和输出长度限制。</p>`;
    t1.before(panel);
    const slider = panel.querySelector('[data-sp="slider1"]');
    const svg = panel.querySelector("svg");
    const update = () => {
      const A = slider.valueAsNumber;
      panel.querySelector('[data-sp="acc"]').textContent = A;
      panel.querySelector('[data-sp="ratio"]').textContent = Math.round(A / TOKENS.length * 100) + "%";
      panel.querySelector('[data-sp="adv"]').textContent = A + 1;
      const out = [];
      const a = (s) => out.push(s);
      const x0 = 210, w = 116, gap = 10, h = 52;
      const xOf = (i) => x0 + i * (w + gap);
      const rowLabel = (y, t1, t2) => {
        a(`<text x="24" y="${y + 22}" font-size="13" font-weight="700" fill="${ink}">${t1}</text>`);
        a(`<text x="24" y="${y + 40}" font-size="11" fill="${muted}">${t2}</text>`);
      };
      a(`<text x="24" y="28" font-size="13" font-weight="700" fill="${ink}">自上而下的投机解码一轮</text>`);
      // 层 1：草稿模型生成
      rowLabel(46, "草稿模型生成", "5 个候选 Token");
      for (let i = 0; i < TOKENS.length; i++) {
        a(`<rect x="${xOf(i)}" y="46" width="${w}" height="${h}" rx="8" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.5" />`);
        a(`<text x="${xOf(i) + w / 2}" y="78" font-size="15" font-weight="700" fill="#1e3a8a" text-anchor="middle">${TOKENS[i]}</text>`);
      }
      // 层 2：目标模型并行验证
      rowLabel(132, "目标模型验证", "一次前向并行计算");
      a(`<rect x="${x0}" y="132" width="${TOKENS.length * (w + gap) - gap}" height="${h}" rx="8" fill="#fff7ed" stroke="#f97316" stroke-width="1.5" />`);
      a(`<text x="${x0 + (TOKENS.length * (w + gap) - gap) / 2}" y="164" font-size="14" font-weight="700" fill="#c2410c" text-anchor="middle">一次前向验证：并行计算候选位置的概率分布</text>`);
      for (let i = 0; i < TOKENS.length; i++) {
        a(`<line x1="${xOf(i) + w / 2}" y1="98" x2="${xOf(i) + w / 2}" y2="132" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="3 3" />`);
      }
      // 层 3：接受结果
      rowLabel(218, "Token 接受结果", "绿接受 / 红拒绝 / 灰丢弃");
      for (let i = 0; i < TOKENS.length; i++) {
        const fill = i < A ? "#22c55e" : (i === A ? "#ef4444" : "#e2e8f0");
        const fg = i < A ? "#ffffff" : (i === A ? "#ffffff" : "#94a3b8");
        const tag = i < A ? "接受" : (i === A ? "拒绝" : "丢弃");
        a(`<rect x="${xOf(i)}" y="218" width="${w}" height="${h}" rx="8" fill="${fill}" />`);
        a(`<text x="${xOf(i) + w / 2}" y="241" font-size="14" font-weight="700" fill="${fg}" text-anchor="middle">${TOKENS[i]}</text>`);
        a(`<text x="${xOf(i) + w / 2}" y="259" font-size="10" fill="${fg}" text-anchor="middle">${tag}</text>`);
      }
      if (A === TOKENS.length) {
        a(`<text x="${x0 + TOKENS.length * (w + gap) - gap + 12}" y="249" font-size="11" fill="#15803d" font-weight="700">全接受</text>`);
      }
      // 层 4：最终提交
      rowLabel(304, "本轮实际提交", "已接受 + 修正/额外 Token");
      const submitted = TOKENS.slice(0, A).map((t) => ({ t, fill: "#22c55e" }));
      submitted.push({ t: A === TOKENS.length ? "额外 Token" : "修正 Token", fill: "#3b82f6" });
      submitted.forEach((s, i) => {
        a(`<rect x="${xOf(i)}" y="304" width="${w}" height="${h}" rx="8" fill="${s.fill}" />`);
        a(`<text x="${xOf(i) + w / 2}" y="336" font-size="14" font-weight="700" fill="#ffffff" text-anchor="middle">${s.t}</text>`);
      });
      a(`<text x="24" y="388" font-size="12" fill="${muted}">本轮提交 ${A + 1} 个 Token：接受 ${A} 个草稿 + ${A === TOKENS.length ? "1 个额外" : "1 个目标模型修正"} Token；首个拒绝之后的草稿全部丢弃。</text>`);
      svg.innerHTML = out.join("");
    };
    slider.oninput = update;
    update();
  }

  // 组件 2：成本模型对比
  const t2 = findTable("成本模型规格");
  if (t2) {
    const panel = document.createElement("div");
    panel.className = "spdemo";
    panel.innerHTML = `<div class="spdemo-head">
      <label><span>本轮接受草稿 Token 数 <strong data-sp="acc2"></strong> / 5</span>
        <input type="range" min="0" max="5" step="1" value="5" data-sp="slider2">
      </label>
      <div class="spdemo-stats">
        <div>相对普通 Decode 加速比 <output data-sp="speedup"></output></div>
      </div>
    </div>
    <svg class="spdemo-svg" viewBox="0 0 900 230" role="img" aria-label="普通 Decode 与投机解码耗时对比"></svg>
    <p class="spdemo-note">所有耗时均为假设值（普通 Decode 20ms/Token、草稿 2ms/Token、草稿长度 5、验证 25ms），用于说明原理，不代表实际性能测试结果。</p>`;
    t2.before(panel);
    const slider = panel.querySelector('[data-sp="slider2"]');
    const svg = panel.querySelector("svg");
    const update = () => {
      const A = slider.valueAsNumber;
      const normal = (A + 1) * 20, spec = 5 * 2 + 25;
      panel.querySelector('[data-sp="acc2"]').textContent = A;
      panel.querySelector('[data-sp="speedup"]').textContent = (normal / spec).toFixed(2) + "×";
      const out = [];
      const a = (s) => out.push(s);
      const bx = 180, maxW = 560, maxMs = 120;
      const bar = (y, label, ms, color) => {
        const bw = Math.max(6, ms / maxMs * maxW);
        a(`<text x="24" y="${y + 27}" font-size="13" font-weight="700" fill="${ink}">${label}</text>`);
        a(`<rect x="${bx}" y="${y}" width="${maxW}" height="40" rx="6" fill="#f1f5f9" />`);
        a(`<rect x="${bx}" y="${y}" width="${bw}" height="40" rx="6" fill="${color}" />`);
        a(`<text x="${bx + bw + 12}" y="${y + 27}" font-size="14" font-weight="700" fill="${ink}">${ms} ms</text>`);
      };
      bar(24, `普通 Decode（${A + 1}×20ms）`, normal, "#3b82f6");
      bar(88, "投机解码（5×2+25ms）", spec, "#f97316");
      a(`<text x="24" y="176" font-size="13" fill="${muted}">生成相同数量的 ${A + 1} 个 Token：普通 Decode ${normal}ms，投机解码 35ms，加速比 ${(normal / spec).toFixed(2)}×${normal < spec ? "（接受率过低，反而变慢）" : "（收益抵消额外开销）"}</text>`);
      a(`<text x="24" y="204" font-size="11" fill="${muted}">草稿生成 10ms 与验证 25ms 合计 35ms 为固定开销；接受数越低，省下的目标模型串行步数越少。</text>`);
      svg.innerHTML = out.join("");
    };
    slider.oninput = update;
    update();
  }
}
function mountInferenceEvolutionDemo(tables) {
  const table = [...tables].find((t) => t?.rows[0]?.cells[0]?.textContent.trim() === "演化探索器规格");
  if (!table) return;
  const ink = "var(--ink, #172338)", muted = "var(--muted, #475569)";
  const SEQ = ["设备", "可能", "存在", "供电", "异常", "告警"];
  const BLUE = "#3b82f6", CACHE = "#bae6fd", CACHE_STROKE = "#38bdf8", GREEN = "#22c55e";
  const panel = document.createElement("div");
  panel.className = "evdemo";
  panel.innerHTML = `<div class="evdemo-tabs">
    <button type="button" data-ev="1">基础推理</button>
    <button type="button" data-ev="2">KV Cache</button>
    <button type="button" data-ev="3">服务化</button>
    <button type="button" data-ev="4">并发优化</button>
  </div>
  <div class="evdemo-stats">
    <div>三轮前向处理 Token 数 <output data-ev="tok"></output></div>
    <div>历史 KV 复用 <output data-ev="reuse"></output></div>
    <div>本阶段新增 <output data-ev="gain"></output></div>
  </div>
  <svg class="evdemo-svg" viewBox="0 0 900 470" role="img" aria-label="推理引擎四阶段演化探索器"></svg>
  <p class="evdemo-note">图 1：从单请求自回归生成到高并发推理引擎的技术演进。切换阶段查看实际计算方式与系统结构的变化；Token 序列与数量为教学示例。</p>`;
  table.before(panel);
  const svg = panel.querySelector("svg");
  const buttons = [...panel.querySelectorAll("[data-ev]")].filter((b) => /^[1-4]$/.test(b.dataset.ev));
  const out = [];
  const a = (s) => out.push(s);
  const tokenBox = (x, y, label, fill, fg, stroke) => {
    a(`<rect x="${x}" y="${y}" width="46" height="40" rx="7" fill="${fill}" ${stroke ? `stroke="${stroke}" stroke-width="1.4"` : ""} />`);
    a(`<text x="${x + 23}" y="${y + 26}" font-size="13" font-weight="700" fill="${fg}" text-anchor="middle">${label}</text>`);
  };
  const arrow = (x1, y, x2, color = "#64748b") => {
    a(`<line x1="${x1}" y1="${y}" x2="${x2 - 6}" y2="${y}" stroke="${color}" stroke-width="1.6" marker-end="url(#ev-arrow)" />`);
  };
  a(`<defs><marker id="ev-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,1 L6,4 L0,7 Z" fill="#64748b" /></marker></defs>`);

  // 层 1：基础推理，三轮重算 12 Token
  a(`<g class="ev-layer" data-layer="1">`);
  a(`<text x="24" y="30" font-size="16" font-weight="700" fill="${ink}">基础推理：三轮自回归生成，每轮重算完整序列</text>`);
  a(`<text x="24" y="52" font-size="12" fill="${muted}">蓝色 = 本轮前向计算的 Token（含全部历史），绿色 = 本轮产出的新 Token</text>`);
  const inputs1 = [3, 4, 5];
  const outs1 = ["供电", "异常", "告警"];
  for (let r = 0; r < 3; r++) {
    const y = 76 + r * 100;
    a(`<text x="24" y="${y + 25}" font-size="13" font-weight="700" fill="${ink}">第 ${r + 1} 轮前向</text>`);
    for (let i = 0; i < inputs1[r]; i++) tokenBox(125 + i * 52, y, SEQ[i], BLUE, "#ffffff");
    arrow(125 + inputs1[r] * 52 - 4, y + 20, 448);
    a(`<rect x="452" y="${y}" width="96" height="40" rx="8" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.5" />`);
    a(`<text x="500" y="${y + 25}" font-size="12" font-weight="700" fill="#1e3a8a" text-anchor="middle">Forward</text>`);
    arrow(550, y + 20, 572);
    tokenBox(576, y, outs1[r], GREEN, "#ffffff");
    a(`<text x="638" y="${y + 25}" font-size="12" fill="#b45309" font-weight="700">本轮计算 ${inputs1[r]} Token</text>`);
  }
  a(`<rect x="24" y="392" width="852" height="58" rx="10" fill="#eff6ff" stroke="#93c5fd" />`);
  a(`<text x="42" y="416" font-size="13" font-weight="700" fill="#1e3a8a">累计前向处理 Token 数 = 3 + 4 + 5 = 12</text>`);
  a(`<text x="42" y="437" font-size="12" fill="#334155">每轮都重新计算全部历史 Token 的 K、V；没有 KV Cache 也能正确生成，但计算随轮次重复累积。</text>`);
  a(`</g>`);

  // 层 2：KV Cache，复用 5 Token，Token 位置与层 1 对齐
  a(`<g class="ev-layer" data-layer="2">`);
  a(`<text x="24" y="30" font-size="16" font-weight="700" fill="${ink}">KV Cache：首次 Prefill 建立缓存，后续只算新增 Token</text>`);
  a(`<text x="24" y="52" font-size="12" fill="${muted}">蓝色 = 本轮新增计算，浅青 = 复用的历史 KV，绿色 = 本轮产出（Token 位置与基础推理对齐）</text>`);
  const pref = [0, 1, 2]; // 第 1 轮新增计算的下标
  const cacheCounts = [0, 3, 4];
  const newIdx = [-1, 3, 4];
  for (let r = 0; r < 3; r++) {
    const y = 76 + r * 100;
    a(`<text x="24" y="${y + 25}" font-size="13" font-weight="700" fill="${ink}">${r === 0 ? "第 1 轮 Prefill" : `第 ${r + 1} 轮 Decode`}</text>`);
    for (let i = 0; i < cacheCounts[r]; i++) tokenBox(125 + i * 52, y, SEQ[i], CACHE, "#0369a1", CACHE_STROKE);
    if (r === 0) {
      for (let i = 0; i < 3; i++) tokenBox(125 + i * 52, y, SEQ[i], BLUE, "#ffffff");
    } else {
      tokenBox(125 + newIdx[r] * 52, y, SEQ[newIdx[r]], BLUE, "#ffffff");
    }
    arrow(125 + 5 * 52 - 4, y + 20, 448);
    a(`<rect x="452" y="${y}" width="96" height="40" rx="8" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.5" />`);
    a(`<text x="500" y="${y + 25}" font-size="12" font-weight="700" fill="#1e3a8a" text-anchor="middle">Forward</text>`);
    arrow(550, y + 20, 572);
    tokenBox(576, y, outs1[r], GREEN, "#ffffff");
    a(`<text x="638" y="${y + 25}" font-size="12" fill="#1d4ed8" font-weight="700">新增计算 ${r === 0 ? 3 : 1} Token</text>`);
    a(`<text x="638" y="${y + 42}" font-size="11" fill="#0369a1">复用历史 KV ${cacheCounts[r]} 个</text>`);
  }
  a(`<rect x="24" y="392" width="852" height="58" rx="10" fill="#f0fdf4" stroke="#86efac" />`);
  a(`<text x="42" y="416" font-size="13" font-weight="700" fill="#15803d">累计前向处理 Token 数 = 3 + 1 + 1 = 5　|　历史 KV 复用：有</text>`);
  a(`<text x="42" y="437" font-size="12" fill="#334155">Decode 仍需读取历史 K、V 参与 Attention，省掉的是对历史 Token 重新做 K、V 投影计算。</text>`);
  a(`</g>`);

  // 层 3：服务化，保留引擎核心并加入客户端 / API / 队列 / SSE
  a(`<g class="ev-layer" data-layer="3">`);
  a(`<text x="24" y="30" font-size="16" font-weight="700" fill="${ink}">服务化：在推理引擎外接入客户端、API、队列与 SSE 流式返回</text>`);
  a(`<text x="24" y="52" font-size="12" fill="${muted}">引擎内部的 Prefill / Decode 与 KV Cache 复用保持不变，新增服务接入与请求管理能力</text>`);
  const box = (x, y, w, h, title, sub, fill, stroke, fg) => {
    a(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />`);
    a(`<text x="${x + w / 2}" y="${y + 28}" font-size="13" font-weight="700" fill="${fg}" text-anchor="middle">${title}</text>`);
    if (sub) a(`<text x="${x + w / 2}" y="${y + 48}" font-size="11" fill="${muted}" text-anchor="middle">${sub}</text>`);
  };
  box(24, 110, 118, 74, "客户端", "HTTP / SSE", "#f1f5f9", "#cbd5e1", ink);
  arrow(144, 147, 178);
  box(182, 110, 112, 74, "HTTP API", "路由 / 鉴权", "#f5f3ff", "#a78bfa", "#5b21b6");
  arrow(296, 147, 330);
  box(334, 110, 130, 74, "请求队列", "排队 / 取消", "#f5f3ff", "#a78bfa", "#5b21b6");
  a(`<text x="399" y="204" font-size="11" fill="${muted}" text-anchor="middle">R1 运行中 · R2/R3 排队 · 可取消</text>`);
  arrow(466, 147, 500);
  a(`<rect x="504" y="88" width="190" height="150" rx="12" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.8" />`);
  a(`<text x="599" y="114" font-size="14" font-weight="700" fill="#1e3a8a" text-anchor="middle">推理引擎</text>`);
  a(`<rect x="522" y="128" width="70" height="34" rx="6" fill="${BLUE}" />`);
  a(`<text x="557" y="150" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">Prefill</text>`);
  a(`<rect x="606" y="128" width="70" height="34" rx="6" fill="${GREEN}" />`);
  a(`<text x="641" y="150" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">Decode</text>`);
  a(`<rect x="522" y="176" width="154" height="46" rx="6" fill="${CACHE}" stroke="${CACHE_STROKE}" />`);
  a(`<text x="599" y="196" font-size="11" font-weight="700" fill="#0369a1" text-anchor="middle">KV Cache（历史 KV 复用）</text>`);
  a(`<text x="599" y="212" font-size="10" fill="#0369a1" text-anchor="middle">与阶段 2 相同的计算路径</text>`);
  arrow(696, 147, 730, "#f97316");
  box(734, 110, 142, 74, "SSE 流式返回", "逐 Token 推送", "#fff7ed", "#f97316", "#c2410c");
  a(`<text x="734" y="216" font-size="11" fill="#c2410c">data: 设 → data: 备 → data: 可 …</text>`);
  a(`<rect x="24" y="286" width="852" height="164" rx="10" fill="#f8fafc" stroke="#cbd5e1" />`);
  a(`<text x="42" y="314" font-size="13" font-weight="700" fill="${ink}">数据流：请求进入与响应流出</text>`);
  a(`<text x="42" y="342" font-size="12" fill="#334155">① 客户端发起请求 → HTTP API 路由 → 请求队列排队（支持取消与超时）</text>`);
  a(`<text x="42" y="368" font-size="12" fill="#334155">② 调度器取出请求，推理引擎按 Prefill + 增量 Decode 生成，复用 KV Cache</text>`);
  a(`<text x="42" y="394" font-size="12" fill="#334155">③ 每产出一个 Token 即通过 SSE 推给客户端，无须等待整段生成结束</text>`);
  a(`<text x="42" y="424" font-size="12" fill="#1e3a8a" font-weight="700">此时引擎正确性已验证，工程重点转向服务接入、流式体验与请求生命周期管理。</text>`);
  a(`</g>`);

  // 层 4：并发优化，Continuous Batching 时间轴 + GPU 物理 Block 池
  a(`<g class="ev-layer" data-layer="4">`);
  a(`<text x="24" y="30" font-size="16" font-weight="700" fill="${ink}">并发优化：Continuous Batching 调度 + PagedAttention 物理 Block 池</text>`);
  a(`<text x="24" y="52" font-size="12" fill="${muted}">在时间轴迭代边界回收已完成请求、接纳新请求；物理 Block 按需分配与回收</text>`);
  const COL = { A: "#3b82f6", B: "#f97316", C: "#22c55e", D: "#a855f7", E: "#ec4899" };
  const grid4 = [
    ["A", "A", "A", "D", "D", "D", "D", "-"],
    ["B", "B", "B", "B", "B", "E", "E", "E"],
    ["C", "C", "C", "C", "C", "C", "C", "C"],
  ];
  a(`<text x="24" y="92" font-size="13" font-weight="700" fill="${ink}">Continuous Batching（3 槽位 × 8 次迭代，95.8% 槽位利用率）</text>`);
  const gx = 92, gw = 58;
  for (let c = 0; c < 8; c++) a(`<text x="${gx + c * gw + 27}" y="112" font-size="11" fill="${muted}" text-anchor="middle">${c + 1}</text>`);
  for (let r = 0; r < 3; r++) {
    const y = 120 + r * 44;
    a(`<text x="24" y="${y + 27}" font-size="12" fill="${muted}">槽位 ${r + 1}</text>`);
    for (let c = 0; c < 8; c++) {
      const id = grid4[r][c];
      a(`<rect x="${gx + c * gw}" y="${y}" width="${gw - 4}" height="36" rx="6" fill="${id === "-" ? "#e2e8f0" : COL[id]}" />`);
      if (id !== "-") a(`<text x="${gx + c * gw + (gw - 4) / 2}" y="${y + 24}" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">${id}</text>`);
    }
  }
  a(`<text x="24" y="280" font-size="13" font-weight="700" fill="${ink}">GPU 物理 Block 池（PagedAttention 按需分配 / 完成回收 / 前缀共享）</text>`);
  const pool = [
    { p: "P0", owner: "R1", on: true }, { p: "P1", owner: "R2", on: true },
    { p: "P2", owner: "共享前缀", on: true }, { p: "P3", owner: "空闲", on: false },
    { p: "P4", owner: "R3", on: true }, { p: "P5", owner: "空闲", on: false },
    { p: "P6", owner: "R1", on: true }, { p: "P7", owner: "空闲", on: false },
  ];
  pool.forEach((b, i) => {
    const x = 24 + i * 108;
    a(`<rect x="${x}" y="298" width="96" height="64" rx="8" fill="${b.on ? "#eff6ff" : "#f1f5f9"}" stroke="${b.on ? "#3b82f6" : "#cbd5e1"}" stroke-width="1.5" />`);
    a(`<text x="${x + 48}" y="322" font-size="12" font-weight="700" fill="${b.on ? "#1e3a8a" : "#64748b"}" text-anchor="middle">${b.p}</text>`);
    a(`<text x="${x + 48}" y="344" font-size="11" fill="${b.on ? "#1d4ed8" : "#94a3b8"}" text-anchor="middle">${b.owner}</text>`);
  });
  a(`<rect x="24" y="382" width="852" height="70" rx="10" fill="#eff6ff" stroke="#93c5fd" />`);
  a(`<text x="42" y="406" font-size="12" fill="#1e3a8a" font-weight="700">PagedAttention：逻辑块映射到离散物理块，按需分配、完成即回收；Prefix Cache 让公共前缀共享物理块</text>`);
  a(`<text x="42" y="430" font-size="12" fill="#334155">Chunked Prefill 拆分长 Prefill 与 Decode 交错；以上机制共同提升显存利用率与整体吞吐量，均建立在已验证的引擎与服务化之上。</text>`);
  a(`</g>`);
  svg.innerHTML = out.join("");

  const STATS = {
    1: { tok: "12", reuse: "无", gain: "单请求自回归生成闭环" },
    2: { tok: "5", reuse: "有", gain: "KV Cache（Prefill + 增量 Decode）" },
    3: { tok: "5（引擎不变）", reuse: "有", gain: "HTTP API、SSE 流式、请求队列与取消" },
    4: { tok: "—（并发调度）", reuse: "有", gain: "PagedAttention、Continuous Batching、Prefix Cache、Chunked Prefill" },
  };
  const render = (stage) => {
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.ev) === stage)));
    svg.querySelectorAll(".ev-layer").forEach((g) => g.classList.toggle("off", Number(g.dataset.layer) !== stage));
    const s = STATS[stage];
    panel.querySelector('[data-ev="tok"]').textContent = s.tok;
    panel.querySelector('[data-ev="reuse"]').textContent = s.reuse;
    panel.querySelector('[data-ev="gain"]').textContent = s.gain;
  };
  buttons.forEach((b) => (b.onclick = () => render(Number(b.dataset.ev))));
  render(1);
}

function mountPcqWhileIfDemo(tables) {
  const table = [...tables].find((t) => t?.rows?.[0]?.cells?.[0]?.textContent.trim() === "while 与 if 的执行观察器");
  if (!table) return;
  const panel = document.createElement("div");
  panel.className = "pcq-stepper";
  panel.innerHTML = `<div class="pcq-stepper-head">
      <div><strong>while 与 if 的执行观察器</strong><span class="pcq-stepper-step" data-pcq="step"></span></div>
      <div class="pcq-stepper-modes">
        <button type="button" data-pcq-mode="while">用 while</button>
        <button type="button" data-pcq-mode="if">用 if</button>
      </div>
    </div>
    <div class="pcq-threads">
      <div class="pcq-thread" data-pcq-thread="A"></div>
      <div class="pcq-thread" data-pcq-thread="P"></div>
      <div class="pcq-thread" data-pcq-thread="B"></div>
    </div>
    <div class="pcq-queue-row">
      <span>共享队列（容量 3）</span>
      <div class="pcq-queue" data-pcq="queue"></div>
      <span>锁持有者：<strong data-pcq="lock"></strong></span>
    </div>
    <p class="pcq-desc" data-pcq="desc"></p>
    <div class="pcq-nav">
      <button type="button" data-pcq="prev">上一步</button>
      <button type="button" data-pcq="next">下一步</button>
    </div>`;
  table.before(panel);

  const idle = { text: "尚未执行", kind: "idle" };
  const wait = { text: "等待中（wait）", kind: "wait" };
  const wake = { text: "已唤醒，待竞争锁", kind: "wake" };
  const done = (text) => ({ text, kind: "done" });
  const STEPS = [
    {
      A: wait, P: idle, B: idle, queue: [null, null, null], lock: "空闲",
      desc: "消费者 A 尝试取数据：发现队列为空，调用 wait() 释放锁并进入等待。",
    },
    {
      A: wait, P: idle, B: wait, queue: [null, null, null], lock: "空闲",
      desc: "消费者 B 也尝试取数据：同样发现队列为空，调用 wait() 释放锁进入等待；A、B 都在 not_empty 上排队。",
    },
    {
      A: wake, P: done("enqueue(10) 后释放锁"), B: wake, queue: [10, null, null], lock: "空闲",
      desc: "生产者 P 拿到锁 append(10)，通知等待者后释放锁。notify 只负责把线程移出等待队列，并不直接把锁交给它；A 被唤醒、B 也因虚假唤醒醒来，两者一起竞争锁。",
    },
    {
      A: wake, P: done("已完成"), B: done("抢到锁，取走 10"), queue: [null, null, null], lock: "空闲（B 刚释放）",
      desc: "消费者 B 抢先获得锁，复检发现队列非空，popleft() 取走 10 并释放锁；队列重新变空。",
    },
    {
      A: null, P: done("已完成"), B: done("已完成（拿到 10）"), queue: [null, null, null], lock: "A",
      descWhile: "消费者 A 终于拿到锁，用 while 复检发现队列已空、条件仍成立 → 再次 wait() 释放锁，安全继续等待。",
      descIf: "若写成 if：消费者 A 醒来后不复检，直接 popleft() → 空队列抛 IndexError。",
    },
  ];
  const names = { A: "消费者 A", P: "生产者 P", B: "消费者 B" };
  let step = 0, mode = "while";
  const render = () => {
    const s = STEPS[step];
    panel.querySelector('[data-pcq="step"]').textContent = `步骤 ${step + 1} / ${STEPS.length}`;
    for (const key of ["A", "P", "B"]) {
      const st = key === "A" && step === 4
        ? (mode === "while" ? { text: "复检为空，继续 wait", kind: "wait" } : { text: "直接 popleft → IndexError", kind: "err" })
        : s[key];
      const el = panel.querySelector(`[data-pcq-thread="${key}"]`);
      el.className = "pcq-thread " + st.kind;
      el.innerHTML = `<span class="pcq-thread-name">${names[key]}</span><span class="pcq-thread-state">${st.text}</span>`;
    }
    panel.querySelector('[data-pcq="queue"]').innerHTML = s.queue
      .map((v) => `<span class="pcq-slot ${v === null ? "empty" : "full"}">${v === null ? "空" : v}</span>`).join("");
    panel.querySelector('[data-pcq="lock"]').textContent = s.lock;
    panel.querySelector('[data-pcq="desc"]').textContent =
      step === 4 ? s[mode === "while" ? "descWhile" : "descIf"] : s.desc;
    panel.querySelector('[data-pcq="prev"]').disabled = step === 0;
    panel.querySelector('[data-pcq="next"]').disabled = step === STEPS.length - 1;
    panel.querySelectorAll("[data-pcq-mode]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.pcqMode === mode)));
  };
  panel.querySelector('[data-pcq="prev"]').onclick = () => { if (step > 0) { step--; render(); } };
  panel.querySelector('[data-pcq="next"]').onclick = () => { if (step < STEPS.length - 1) { step++; render(); } };
  panel.querySelectorAll("[data-pcq-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.pcqMode; render(); }));
  render();
}

function foldTestCode(root) {
  for (const prose of root.querySelectorAll(".answer-text")) {
    const target = [...prose.children].find(
      (n) => n.tagName === "H2" && n.textContent.trim() === "测试代码",
    );
    if (!target) continue;
    const details = document.createElement("details");
    details.className = "r-fold";
    details.append(document.createElement("summary"));
    target.after(details);
    let node = details.nextSibling;
    while (node && !(node.nodeType === 1 && node.tagName === "H2")) {
      const next = node.nextSibling;
      details.append(node);
      node = next;
    }
    target.classList.add("r-fold-toggle");
    target.setAttribute("role", "button");
    target.tabIndex = 0;
    target.title = "点击展开或折叠测试代码";
    const toggle = () => {
      details.open = !details.open;
      target.setAttribute("aria-expanded", String(details.open));
    };
    target.onclick = toggle;
    target.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
    };
    target.setAttribute("aria-expanded", "false");
    target.dataset.fold = "1";
    details.addEventListener("toggle", () => {
      target.setAttribute("aria-expanded", String(details.open));
    });
  }
}

export function mountReader(d, api, resume, nextAfterDelete) {
  const root = document.querySelector(".reader");
  const find = (sel) => root.querySelector(sel);
  if (d.id === "q-rag-dense-gate") mountThresholdDemo(find(".answer-text table"));
  if (d.id === "q-kv-cache-memory-formula") mountKvCacheCalculator(root.querySelectorAll(".answer-text table"));
  if (d.id === "q-paged-attention-block-mapping") mountPagedAttentionDemo(root.querySelectorAll(".answer-text table"));
  if (d.id === "q-continuous-batching-chunked-prefill") mountBatchingDemo(root.querySelectorAll(".answer-text table"));
  if (d.id === "q-speculative-decoding-acceptance-cost") mountSpeculativeDecodingDemo(root.querySelectorAll(".answer-text table"));
  if (d.id === "q-minimal-inference-service-evolution") mountInferenceEvolutionDemo(root.querySelectorAll(".answer-text table"));
  if (d.id === "q-coding-producer-consumer-queue") mountPcqWhileIfDemo(root.querySelectorAll(".answer-text table"));
  foldTestCode(root);
  const favorite = find("[data-fav]");
  favorite.onclick = () => {
    api.toggle(d.id);
    favorite.setAttribute("aria-pressed", String(api.fav(d.id)));
  };
  if (window.questionEditing) {
    const edit = find("[data-edit-question]");
    if (edit) mountQuestionEditor(edit, find(".question-editor"), d.id);
    const remove = find("[data-delete-question]");
    if (remove) mountQuestionDelete(remove, find("[data-delete-dialog]"), d.id, nextAfterDelete);
  }
  const headings = [...root.querySelectorAll(".r-paper > .r-prose h2, .r-answer-ref > h3")];
  const contents = find(".r-toc");
  const tocButtons = [];
  if (contents) {
    for (const h of headings) {
      const button = document.createElement("button");
      button.textContent = h.textContent;
      if (h.matches(".r-answer-ref > h3")) {
        button.className = "toc-answer";
        h.parentElement.querySelector(".answer-toc-back").onclick = () => {
          button.focus({ preventScroll: true });
          button.scrollIntoView({ block: "center" });
        };
      }
      button.onclick = () => {
        if (h.dataset.fold) {
          const fold = h.nextElementSibling;
          if (fold?.matches("details.r-fold")) fold.open = true;
        }
        h.tabIndex = -1;
        h.focus({ preventScroll: true });
        h.scrollIntoView();
      };
      contents.querySelector(".toc-links").append(button);
      tocButtons.push(button);
    }
  }
  const key = "ink-position-" + d.id;
  if (d.type === "knowledge" && resume) {
    const remembered = localStorage.getItem(key);
    const previous = [...root.querySelectorAll(".r-paper > .r-prose :is(h2, h3)")].find((h) => h.textContent === remembered);
    if (previous) requestAnimationFrame(() => previous.scrollIntoView());
  }
  if (headings.length) {
    let active = -1;
    const update = () => {
      if (!root.isConnected) return;
      const next = headings.findLastIndex((h) => h.getBoundingClientRect().top <= Math.max(160, innerHeight * 0.28));
      if (next === active) return;
      tocButtons[active]?.removeAttribute("aria-current");
      active = next;
      tocButtons[active]?.setAttribute("aria-current", "location");
      if (d.type === "knowledge" && active >= 0) localStorage.setItem(key, headings[active].textContent);
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("hashchange", () => window.removeEventListener("scroll", update), { once: true });
  }
}
export function mountProse(root) {
  root
    .querySelectorAll(".reader-math")
    .forEach((el) =>
      katex.render(el.textContent, el, {
        displayMode: el.dataset.display === "true",
        throwOnError: false,
        trust: false,
      }),
    );
  root.querySelectorAll("[data-copy]").forEach(
    (b) => {
      b.dataset.original = b.textContent;
      b.onclick = async () => {
        const code = b.closest(".r-code").querySelector("code");
        await copyText(code.textContent, b, "已复制");
      };
    },
  );
  function openFigure(src, alt) {
    let dialog = root.querySelector(".r-lightbox");
    if (!dialog) {
      root.insertAdjacentHTML("beforeend", `<dialog class="r-lightbox" aria-label="图片预览">
        <div class="lightbox-tools">
          <button type="button" data-zoom aria-pressed="false">放大细节</button>
          <form method="dialog"><button autofocus>关闭图片</button></form>
        </div>
        <div class="lightbox-image" tabindex="0" aria-label="图片浏览区域"><img alt=""></div>
      </dialog>`);
      dialog = root.querySelector(".r-lightbox");
      const zoom = dialog.querySelector("[data-zoom]");
      zoom.onclick = () => {
        const enlarged = dialog.classList.toggle("zoomed");
        zoom.setAttribute("aria-pressed", String(enlarged));
        zoom.textContent = enlarged ? "适应窗口" : "放大细节";
      };
      dialog.onclick = (event) => {
        if (event.target === dialog) dialog.close();
      };
    }
    const zoom = dialog.querySelector("[data-zoom]");
    dialog.classList.remove("zoomed");
    zoom.setAttribute("aria-pressed", "false");
    zoom.textContent = "放大细节";
    const img = dialog.querySelector("img");
    img.src = src;
    img.alt = alt;
    dialog.showModal();
    dialog.querySelector(".lightbox-image").scrollTo(0, 0);
  }
  root.querySelectorAll(".r-image").forEach((button) => {
    button.onclick = () => {
      const img = button.querySelector("img");
      openFigure(img.currentSrc || img.src, img.alt);
    };
  });
  root.querySelectorAll(".r-diagram").forEach(async (el) => {
    const source = el.textContent;
    try {
      const mermaid = await loadMermaid();
      if (!root.isConnected) return;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        htmlLabels: false,
        theme: "base",
        themeVariables: {
          background: themeVar("--diagram-bg"),
          primaryColor: themeVar("--diagram-panel"),
          primaryTextColor: themeVar("--diagram-ink"),
          primaryBorderColor: themeVar("--diagram-border"),
          secondaryColor: themeVar("--r-tint"),
          tertiaryColor: themeVar("--diagram-bg"),
          lineColor: themeVar("--diagram-line"),
          textColor: themeVar("--diagram-ink"),
          mainBkg: themeVar("--diagram-panel"),
          nodeBorder: themeVar("--diagram-border"),
          clusterBkg: themeVar("--diagram-cluster"),
          clusterBorder: themeVar("--diagram-border"),
          titleColor: themeVar("--diagram-ink"),
          edgeLabelBackground: themeVar("--diagram-bg"),
          fontFamily: themeVar("--sans"),
          fontSize: "14px",
        },
        suppressErrorRendering: true,
      });
      const { svg } = await mermaid.render("diagram-" + ++diagramId, source);
      if (!el.isConnected) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "r-image";
      button.setAttribute("aria-label", "放大流程图");
      button.innerHTML = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        ADD_TAGS: ["style"],
        FORBID_TAGS: ["foreignObject", "image", "a"],
      });
      const graphic = button.querySelector("svg");
      if (!graphic) return;
      button.onclick = () => openFigure(
        "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(graphic)),
        graphic.querySelector("title")?.textContent || "流程图",
      );
      el.replaceChildren(button);
    } catch {
      el.insertAdjacentHTML(
        "afterbegin",
        "<figcaption>图表未能渲染，以下为原文</figcaption>",
      );
    }
  });
}
