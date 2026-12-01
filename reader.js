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
import { ratingControl } from "./ratings.js";
import { contentId, writeClipboard } from "./content-id.js";
import "./reader.css";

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
  extensions: [
    mathToken("block", "displayMath", /^\$\$([\s\S]+?)\$\$(?:\n|$)/, "$$"),
    mathToken("inline", "inlineMath", /^\$(?!\$)([^$\n]+?)\$/, "$"),
    keyEmphasis,
  ],
  renderer: {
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
const statusNames = { initial: "初步回答", "needs-research": "待深入研究", verified: "已验证" };
function questionParts(d) {
  const tokens = md.lexer(d.body);
  const at = tokens.findIndex(isAnswerHeading);
  if (at < 0) return ["", d.body];
  const raw = (token) => token.raw;
  return [tokens.slice(0, at).map(raw).join(""), tokens.slice(at + 1).map(raw).join("")];
}
export function questionAnswer(d, docs, { ancestors = [], selfTest = false, includeFollowups = true } = {}) {
  const [prompt, answer] = questionParts(d);
  const path = [...ancestors, d.id];
  const fields = [d.factStatus, statusNames[d.status], d.source].filter(Boolean);
  const followups = includeFollowups ? (d.followups || []).map((id) => docs.find((item) => item.id === id))
    .filter((item) => item && !path.includes(item.id)) : [];
  return `${prompt.trim() ? `<div class="r-prose question-prompt">${prose(prompt)}</div>` : ""}
    ${selfTest ? '<button class="answer-toggle" type="button" data-reveal hidden aria-expanded="false">查看答案</button>' : ""}
    <div class="r-prose answer-text" data-answer>${prose(answer)}
      ${fields.length ? `<p class="r-source"><strong>来源与核实状态</strong> ${fields.map(esc).join(" · ")}</p>` : ""}
      ${ratingControl(d.id)}
    </div>
    ${followups.length ? `<section class="r-follow" aria-label="连续追问"><p class="follow-label">连续追问</p>
      <ol>${followups.map((item) => `<li class="follow-item">
        <h3><a href="${docHref(item.id)}">${esc(item.title.replace(/^追问[：:]/, ""))}</a></h3>
        ${questionAnswer(item, docs, { ancestors: path })}
      </li>`).join("")}</ol></section>` : ""}`;
}
export function levelControl(d, api) {
  return `<select aria-label="掌握程度" data-level>${["未学习", "学习中", "已掌握"].map((level) =>
    `<option${level === api.level(d.id) ? " selected" : ""}>${level}</option>`).join("")}</select>`;
}
export function renderReader(d, docs, api, sequence, context) {
  const question = d.type === "question";
  const parent = docs.find((item) => item.id === d.parent);
  const book = d.type === "knowledge" ? docs.filter((item) =>
    item.type === "knowledge" && item.category === d.category) : sequence;
  const position = book.indexOf(d);
  const adjacent = position < 0 ? [] : [book[position - 1], book[position + 1]];
  const toc = !question && (d.body.match(/^##[ \t]+/gm) || []).length >= 3;
  const facts = d.type === "record" ? `<dl class="r-record-facts">${[
    ["日期", d.date], ["公司", d.company], ["岗位", d.role], ["轮次", d.round], ["结果", d.result],
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value || "未记录")}</dd></div>`).join("")}</dl>` : "";
  return `<div class="reader${toc ? " has-toc" : ""}">
    <header class="r-head"><div class="r-title"><h1>${esc(d.title)}</h1>${contentId(d.id)}</div>
      <div class="r-tools">
        <button class="icon-button" data-fav aria-label="收藏" title="收藏" aria-pressed="${!!api.fav(d.id)}">${icon("bookmark")}</button>
        <button class="icon-button r-more" popovertarget="reader-tools" aria-label="更多操作" title="更多操作">${icon("more")}</button>
        <div id="reader-tools" class="r-menu" popover>${question ? levelControl(d, api) : ""}
          <button data-maintain>复制维护提示词</button></div>
      </div>
    </header>
    ${toc ? '<nav class="r-toc" aria-label="本篇目录"><p class="toc-title">本篇目录</p><div class="toc-links"></div></nav>' : ""}
    <div class="r-paper">
      ${parent ? `<div class="parent-reference"><a class="parent-link" href="${docHref(parent.id)}">← ${esc(parent.title)}</a></div>` : ""}
      ${facts}
      ${question ? questionAnswer(d, docs) : `<article class="r-prose">${prose(d.body)}</article>`}
      ${d.type === "knowledge" ? ratingControl(d.id) : ""}
      ${adjacent.some(Boolean) ? `<nav class="r-next" aria-label="连续阅读">${adjacent.map((item, index) =>
        item ? `<div><a href="${docHref(item.id)}${context ? "?" + context : ""}"><span>${index ? "下一" : "上一"}${question ? "题" : "篇"}</span>${esc(item.title)}</a></div>` : "<span></span>").join("")}</nav>` : ""}
    </div></div>`;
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
export function mountReader(d, api, resume) {
  const root = document.querySelector(".reader");
  const find = (sel) => root.querySelector(sel);
  const favorite = find("[data-fav]");
  favorite.onclick = () => {
    api.toggle(d.id);
    favorite.setAttribute("aria-pressed", String(api.fav(d.id)));
  };
  const level = find("[data-level]");
  if (level) level.onchange = () => api.setLevel(d.id, level.value);
  const maintain = find("[data-maintain]");
  maintain.dataset.original = maintain.textContent;
  maintain.onclick = () =>
    copyText(
      "请在 /home/hello/workspace/interview/" +
        (d.path || "content/" + d.id + ".md") +
        " 中修订这条内容（ID: " + d.id +
        "）。保留首行 JSON 元数据中的稳定 ID 与关联，只修改需要的段落；不要编造项目事实或实验结果。完成后运行 npm run check 并说明改了什么。",
      maintain, "提示词已复制",
    );
  const headings = [...root.querySelectorAll(".r-paper > .r-prose h2")];
  const contents = find(".r-toc");
  const tocButtons = [];
  if (contents) {
    for (const h of headings) {
      const button = document.createElement("button");
      button.textContent = h.textContent;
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
