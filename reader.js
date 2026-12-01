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
const typeNames = {
  knowledge: "技术知识",
  question: "面试题库",
  record: "面试记录",
  reference: "外部面经",
};
const paths = {
  book: "M4 4h6a3 3 0 0 1 2 1 3 3 0 0 1 2-1h6v15h-6a3 3 0 0 0-2 1 3 3 0 0 0-2-1H4z M12 5v15",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  list: "M7 6h13M7 12h13M7 18h13M3 6h.1M3 12h.1M3 18h.1",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2",
};
const icon = (name) =>
  '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[name] +
  '"/></svg>';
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
const md = new Marked({
  gfm: true,
  extensions: [
    mathToken("block", "displayMath", /^\$\$([\s\S]+?)\$\$(?:\n|$)/, "$$"),
    mathToken("inline", "inlineMath", /^\$(?!\$)([^$\n]+?)\$/, "$"),
  ],
  renderer: {
    html({ text }) {
      return esc(text);
    },
    image({ href, text }) {
      if (
        !/^\/(?:media|images)\/[\w./%-]+$/i.test(href) ||
        /(?:\.\.|%2e)/i.test(href)
      )
        return esc(text);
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
function prose(body) {
  return DOMPurify.sanitize(md.parse(body), {
    FORBID_TAGS: ["style", "form", "iframe", "svg"],
    FORBID_ATTR: ["style"],
  });
}

export function renderReader(d, docs, api) {
  const q = d.type === "question";
  const at = q ? d.body.search(/^##\s+参考回答\s*$/m) : -1;
  const body = q
    ? prose(at >= 0 ? d.body.slice(0, at) : "") +
      '<details class="r-answer"><summary>参考回答与连续追问</summary>' +
      prose(
        at >= 0 ? d.body.slice(at).replace(/^##\s+参考回答\s*\n/, "") : d.body,
      ) +
      "</details>"
    : prose(d.body);
  const related = docs.filter(
    (item) =>
      (d.related || []).includes(item.id) ||
      (item.related || []).includes(d.id),
  );
  const level = api.level(d.id);
  const interviewFields = [
    ["公司", d.company],
    ["岗位", d.role],
    ["面试轮次", d.round],
    ["结果", d.result],
  ];
  const interview =
    d.type === "record"
      ? '<dl class="r-record-facts">' +
        interviewFields
          .filter(([, value]) => value)
          .map(
            ([label, value]) =>
              "<div><dt>" + label + "</dt><dd>" + esc(value) + "</dd></div>",
          )
          .join("") +
        "</dl>"
      : "";
  return (
    '<div class="reader"><header class="r-head"><div class="r-meta">' +
    icon("book") +
    '<a href="#/' +
    encodeURIComponent(d.type) +
    '">' +
    esc(typeNames[d.type]) +
    "</a><i> / </i>" +
    esc(d.category) +
    "</div><h1>" +
    esc(d.title) +
    "</h1><p>" +
    esc(d.summary) +
    '</p><div class="r-meta">' +
    icon("clock") +
    esc(d.date) +
    "<i>·</i>约 " +
    Math.max(1, Math.ceil(d.body.length / 400)) +
    ' 分钟</div></header><div class="r-grid"><div class="r-paper"><div class="r-tools"><button data-fav aria-pressed="' +
    !!api.fav(d.id) +
    '">' +
    icon("bookmark") +
    "<span>" +
    (api.fav(d.id) ? "已收藏" : "收藏") +
    '</span></button><select aria-label="掌握程度" data-level>' +
    ["未学习", "学习中", "已掌握"]
      .map(
        (x) =>
          "<option " + (level === x ? "selected" : "") + ">" + x + "</option>",
      )
      .join("") +
    "</select></div>" +
    interview +
    '<article class="r-prose">' +
    body +
    '</article><footer class="r-tags">' +
    d.tags.map((x) => "<span># " + esc(x) + "</span>").join("") +
    '</footer></div><div class="r-side"><div class="r-toc"><h3>' +
    icon("list") +
    ' 文章目录</h3><nav aria-label="文章目录"></nav></div>' +
    (related.length
      ? "<section><h3>" +
        icon("book") +
        " 关联阅读</h3>" +
        related
          .map(
            (item) =>
              '<a href="#/doc/' +
              encodeURIComponent(item.id) +
              '"><small>' +
              esc(typeNames[item.type]) +
              "</small>" +
              esc(item.title) +
              icon("arrow") +
              "</a>",
          )
          .join("") +
        "</section>"
      : "") +
    '</div></div><dialog class="r-lightbox"><button autofocus>关闭图片 ×</button><img alt=""></dialog></div>'
  );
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
export function mountReader(d, docs, api) {
  const root = document.querySelector(".reader");
  if (!root) return;
  const find = (sel) => root.querySelector(sel);
  find("[data-fav]").onclick = (event) => {
    api.toggle(d.id);
    event.currentTarget.setAttribute("aria-pressed", String(!!api.fav(d.id)));
    event.currentTarget.querySelector("span").textContent = api.fav(d.id)
      ? "已收藏"
      : "收藏";
  };
  find("[data-level]").onchange = (e) => api.setLevel(d.id, e.target.value);
  const toc = find(".r-toc nav");
  root
    .querySelectorAll(".r-prose h1,.r-prose h2,.r-prose h3,.r-prose h4")
    .forEach((h) => {
      const b = document.createElement("button");
      b.textContent = h.textContent;
      b.dataset.depth = h.tagName;
      b.onclick = () => {
        if (h.closest("details")) h.closest("details").open = true;
        h.scrollIntoView({ behavior: "smooth", block: "start" });
      };
      toc.append(b);
    });
  if (!toc.children.length) find(".r-toc").hidden = true;
  if (d.type === "knowledge") {
    const positionKey = "ink-position-" + d.id;
    const headings = [...root.querySelectorAll(".r-prose h2,.r-prose h3")];
    const remembered = localStorage.getItem(positionKey);
    const previous = headings.find((h) => h.textContent === remembered);
    if (previous) {
      const resume = document.createElement("button");
      resume.className = "r-resume";
      resume.textContent = "继续上次阅读";
      resume.title = remembered;
      resume.onclick = () => previous.scrollIntoView({ behavior: "smooth" });
      find(".r-tools").prepend(resume);
    }
    const updatePosition = () => {
      if (!root.isConnected) return;
      const visible = headings
        .filter((h) => h.getBoundingClientRect().top <= innerHeight * 0.35)
        .pop();
      if (visible) localStorage.setItem(positionKey, visible.textContent);
    };
    window.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener(
      "hashchange",
      () => window.removeEventListener("scroll", updatePosition),
      { once: true },
    );
  }
  root
    .querySelectorAll(".reader-math")
    .forEach((el) =>
      katex.render(el.textContent, el, {
        displayMode: el.dataset.display === "true",
        throwOnError: false,
        trust: false,
      }),
    );
  root.querySelectorAll(".r-prose a").forEach((a) => {
    if (a.origin !== location.origin) a.rel = "noreferrer noopener";
  });
  root.querySelectorAll("[data-copy]").forEach(
    (b) =>
      (b.onclick = async () => {
        const code = b.closest(".r-code").querySelector("code");
        try {
          await navigator.clipboard.writeText(code.textContent);
          b.textContent = "已复制";
        } catch {
          const range = new Range();
          range.selectNodeContents(code);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          b.textContent = document.execCommand("copy")
            ? "已复制"
            : "已选中代码";
        }
        setTimeout(() => (b.textContent = "复制代码"), 1500);
      }),
  );
  const dialog = find("dialog");
  root.querySelectorAll(".r-image").forEach(
    (b) =>
      (b.onclick = () => {
        const img = b.querySelector("img");
        dialog.querySelector("img").src = img.src;
        dialog.querySelector("img").alt = img.alt;
        dialog.showModal();
      }),
  );
  dialog.onclick = (e) => {
    if (e.target !== dialog.querySelector("img")) dialog.close();
  };
  root.querySelectorAll(".r-diagram").forEach(async (el) => {
    const source = el.textContent;
    try {
      const mermaid = await loadMermaid();
      if (!root.isConnected) return;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        htmlLabels: false,
        theme: "neutral",
        suppressErrorRendering: true,
      });
      const { svg } = await mermaid.render("diagram-" + ++diagramId, source);
      el.innerHTML = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        ADD_TAGS: ["style"],
        FORBID_TAGS: ["foreignObject", "image", "a"],
      });
    } catch {
      el.insertAdjacentHTML(
        "afterbegin",
        "<figcaption>图表未能渲染，以下为原文</figcaption>",
      );
    }
  });
}
