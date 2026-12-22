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

export function mountReader(d, api, resume, nextAfterDelete) {
  const root = document.querySelector(".reader");
  const find = (sel) => root.querySelector(sel);
  if (d.id === "q-rag-dense-gate") mountThresholdDemo(find(".answer-text table"));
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
