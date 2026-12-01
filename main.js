import "./style.css";
import { icon } from "./icons.js";
import { renderReader, mountReader, mountProse, questionAnswer, levelControl } from "./reader.js";
import tracks from "./tracks.json";
const files = import.meta.glob("./content/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const docs = Object.entries(files)
  .map(([path, raw]) => ({
    ...JSON.parse(raw.split("\n")[0]),
    body: raw.slice(raw.indexOf("\n") + 1),
    path: path.replace(/^\.\//, ""),
  }))
  .sort((a, b) => b.date.localeCompare(a.date));
const byId = (id) => docs.find((d) => d.id === id);
const names = {
  home: "首页", knowledge: "知识库", question: "面试题库", record: "面试记录",
  review: "复习", search: "搜索", favorites: "收藏", recent: "最近更新", reference: "外部面经",
};
const navKeys = ["home", "knowledge", "question", "record", "review"];
const projectNames = { "router-agent": "Router Agent", "satellite-alert": "告警研判 Agent" };
const projectName = (id) => Object.hasOwn(projectNames, id) ? projectNames[id] : id;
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
function route() {
  try { return decodeURIComponent(location.hash.slice(2)) || "home"; }
  catch { return ""; }
}
const href = (id) => "#/doc/" + encodeURIComponent(id);
const current = () => docs.find((d) => "doc/" + d.id === route().split("?")[0]);
const trackQuestions = (id) =>
  docs
    .filter((d) => d.type === "question" && d.track === id && d.trackOrder)
    .sort((a, b) => a.trackOrder - b.trackOrder);
const groups = (items, key) => Map.groupBy(items, (d) => d[key]);
const trackHref = (id) => "#/track/" + encodeURIComponent(id);
const projectHref = (id) => "#/project/" + encodeURIComponent(id);
const heading = (title) => `<h1 class="page-title">${esc(title)}</h1>`;
const link = (url, title, className = "", active = false) =>
  `<a href="${url}" class="${className}"${active ? ' aria-current="page"' : ""}>${esc(title)}</a>`;
const list = (items) => items.map((d) => link(href(d.id), d.title, "entry")).join("");
const empty = (message) => `<p class="empty">${message}</p>`;
const questions = docs.filter((d) => d.type === "question");
const articles = docs.filter((d) => d.type === "knowledge");
const knowledgeCategories = groups(articles, "category");
const categoryNames = [...knowledgeCategories.keys()].sort(new Intl.Collator("zh-CN").compare);
const firstCategory = knowledgeCategories.has("模型推理与部署") ? "模型推理与部署" : categoryNames[0];
const categoryHref = (category) => "#/knowledge/" + encodeURIComponent(category);
const projects = groups(questions.filter((d) => !d.parent && d.project && d.project !== "none"), "project");
const mainQuestions = questions.filter((d) => !d.parent);
const ordered = (items) => [...items].sort((a, b) => (a.trackOrder ?? Infinity) - (b.trackOrder ?? Infinity));
const levels = ["未学习", "学习中", "已掌握"];

function shelf(title, content) {
  return `<nav class="shelf" aria-label="${title}"><p class="toc-title">${title}</p><div class="shelf-links">${content}</div></nav>`;
}
function knowledgeShelf(active, article) {
  return shelf("知识分类", `<ul class="knowledge-categories">${categoryNames.map((category) => {
    const selected = category === active;
    const categoryLink = link(categoryHref(category), category, "category-link",
      selected && !article);
    const siblings = selected && article ? `<ul class="category-articles">
      ${knowledgeCategories.get(category).map((item) =>
        `<li>${link(href(item.id), item.title, "", item === article)}</li>`).join("")}</ul>` : "";
    return `<li${selected ? ' class="selected-category"' : ""}>${categoryLink}${siblings}</li>`;
  }).join("")}</ul>`);
}
function questionShelf(k) {
  return shelf("题库目录", `<section><h2>技术专题</h2>${Object.entries(tracks).map(([id, t]) =>
    link(trackHref(id), t.title, "", k === "track/" + id)).join("")}
    ${link("#/track/other", "其他技术问题", "", k === "track/other")}</section>
    <section><h2>简历项目</h2>${[...projects.keys()].map((id) =>
      link(projectHref(id), projectName(id), "", k === "project/" + id)).join("")}</section>`);
}
function layout(content, side = "", reading = false) {
  return `<div class="spread${side ? " with-shelf" : ""}${reading ? " reading-spread" : ""}">${reading ? content + side : side + content}</div>`;
}
function home() {
  const last = byId(localStorage.getItem("ink-last-read"));
  const resume = last ? `<section class="home-resume"><h2>继续阅读</h2>
    ${link(href(last.id) + "?resume", last.title, "entry")}</section>` : "";
  return `<div class="home">
    ${heading("面试准备")}
    ${resume}
    <div class="home-columns">
      <div>
        <section class="index-section"><h2>简历项目</h2>
          ${[...projects].map(([id, items]) => `<div class="project-item">
            <h3><a href="${projectHref(id)}">${esc(projectName(id))}${icon("arrow")}</a></h3>
            ${list(ordered(items).slice(0, 2))}
          </div>`).join("")}
        </section>
        <section class="index-section home-topics"><h2>技术专题</h2>
          ${Object.entries(tracks).map(([id, t]) => link(trackHref(id), t.title, "entry")).join("")}
        </section>
      </div>
      <section class="index-section"><h2>最近更新的知识</h2>
        ${articles.slice(0, 4).map((d) => `<div class="home-article">
          <span>${esc(d.category)}</span>${link(href(d.id), d.title)}
        </div>`).join("")}
      </section>
    </div>
  </div>`;
}
function knowledge(category) {
  const items = knowledgeCategories.get(category);
  const entries = items?.length ? `<ul class="knowledge-articles">${items.map((d) =>
    `<li>${link(href(d.id), d.title, "entry")}</li>`).join("")}</ul>` : empty("暂无知识文章");
  return layout(`<section class="knowledge-catalog">
    ${heading(category || names.knowledge)}
    ${entries}
  </section>`, categoryNames.length ? knowledgeShelf(category) : "");
}
function questionIndex() {
  return `<div class="catalog">${heading(names.question)}
    <div class="index-columns">
      <section class="index-section"><h2>技术专题</h2>
        ${Object.entries(tracks).map(([id, t]) => link(trackHref(id), t.title, "entry")).join("")}
        ${link("#/track/other", "其他技术问题", "entry")}</section>
      <section class="index-section"><h2>简历项目</h2>
        ${[...projects.keys()].map((id) => link(projectHref(id), projectName(id), "entry")).join("")}
      </section>
    </div></div>`;
}
function questionRun(items, numbered = false, review = false) {
  return items.map((d, i) => `<section class="question-line" id="item-${esc(d.id)}" aria-labelledby="title-${esc(d.id)}">
    <h2 id="title-${esc(d.id)}" tabindex="-1">
      ${numbered ? `<span class="question-number">${String(i + 1).padStart(2, "0")}</span>` : ""}
      <a href="${href(d.id)}">${esc(d.title)}</a>
    </h2>
    ${questionAnswer(d, docs, { selfTest: review, includeFollowups: !review })}
    ${review ? `<div class="question-actions">${levelControl(d, api)}</div>` : ""}
  </section>`).join("");
}
function trackView(k, title, items, support = []) {
  const contents = items.length > 1 ? `<nav class="sequence-toc" aria-label="题目目录">
    <p class="toc-title">题目目录</p><ol>${items.map((d, i) => `<li>
      <button type="button" data-jump="title-${esc(d.id)}" aria-label="${esc(d.title)}">
        <span class="jump-number">${i + 1}</span><span class="jump-title">${esc(d.title)}</span>
      </button></li>`).join("")}</ol></nav>` : "";
  return layout(`<div class="sequence${contents ? " with-contents" : ""}">${heading(title)}
    ${contents}<div class="sequence-body">
    <div class="question-list">${questionRun(items, true)}</div>
    ${support.length ? `<section class="index-section sequence-support"><h2>关联阅读</h2>${list(support)}</section>` : ""}
    </div></div>`, questionShelf(k), true);
}
function recordIndex() {
  return `<div class="catalog">${heading(names.record)}
    <div class="record-list">${docs.filter((d) => d.type === "record").map((d) =>
      `<a class="entry record-entry" href="${href(d.id)}"><strong>${esc(d.title)}</strong>
        <time datetime="${esc(d.date)}">${esc(d.date)}</time></a>`).join("")}</div>
    <section class="index-section sequence-support"><h2>外部面经</h2>
      ${list(docs.filter((d) => d.type === "reference"))}</section></div>`;
}

function select(id, label, options) {
  return `<select id="${id}" aria-label="${label}">${options.map(([value, title]) =>
    `<option value="${esc(value)}">${esc(title)}</option>`).join("")}</select>`;
}
function reviewView() {
  return `<div class="catalog">
    <div class="title-row">${heading(names.review)}${link("#/favorites", "收藏", "inline-link")}</div>
    <div class="filters">
      ${select("track", "专题", [["", "全部专题"], ...Object.entries(tracks).map(([id, t]) => [id, t.title]), ["other", "其他技术问题"]])}
      ${select("status", "掌握程度", [["", "待复习"], ...levels.map((item) => [item, item])])}
      <button class="mode-button" type="button" id="self-test" aria-pressed="false">自测模式</button>
    </div><div class="question-list" id="review-results"></div></div>`;
}
const normalize = (s) => s.normalize("NFKC").toLowerCase().replace(/[\s_-]/g, "");
function searchResults(query, type) {
  const tokens = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (!tokens.length) return "";
  const items = docs.filter((d) => (!type || d.type === type) && tokens.every((token) =>
    normalize([d.title, d.summary, d.category, ...d.tags, d.company, d.role, d.round,
      d.result, d.date, d.body].join(" ")).includes(token)));
  items.sort((a, b) => Number(tokens.every((t) => normalize(b.title).includes(t))) -
    Number(tokens.every((t) => normalize(a.title).includes(t))));
  return items.map((d) => {
    const match = d.body.split("\n").find((line) => normalize(line).includes(tokens[0]));
    const at = match?.toLowerCase().indexOf(query.trim().split(/\s+/)[0].toLowerCase()) ?? 0;
    return `<a class="entry search-entry" href="${href(d.id)}"><strong>${esc(d.title)}</strong>
      ${match ? `<span>${esc(match.slice(Math.max(0, at - 18), Math.max(0, at - 18) + 95))}</span>` : ""}
    </a>`;
  }).join("") || empty("暂无匹配内容");
}
function searchView() {
  return `<div class="catalog">${heading(names.search)}
    <div class="filters"><input id="query" type="search" aria-label="搜索内容" placeholder="搜索标题或正文">
    ${select("kind", "内容类型", [["", "全部内容"], ...["knowledge", "question", "record", "reference"].map((key) => [key, names[key]])])}
    </div><div id="search-results" aria-live="polite"></div></div>`;
}
function render() {
  const [k, action] = route().split("?");
  const categoryPath = location.hash.slice(2);
  const d = current();
  let content;
  let active = k;
  let title = d?.title || names[k];
  if (d) {
    active = d.type === "reference" ? "record" : d.type;
    const side = d.type === "knowledge" ? knowledgeShelf(d.category, d) : "";
    content = layout(renderReader(d, docs, api), side, !!side);
    if (d.type === "knowledge" || d.type === "question") localStorage.setItem("ink-last-read", d.id);
  } else if (k === "knowledge" || k.startsWith("knowledge/")) {
    active = "knowledge";
    const category = k === "knowledge" ? firstCategory : categoryNames.find((name) => categoryHref(name).slice(2) === categoryPath);
    if (k === "knowledge" || knowledgeCategories.has(category)) {
      title = category || names.knowledge;
      content = knowledge(category);
    }
  } else if (k.startsWith("track/")) {
    const id = k.slice(6);
    const track = Object.hasOwn(tracks, id) ? tracks[id] : null;
    if (track || id === "other") {
      active = "question";
      title = track?.title || "其他技术问题";
      content = trackView(k, title, track ? trackQuestions(id) : mainQuestions.filter((item) => !item.track || !item.trackOrder),
        docs.filter((item) => item.track === id && item.type !== "question"));
    }
  } else if (k.startsWith("project/") && projects.has(k.slice(8))) {
    active = "question";
    title = projectName(k.slice(8));
    content = trackView(k, title, ordered(projects.get(k.slice(8))));
  } else {
    const views = { home, question: questionIndex, record: recordIndex, review: reviewView, search: searchView };
    if (Object.hasOwn(views, k)) content = views[k]();
    else if (["favorites", "reference", "recent"].includes(k)) {
      const items = docs.filter((item) => k === "recent" || (k === "favorites" ? api.fav(item.id) : item.type === "reference"));
      content = `<div class="catalog">${heading(title)}<div class="record-list">${list(items) || empty("暂无收藏")}</div></div>`;
      if (k === "favorites") active = "review";
      if (k === "reference") active = "record";
    }
  }
  document.title = (title || "内容详情") + " · 知序";
  document.querySelector("#app").innerHTML = `
    <header class="mast"><div class="mast-inner">
      <span class="brand">${icon("book", 24)}知序</span>
      <nav aria-label="全局导航">${navKeys.map((key) => link(key === "knowledge" && d?.type === "knowledge" ? categoryHref(d.category) : "#/" + key, names[key], "nav", active === key)).join("")}</nav>
      <a class="search-link" href="#/search" aria-label="搜索"${k === "search" ? ' aria-current="page"' : ""}>${icon("search")}<span>搜索</span></a>
    </div></header>
    <main>${content || `<div class="catalog">${heading("找不到该内容")}</div>`}</main>`;
  const siblings = document.querySelector(".category-articles");
  const activeArticle = siblings?.querySelector('[aria-current="page"]');
  if (activeArticle) siblings.scrollTop = activeArticle.offsetTop;
  document.querySelector(".sequence-toc")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-jump]");
    if (!button) return;
    const title = document.getElementById(button.dataset.jump);
    title.focus({ preventScroll: true });
    title.scrollIntoView();
  });
  if (d) mountReader(d, api, action === "resume");
  else if (k === "review") {
    const track = document.querySelector("#track");
    const status = document.querySelector("#status");
    const results = document.querySelector("#review-results");
    const selfTest = document.querySelector("#self-test");
    const syncAnswers = () => {
      const testing = selfTest.getAttribute("aria-pressed") === "true";
      results.querySelectorAll("[data-reveal]").forEach((button) => {
        button.hidden = !testing;
        button.setAttribute("aria-expanded", "false");
        button.textContent = "查看答案";
        button.nextElementSibling.hidden = testing;
      });
    };
    selfTest.onclick = () => {
      const testing = selfTest.getAttribute("aria-pressed") === "true";
      selfTest.setAttribute("aria-pressed", String(!testing));
      selfTest.textContent = testing ? "自测模式" : "退出自测";
      syncAnswers();
    };
    results.onclick = (event) => {
      const button = event.target.closest("[data-reveal]");
      if (!button) return;
      const answer = button.nextElementSibling;
      answer.hidden = !answer.hidden;
      button.setAttribute("aria-expanded", String(!answer.hidden));
      button.textContent = answer.hidden ? "查看答案" : "隐藏答案";
    };
    const refresh = () => {
      const found = questions.filter((item) =>
        (!track.value || (track.value === "other" ? !item.track : item.track === track.value)) &&
        (status.value ? api.level(item.id) === status.value : api.level(item.id) !== "已掌握"));
      found.sort((a, b) => levels.indexOf(api.level(b.id)) - levels.indexOf(api.level(a.id)));
      results.innerHTML = questionRun(found, false, true) || empty("没有符合条件的问题");
      mountProse(results, docs);
      syncAnswers();
    };
    track.onchange = status.onchange = refresh;
    results.onchange = (e) => {
      if (!e.target.matches("[data-level]")) return;
      const id = e.target.closest(".question-line").id.slice(5);
      api.setLevel(id, e.target.value);
      const row = e.target.closest(".question-line");
      if (status.value ? e.target.value !== status.value : e.target.value === "已掌握") {
        const next = row.nextElementSibling || row.previousElementSibling;
        (next?.querySelector("h2") || status).focus();
        row.remove();
        if (!results.querySelector(".question-line")) results.innerHTML = empty("没有符合条件的问题");
      }
    };
    refresh();
  } else if (k === "search") {
    const query = document.querySelector("#query");
    const kind = document.querySelector("#kind");
    query.oninput = kind.onchange = () => {
      document.querySelector("#search-results").innerHTML = searchResults(query.value, kind.value);
    };
    query.focus();
  }
  if (k !== "review") mountProse(document.querySelector("main"), docs);
}
function search() {
  if (route() === "search") document.querySelector("#query")?.focus();
  else location.hash = "/search";
}
window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    search();
  }
});
window.addEventListener("hashchange", () => {
  scrollTo(0, 0);
  render();
});
render();
