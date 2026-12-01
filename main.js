import "./style.css";
import { icon } from "./icons.js";
import { terrain } from "./terrain.js";
import { renderReader, mountReader } from "./reader.js";
const files = import.meta.glob("./content/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const docs = Object.values(files)
  .map((raw) => ({
    ...JSON.parse(raw.split("\n")[0]),
    body: raw.slice(raw.indexOf("\n") + 1),
  }))
  .sort((a, b) => b.date.localeCompare(a.date));
const types = {
  knowledge: ["知识库", "book", "KNOWLEDGE", "理解概念，串联技术原理"],
  question: ["面试题库", "question", "QUESTION BANK", "拆解问题，练习面试表达"],
  record: ["面试记录", "record", "INTERVIEW LOG", "记录现场，回顾每次面试"],
  reference: ["他人面经", "folder", "REFERENCES", "外部参考资料"],
};
const names = {
  home: "学习总览",
  favorites: "我的收藏",
  review: "复习中心",
  search: "全局搜索",
  ...Object.fromEntries(Object.entries(types).map(([k, v]) => [k, v[0]])),
};
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
let memory = JSON.parse(localStorage.getItem("ink-study") || "{}");
function save() {
  localStorage.setItem("ink-study", JSON.stringify(memory));
}
const api = {
  fav: (id) => !!memory[id]?.fav,
  toggle(id) {
    memory[id] = { ...memory[id], fav: !this.fav(id) };
    save();
  },
  level: (id) => memory[id]?.level || "未学习",
  setLevel(id, level) {
    memory[id] = { ...memory[id], level };
    save();
  },
};
const route = () => decodeURIComponent(location.hash.slice(2)) || "home";
const href = (id) => "#/doc/" + encodeURIComponent(id);
const current = () => docs.find((d) => "doc/" + d.id === route());
const nav = (key, s) =>
  '<a class="nav ' +
  (route() === key || current()?.type === key ? "active" : "") +
  '" href="#/' +
  key +
  '">' +
  icon(s) +
  names[key] +
  "</a>";
function resultExcerpt(d) {
  if (!query.trim()) return "";
  const first = query.trim().split(/\s+/)[0].toLowerCase();
  const line = d.body
    .split("\n")
    .find((line) => line.toLowerCase().includes(first));
  if (!line) return "";
  const start = Math.max(0, line.toLowerCase().indexOf(first) - 22);
  return (
    '<span class="excerpt">' +
    esc((start ? "…" : "") + line.slice(start, start + 100)) +
    "</span>"
  );
}
function row(d) {
  return (
    '<a class="row" href="' +
    href(d.id) +
    '"><i class="tile ' +
    d.type +
    '">' +
    icon(types[d.type][1]) +
    "</i><div><b>" +
    esc(d.title) +
    "</b>" +
    resultExcerpt(d) +
    "<small>" +
    esc(d.category) +
    "　·　" +
    esc(d.date) +
    '</small></div><span class="tag">' +
    types[d.type][0] +
    "</span>" +
    icon("chev", 13) +
    "</a>"
  );
}
function home() {
  const qs = docs.filter(
    (d) => d.type === "question" && api.level(d.id) !== "已掌握",
  );
  return (
    '<div class="intro"><span class="eyebrow"><i></i> WORKSPACE OVERVIEW</span><h1>学习总览</h1><p>梳理技术知识，打磨面试表达，沉淀每一次复盘。</p></div><section class="hero"><canvas aria-hidden="true"></canvas><div class="herotext"><span class="eyebrow violet">✧　精选专题　/　FEATURED</span><h2>Agent 上下文管理</h2><p>从上下文压缩到前缀缓存，理解 Agent 的记忆与边界。</p><a class="primary" href="#/doc/context">进入专题 ' +
    icon("arrow", 16) +
    '</a></div><small class="fig">FIG. 01　/　CONTEXT LANDSCAPE</small></section><div class="sectiontitle"><h2>学习空间</h2><em>LEARNING SPACES</em></div><div class="cards">' +
    Object.entries(types)
      .slice(0, 3)
      .map(
        ([k, v]) =>
          '<a class="card ' +
          k +
          '" href="#/' +
          k +
          '"><div class="cardtop"><i class="tile ' +
          k +
          '">' +
          icon(v[1], 22) +
          "</i><span>" +
          docs.filter((d) => d.type === k).length +
          " " +
          { knowledge: "篇文档", question: "道问题", record: "次记录" }[k] +
          "</span></div><h3>" +
          v[0] +
          "</h3><p>" +
          v[3] +
          '</p><span class="cardarrow">↗</span></a>',
      )
      .join("") +
    '</div><div class="below"><section class="box"><header><h2>最近更新</h2><em>RECENT UPDATES</em></header>' +
    docs.slice(0, 5).map(row).join("") +
    '</section><section class="box"><header><h2>待复习问题</h2><a href="#/review">查看全部 →</a></header>' +
    qs
      .slice(0, 3)
      .map(
        (d, i) =>
          '<a class="due" href="' +
          href(d.id) +
          '"><label>0' +
          (i + 1) +
          "</label><div>" +
          esc(d.title) +
          "<small>" +
          esc(d.category) +
          "</small></div></a>",
      )
      .join("") +
    (qs.length ? "" : "<p>已完成全部问题。</p>") +
    "</section></div>"
  );
}
let query = "",
  cat = "",
  level = "",
  outcome = "";
function results(k) {
  const norm = (s) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s_-]/g, "");
  const found = docs.filter(
    (d) =>
      (k === "search" ||
        k === d.type ||
        (k === "favorites" && api.fav(d.id)) ||
        (k === "review" &&
          d.type === "question" &&
          api.level(d.id) !== "已掌握")) &&
      (!cat || cat === d.category) &&
      (!outcome || outcome === d.result) &&
      (!level || api.level(d.id) === level) &&
      query
        .trim()
        .split(/\s+/)
        .every((t) =>
          norm(
            [
              d.title,
              d.summary,
              d.category,
              ...d.tags,
              d.company,
              d.role,
              d.round,
              d.result,
              d.date,
              d.body,
            ].join(" "),
          ).includes(norm(t)),
        ),
  );
  return (
    '<div class="resultcount">' +
    found.length +
    ' 条内容</div><div class="box">' +
    (found.map(row).join("") || '<p class="empty">暂无匹配内容</p>') +
    "</div>"
  );
}
function listing(k) {
  let subset = docs.filter((d) => !types[k] || d.type === k);
  return (
    '<div class="intro"><span class="eyebrow"><i></i> ' +
    (types[k]?.[2] || "STUDY WORKSPACE") +
    "</span><h1>" +
    names[k] +
    '</h1></div><div class="filters"><input id="query" placeholder="检索标题、正文、回答或标签" value="' +
    esc(query) +
    '"><select id="cat" aria-label="分类"><option value="">全部分类</option>' +
    [...new Set(subset.map((d) => d.category))]
      .map(
        (c) =>
          "<option " +
          (cat === c ? "selected" : "") +
          ">" +
          esc(c) +
          "</option>",
      )
      .join("") +
    '</select><select id="level" aria-label="掌握程度"><option value="">全部掌握程度</option>' +
    ["未学习", "学习中", "已掌握"]
      .map(
        (v) =>
          "<option " + (level === v ? "selected" : "") + ">" + v + "</option>",
      )
      .join("") +
    "</select>" +
    (k === "record"
      ? '<select id="outcome" aria-label="面试结果"><option value="">全部结果</option>' +
        [...new Set(subset.map((d) => d.result).filter(Boolean))]
          .map((result) => "<option>" + esc(result) + "</option>")
          .join("") +
        "</select>"
      : "") +
    '</div><section id="results">' +
    results(k) +
    "</section>"
  );
}
function render() {
  let k = route(),
    d = current();
  document.documentElement.dataset.theme =
    localStorage.getItem("ink-theme") || "dark";
  document.querySelector("#app").innerHTML =
    '<aside><a class="brand" href="#/home"><span>' +
    icon("layers", 28) +
    '</span><div>知序 <small>KNOWLEDGE STUDIO</small></div></a><div class="navgroup">工作空间</div>' +
    nav("home", "grid") +
    nav("knowledge", "book") +
    nav("question", "question") +
    nav("record", "record") +
    '<div class="navgroup">个人学习</div>' +
    nav("review", "review") +
    nav("favorites", "star") +
    nav("reference", "folder") +
    '<div class="profile"><i>知</i><div>个人工作区<small><u></u> 本地空间</small></div>' +
    icon("lock", 15) +
    '</div></aside><main><div class="top"><button class="mobile" id="menu" aria-label="导航">' +
    icon("menu") +
    '</button><div class="crumb">工作空间　<span>/</span>　 <strong>' +
    esc(names[d?.type || k] || "内容详情") +
    '</strong></div><button id="search">' +
    icon("search", 15) +
    ' 全局搜索 <kbd>⌘ K</kbd></button><button id="theme" title="切换深浅模式">' +
    icon("sun") +
    '</button></div><div class="page">' +
    (d
      ? renderReader(d, docs, api)
      : k === "home"
        ? home()
        : names[k]
          ? listing(k)
          : "<h1>找不到该内容</h1>") +
    "</div></main>";
  document.querySelector("#menu").onclick = () =>
    document.body.classList.toggle("open");
  document.querySelector("#theme").onclick = () => {
    let t =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("ink-theme", t);
  };
  document.querySelector("#search").onclick = search;
  if (d) mountReader(d, docs, api);
  if (k === "home") terrain(document.querySelector("canvas"));
  if (document.querySelector("#query")) {
    const refresh = () => {
      query = document.querySelector("#query").value;
      cat = document.querySelector("#cat").value;
      level = document.querySelector("#level").value;
      outcome = document.querySelector("#outcome")?.value || "";
      document.querySelector("#results").innerHTML = results(k);
    };
    document
      .querySelectorAll(".filters input, .filters select")
      .forEach((control) => (control.oninput = refresh));
    if (k === "search") document.querySelector("#query").focus();
  }
}
function search() {
  if (route() === "search") document.querySelector("#query")?.focus();
  else location.hash = "/search";
}
window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "k") {
    e.preventDefault();
    search();
  }
  if (e.key === "Escape") document.body.classList.remove("open");
});
window.addEventListener("hashchange", () => {
  document.body.classList.remove("open");
  query = cat = level = outcome = "";
  render();
  scrollTo(0, 0);
});
render();
