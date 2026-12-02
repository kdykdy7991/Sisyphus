import "./style.css";
import { icon } from "./icons.js";
import { renderReader, mountReader, mountProse } from "./reader.js";
import tracks from "./tracks.json";
import projects from "./projects.json";
import { paintRatings, parseRatings, contentHash, ratingControl, ratingFile, ratingKey, ratingLabels, readRatings, saveRatings } from "./ratings.js";
import { docHref as href } from "./content-links.js";
import { archiveCategory, archiveProjects, archiveAliases, archiveDocumentId } from "./project-archives.js";
import { writeClipboard } from "./content-id.js";
const files = import.meta.glob([
  "./content/{knowledge,question,record,reference}/**/*.md",
  "!**/{private,inbox,sources,raw,maintenance}/**",
], {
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
const byId = (id) => docs.find((d) => d.id === archiveDocumentId(id));
const names = {
  home: "首页", knowledge: "知识库", question: "题库", record: "面经",
  search: "搜索", recent: "最近更新", reference: "外部面经",
};
const navKeys = ["home", "knowledge", "question", "record"];

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
let noticeTimer;
function notice(message, tone = "info") {
  const main = document.querySelector("main");
  if (!main) return;
  let box = main.querySelector(".notice");
  if (!box) {
    box = document.createElement("div");
    box.className = "notice";
    box.setAttribute("role", "status");
    main.append(box);
  }
  box.textContent = message;
  box.dataset.tone = tone;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => box.remove(), 3200);
}
let memory = JSON.parse(localStorage.getItem("ink-study") || "{}");
function save() {
  localStorage.setItem("ink-study", JSON.stringify(memory));
}
let archiveFavoritesChanged = false;
for (const [old, target] of Object.entries(archiveAliases)) {
  if (!memory[old]?.fav || memory[target]?.fav !== undefined) continue;
  memory[target] = { ...memory[target], fav: true };
  archiveFavoritesChanged = true;
}
if (archiveFavoritesChanged) save();
const api = {
  fav: (id) => !!memory[id]?.fav,
  toggle(id) {
    memory[id] = { ...memory[id], fav: !this.fav(id) };
    save();
  },
};
function route() {
  try { return decodeURIComponent(location.hash.slice(2)) || "home"; }
  catch { return ""; }
}
const current = () => byId(route().split("?")[0].match(/^doc\/(.+)$/)?.[1]);
const sequenceItems = (group) => group.questions.map(byId).filter(Boolean);
const groups = (items, key) => Map.groupBy(items, (d) => d[key]);
const heading = (title) => `<h1 class="page-title">${esc(title)}</h1>`;
const link = (url, title, className = "", active = false) =>
  `<a href="${url}" class="${className}"${active ? ' aria-current="page"' : ""}>${esc(title)}</a>`;
const contentRow = (d, title = link(href(d.id), d.title)) =>
  `<div class="entry content-entry">${title}</div>`;
const list = (items) => items.map((d) => contentRow(d)).join("");
const empty = (message) => `<p class="empty">${message}</p>`;
const questions = docs.filter((d) => d.type === "question");
const articles = docs.filter((d) => d.type === "knowledge");
const contentHashes = new Map([...questions, ...articles].map((d) => [d.id, contentHash(d)]));
readRatings(contentHashes, true);
const knowledgeCategories = groups(articles, "category");
const categoryNames = [...knowledgeCategories.keys()].sort(new Intl.Collator("zh-CN").compare);
const firstCategory = knowledgeCategories.has("模型推理与部署") ? "模型推理与部署" : categoryNames[0];
const knowledgeListViews = new Map();
const questionListViews = new Map();
const categoryHref = (category) => "#/knowledge/" + encodeURIComponent(category);
const archiveHref = (project) => categoryHref(archiveCategory) + "/" + project;
const archiveArticles = groups(knowledgeCategories.get(archiveCategory) || [], "archiveProject");
const projectArticles = (id) => [...(archiveArticles.get(id) || [])].sort((a, b) =>
  Number(b.id === "archive-" + id) - Number(a.id === "archive-" + id));
const mainQuestions = questions.filter((d) => !d.parent);
function withFollowups(items) {
  const seen = new Set(items.map((item) => item.id));
  const ordered = [];
  function append(item) {
    ordered.push(item);
    for (const id of item.followups ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      append(byId(id));
    }
  }
  items.forEach(append);
  return ordered;
}
const visibleTracks = Object.fromEntries(Object.entries(tracks).filter(([, track]) => !track.mergedInto));
const trackQuestionIds = new Set(Object.values(visibleTracks).flatMap((track) =>
  withFollowups(sequenceItems(track)).map((item) => item.id)));
const otherQuestions = withFollowups(mainQuestions).filter((item) => !trackQuestionIds.has(item.id));

function knowledgeSidebar(category) {
  return categoryNames.length ? `<nav class="bank-sidebar" aria-label="知识分类">
    ${categoryNames.map((name) => link(categoryHref(name), name, "", name === category)).join("")}
  </nav>` : "";
}
function restoreListScroll(view) {
  if (!view) return;
  requestAnimationFrame(() => {
    if (view.hash === location.hash) scrollTo(0, view.scrollY);
  });
}
function readerSidebar({ title, label, backHref, backLabel }) {
  const expanded = matchMedia("(min-width: 661px)").matches;
  return `<aside class="bank-sidebar reader-sidebar">
    <a class="reader-back" href="${esc(backHref)}">${icon("back")}<span>${backLabel}</span></a>
    <div class="reader-sidebar-heading">${label}</div>
    <details${expanded ? " open" : ""}>
      <summary>${esc(title)}</summary>
      <nav aria-label="${esc(title)}${label}">
        <ol class="reader-sidebar-items"></ol>
      </nav>
      <div class="reader-sidebar-pages"></div>
    </details>
  </aside>`;
}
function mountSidebar(aside, { item, items, context = "" }) {
  const list = aside.querySelector(".reader-sidebar-items");
  const controls = aside.querySelector(".reader-sidebar-pages");
  const last = Math.max(1, Math.ceil(items.length / listPageSize));
  let page = 1 + Math.floor(Math.max(0, items.indexOf(item)) / listPageSize);
  const show = () => {
    const offset = (page - 1) * listPageSize;
    list.innerHTML = items.slice(offset, offset + listPageSize).map((entry, index) =>
      `<li>${numberedLink(href(entry.id) + (context ? "?" + context : ""), entry.title, offset + index, entry === item)}</li>`).join("");
    list.scrollTop = 0;
    if (last > 1) {
      controls.innerHTML = `<nav aria-label="目录分页">
        <button type="button" data-step="-1"${page === 1 ? " disabled" : ""}>上一页</button>
        <span aria-live="polite">${page} / ${last}</span>
        <button type="button" data-step="1"${page === last ? " disabled" : ""}>下一页</button>
      </nav>`;
    }
  };
  controls.addEventListener("click", (event) => {
    const button = event.target.closest("[data-step]");
    if (!button || button.disabled) return;
    const step = Number(button.dataset.step);
    page += step;
    show();
    (controls.querySelector(`[data-step="${step}"]:enabled`) || controls.querySelector("button:enabled")).focus();
  });
  show();
}
function home() {
  const last = byId(localStorage.getItem("ink-last-read"));
  const resumeIcon = { knowledge: "book", question: "question", record: "record", reference: "record" };
  const resumeMeta = last ? [last.source || names[last.type], last.category].filter(Boolean).join(" · ") : "";
  return `<div class="home">
    <h1>知序</h1>
    <form class="home-search" role="search" aria-label="全局搜索">
      ${icon("search", 22)}
      <input id="home-query" type="search" name="q" aria-label="搜索内容"
        placeholder="搜索知识、题目或面经" required>
      <button type="submit">搜索</button>
    </form>
    ${last ? `<section class="home-resume" aria-labelledby="recent-reading">
      <h2 id="recent-reading">继续阅读</h2>
      <a href="${href(last.id)}${last.type === "knowledge" ? "?resume" : ""}">
        ${icon(resumeIcon[last.type], 20)}
        <span class="home-resume-content">
          <span class="home-resume-meta">${esc(resumeMeta)}</span>
          <span class="home-resume-title">${esc(last.title)}</span>
        </span>
        ${icon("arrow", 16)}
      </a>
    </section>` : ""}
  </div>`;
}
function numberedLink(url, title, index, active = false) {
  return `<a class="numbered-link" href="${url}"${active ? ' aria-current="page"' : ""}><span class="list-number">${index + 1}.</span><span>${esc(title)}</span></a>`;
}
const listPageSize = 30;
function paginate(items, route, query) {
  const params = new URLSearchParams(query);
  const last = Math.max(1, Math.ceil(items.length / listPageSize));
  const page = Math.min(last, Math.max(1, parseInt(params.get("page"), 10) || 1));
  const offset = (page - 1) * listPageSize;
  const pageHref = (number) => {
    const next = new URLSearchParams(params);
    if (number > 1) next.set("page", number);
    else next.delete("page");
    return "#/" + route + (next.size ? "?" + next : "");
  };
  const numbers = [...new Set([1, page - 1, page, page + 1, last])]
    .filter((number) => number >= 1 && number <= last).sort((a, b) => a - b);
  const nav = last > 1 ? `<nav class="list-pagination" aria-label="列表分页">
    ${page > 1 ? link(pageHref(page - 1), "上一页") : ""}
    ${numbers.map((number, index) =>
      (index && number - numbers[index - 1] > 1 ? '<span aria-hidden="true">…</span>' : "") +
      (number === page ? `<span aria-current="page" aria-label="第 ${number} 页">${number}</span>` :
        `<a href="${esc(pageHref(number))}" aria-label="第 ${number} 页">${number}</a>`)).join("")}
    ${page < last ? link(pageHref(page + 1), "下一页") : ""}
  </nav>` : "";
  return { entries: items.slice(offset, offset + listPageSize), offset, nav, url: pageHref(page) };
}
function knowledge(category, project, query) {
  const archive = category === archiveCategory;
  const items = archive ? (project ? projectArticles(project) : []) : knowledgeCategories.get(category) || [];
  const { entries: pageItems, offset, nav } = paginate(items, project ? archiveHref(project).slice(2) : categoryHref(category).slice(2), query);
  const sidebar = knowledgeSidebar(category);
  const projectNav = archive ? `<nav class="archive-projects" aria-label="档案项目">
    ${Object.entries(archiveProjects).map(([id, name]) => link(archiveHref(id), name, "", id === project)).join("")}
  </nav>` : "";
  const entries = items?.length ? `<ol class="knowledge-articles" role="list">${pageItems.map((d, index) => `
    <li class="article-line">
      <div class="bank-row"><h3>${numberedLink(href(d.id), d.title, offset + index)}</h3></div>
    </li>`).join("")}</ol>` : empty(archive ? (project ? "本期未整理该项目档案。" : "选择一个项目，查看实现与验收记录。") : "暂无知识文章");
  return `<div class="catalog knowledge-catalog">
    ${heading(names.knowledge)}
    <div class="bank-content${sidebar ? " with-bank-sidebar" : ""}">
      ${sidebar}
      <div class="bank-list">
        ${category ? `<div class="bank-list-header"><h2>${esc(category)}</h2></div>` : ""}
        ${projectNav}
        ${entries}
        ${nav}
      </div>
    </div>
  </div>`;
}
function questionRun(items, sequence, offset) {
  return items.map((d, index) => `<section class="question-line" id="item-${esc(d.id)}" aria-labelledby="title-${esc(d.id)}">
    <div class="bank-row">
      <h3 id="title-${esc(d.id)}" tabindex="-1">
        ${numberedLink(href(d.id) + (sequence ? "?" + sequence : ""), d.title, offset + index)}
      </h3>
      ${ratingControl(d.id)}
    </div>
  </section>`).join("");
}
function recordIndex() {
  return `<div class="catalog">${heading(names.record)}
    <div class="record-list">${docs.filter((d) => d.type === "record").map((d) =>
      contentRow(d, `<a class="record-entry" href="${href(d.id)}"><strong>${esc(d.title)}</strong>
        <time datetime="${esc(d.date)}">${esc(d.date)}</time></a>`)).join("")}</div>
    <section class="index-section sequence-support"><h2>外部面经</h2>
      ${list(docs.filter((d) => d.type === "reference"))}</section></div>`;
}

function select(id, label, options) {
  return `<select id="${id}" aria-label="${label}">${options.map(([value, title]) =>
    `<option value="${esc(value)}">${esc(title)}</option>`).join("")}</select>`;
}
function questionIndex(title, route) {
  const mode = route.split("/")[0];
  const navigation = (path, label, active) =>
    `<a href="#/${esc(path)}" data-question-route="${esc(path)}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  const sections = mode === "project" ? projects : { ...visibleTracks, other: { title: "其他技术问题" } };
  const sidebar = mode === "question" ? "" : `<nav class="bank-sidebar" aria-label="${mode === "project" ? "简历项目" : "技术专题"}">
    ${Object.entries(sections).map(([id, section]) =>
      navigation(mode + "/" + id, section.title, route === mode + "/" + id)).join("")}
  </nav>`;
  return `<div class="catalog question-bank">
    ${heading(names.question)}
    <div class="bank-toolbar">
      <nav class="bank-tabs" aria-label="题库浏览方式">
        ${Object.keys(projects).length ? navigation(mode === "project" ? route : "project/" + Object.keys(projects)[0], "按简历", mode === "project") : ""}
        ${navigation(mode === "track" ? route : "track/" + (Object.keys(visibleTracks)[0] || "other"), "按技术专题", mode === "track")}
        ${navigation("question", "全部问答", mode === "question")}
      </nav>
      <div class="filters">
        ${select("quality-filter", "问答评分", [["", "问答评分"], ...ratingLabels.map((label, n) => [n, n ? n + " 星 · " + label : "未评分"])])}
      </div>
    </div>
    <div class="bank-content${sidebar ? " with-bank-sidebar" : ""}">
      ${sidebar}
      <div class="bank-list">
        <div class="bank-list-header">
          <h2>${esc(mode === "question" ? "全部问答" : title)}</h2>
          <div class="bank-actions">
            ${select("favorite-filter", "收藏状态", [["", "收藏状态"], ["saved", "已收藏"], ["unsaved", "未收藏"]])}
            <details class="bank-rating-tools">
              <summary>评分管理</summary>
              <div>
                <button type="button" id="ratings-export" class="mode-button">导出评分</button>
                <button type="button" id="ratings-import" class="mode-button">导入评分</button>
                <input id="ratings-file" type="file" accept=".json,application/json" hidden>
              </div>
            </details>
          </div>
        </div>
        <p id="rating-message" role="status" hidden></p>
        <div class="question-list" id="question-results"></div>
      </div>
    </div>
  </div>`;
}
const normalize = (s) => s.normalize("NFKC").toLowerCase().replace(/[\s_-]/g, "");
function searchResults(query, type) {
  const tokens = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (!tokens.length) return "";
  const items = docs.filter((d) => (!type || d.type === type) && tokens.every((token) =>
    normalize([d.id, d.title, d.summary, d.category, archiveProjects[d.archiveProject], ...d.tags, d.company, d.role, d.round,
      d.result, d.date, d.body].join(" ")).includes(token)));
  const priority = (d) => d.id === query.trim().toLowerCase() ? 2 :
    Number(tokens.every((token) => normalize(d.title).includes(token)));
  items.sort((a, b) => priority(b) - priority(a));
  return items.map((d) => {
    const match = d.body.split("\n").find((line) => normalize(line).includes(tokens[0]));
    const at = match?.toLowerCase().indexOf(query.trim().split(/\s+/)[0].toLowerCase()) ?? 0;
    return contentRow(d, `<a class="search-entry" href="${href(d.id)}"><strong>${esc(d.title)}</strong>
      ${match ? `<span>${esc(match.slice(Math.max(0, at - 18), Math.max(0, at - 18) + 95))}</span>` : ""}
    </a>`);
  }).join("") || empty("暂无匹配内容");
}
function searchView() {
  return `<div class="catalog">${heading(names.search)}
    <div class="filters"><div class="search-field">${icon("search", 17)}<input id="query" type="search" aria-label="搜索内容" placeholder="搜索标题或正文"></div>
    ${select("kind", "内容类型", [["", "全部内容"], ...["knowledge", "question", "record", "reference"].map((key) => [key, names[key]])])}
    </div><div id="search-results" aria-live="polite"></div></div>`;
}
function matchesQuestionFilters(item, ratings, score, favorite) {
  return (!score || (ratings.get(item.id) || 0) === Number(score)) &&
    (!favorite || api.fav(item.id) === (favorite === "saved"));
}
function render() {
  const [k, action] = route().split("?");
  if (k.startsWith("doc/")) {
    const id = k.slice(4);
    const target = archiveDocumentId(id);
    if (target !== id) {
      history.replaceState(null, "", href(target));
      return render();
    }
  }
  if (k === "review" || k === "favorites") {
    const filter = k === "favorites" ? "?favorite=saved" : "";
    history.replaceState(null, "", "#/question" + filter);
    return render();
  }
  const categoryPath = location.hash.slice(2);
  const [path, query] = categoryPath.split("?");
  const trackRoute = k.startsWith("doc/") ? action : k;
  const legacyTrackId = trackRoute?.match(/^track\/([a-z0-9-]+)$/)?.[1];
  const mergedTrackId = legacyTrackId && tracks[legacyTrackId]?.mergedInto;
  if (mergedTrackId) {
    const target = "track/" + mergedTrackId;
    const next = k.startsWith("doc/") ? path + "?" + target : target + (query ? "?" + query : "");
    history.replaceState(null, "", "#/" + next);
    return render();
  }
  const isHome = k === "home";
  const [groupKind, groupId] = k.split("/");
  const track = groupKind === "track" && Object.hasOwn(tracks, groupId) ? tracks[groupId] : null;
  const project = groupKind === "project" && Object.hasOwn(projects, groupId) ? projects[groupId] : null;
  const other = k === "track/other";
  const inQuestionBank = k === "question" || track || project || other;
  const d = current();
  let content;
  let sidebarConfig;
  let active = k;
  let title = d?.title || names[k];
  if (d) {
    active = d.type === "reference" ? "record" : d.type;
    const [kind, id] = (action || "").split("/");
    const requested = kind === "track" && id === "other"
      ? otherQuestions
      : kind === "track" && Object.hasOwn(tracks, id) ? withFollowups(sequenceItems(tracks[id]))
      : kind === "project" && Object.hasOwn(projects, id) ? withFollowups(sequenceItems(projects[id])) : [];
    const defaultTrack = Object.values(visibleTracks).find((track) => withFollowups(sequenceItems(track)).includes(d));
    const inSequence = action === kind + "/" + id && requested.includes(d);
    const sequence = inSequence ? requested : defaultTrack ? withFollowups(sequenceItems(defaultTrack)) : [];
    const context = inSequence ? kind + "/" + id : "";
    const reader = renderReader(d, docs, api, sequence, context);
    if (d.type === "knowledge") {
      const project = d.archiveProject;
      sidebarConfig = {
        item: d, items: project ? projectArticles(project) : knowledgeCategories.get(d.category),
        title: project ? archiveProjects[project] : d.category, label: "文章目录",
        backHref: knowledgeListViews.get(project || d.category)?.hash || (project ? archiveHref(project) : categoryHref(d.category)),
        backLabel: project ? "返回项目档案" : "返回知识库",
      };
    } else if (d.type === "question") {
      const scope = context || "question";
      const group = kind === "project" ? projects[id] : tracks[id];
      const backHref = questionListViews.get(scope)?.hash || "#/" + scope;
      const items = inSequence ? requested : withFollowups(mainQuestions);
      const params = new URLSearchParams(backHref.split("?")[1]);
      const ratings = readRatings(contentHashes);
      const filtered = items.filter((entry) =>
        matchesQuestionFilters(entry, ratings, params.get("score"), params.get("favorite")));
      sidebarConfig = {
        item: d, items: filtered.includes(d) ? filtered : items,
        title: inSequence ? group?.title || "其他技术问题" : "全部问答", label: "题目目录",
        backHref, backLabel: "返回题库", context,
      };
    }
    content = sidebarConfig
      ? `<div class="catalog bank-content with-bank-sidebar">${readerSidebar(sidebarConfig)}${reader}</div>`
      : `<div class="spread">${reader}</div>`;
    localStorage.setItem("ink-last-read", d.id);
  } else if (k === "knowledge" || k.startsWith("knowledge/")) {
    active = "knowledge";
    const archiveRoute = k.match(/^knowledge\/项目档案\/([a-z-]+)$/);
    const project = archiveRoute && Object.hasOwn(archiveProjects, archiveRoute[1]) ? archiveRoute[1] : undefined;
    const category = project ? archiveCategory : k === "knowledge" ? firstCategory :
      categoryNames.find((name) => "knowledge/" + name === k);
    if (k === "knowledge" || knowledgeCategories.has(category)) {
      title = project ? archiveProjects[project] : category || names.knowledge;
      content = knowledge(category, project, query);
      restoreListScroll(knowledgeListViews.get(project || category));
    }
  } else if (inQuestionBank) {
    active = "question";
    title = track?.title || project?.title || (other ? "其他技术问题" : names.question);
    content = questionIndex(title, k);
  } else {
    const views = { home, record: recordIndex, search: searchView };
    if (Object.hasOwn(views, k)) content = views[k]();
    else if (["reference", "recent"].includes(k)) {
      const items = docs.filter((item) => k === "recent" || item.type === "reference");
      content = `<div class="catalog">${heading(title)}<div class="record-list">${list(items)}</div></div>`;
      if (k === "reference") active = "record";
    }
  }
  document.title = isHome ? "知序" : (title || "内容详情") + " · 知序";
  document.querySelector("#app").innerHTML = `
    <header class="mast${isHome ? " home-mast" : ""}"><div class="mast-inner">
      ${isHome ? "" : `<span class="brand">${icon("book", 24)}知序</span>`}
      <nav aria-label="全局导航">${navKeys.map((key) => link(key === "knowledge" && d?.type === "knowledge" ? categoryHref(d.category) : "#/" + key, names[key], "nav", active === key)).join("")}</nav>
      ${isHome ? "" : `<a class="search-link" href="#/search" aria-label="搜索"${k === "search" ? ' aria-current="page"' : ""}>${icon("search")}<span>搜索</span></a>`}
    </div></header>
    <main${isHome ? ' class="home-page"' : ""}>${content || `<div class="catalog">${heading("找不到该内容")}</div>`}
      <span id="copy-status" class="visually-hidden" role="status"></span>
    </main>`;
  const main = document.querySelector("main");
  if (sidebarConfig) mountSidebar(main.querySelector(".reader-sidebar"), sidebarConfig);
  const knowledgeList = main.querySelector(".knowledge-articles");
  if (main.querySelector(".knowledge-catalog") && knowledgeList) {
    knowledgeList.addEventListener("click", (event) => {
      const articleLink = event.target.closest("a");
      const article = articleLink && byId(articleLink.hash.slice("#/doc/".length));
      if (article) knowledgeListViews.set(article.archiveProject || article.category, { hash: location.hash, scrollY });
    });
  }
  let copyFeedback;
  main.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy-id]");
    if (!button) return;
    const id = button.dataset.copyId;
    const copied = await writeClipboard(id);
    const status = main.querySelector("#copy-status");
    status.textContent = copied ? `已复制内容 ID ${id}` : `无法复制内容 ID ${id}，可手动选中`;
    button.dataset.copyState = copied ? "done" : "failed";
    clearTimeout(copyFeedback);
    for (const previous of main.querySelectorAll("[data-copy-state]"))
      if (previous !== button) delete previous.dataset.copyState;
    copyFeedback = setTimeout(() => {
      delete button.dataset.copyState;
      status.textContent = "";
    }, 1800);
  });
  let ratingsChanged = (ratings) => paintRatings(main, ratings);
  main.addEventListener("click", (event) => {
    const button = event.target.closest("[data-score]");
    if (!button) return;
    const control = button.closest("[data-rating]");
    const id = control.dataset.rating;
    if (!contentHashes.has(id)) return;
    const ratings = readRatings(contentHashes);
    const score = Number(button.dataset.score);
    if (score) ratings.set(id, score);
    else ratings.delete(id);
    try {
      saveRatings(ratings, contentHashes);
      if (!score && document.activeElement === button) control.querySelector("button").focus({ preventScroll: true });
      ratingsChanged(ratings, id);
    } catch {
      notice("评分未能保存，请检查浏览器的本地存储。", "error");
    }
  });
  const syncRatings = (event) => {
    if (event.key === ratingKey || event.key === null) ratingsChanged(readRatings(contentHashes));
  };
  window.addEventListener("storage", syncRatings);
  window.addEventListener("hashchange", () => window.removeEventListener("storage", syncRatings), { once: true });
  if (d) {
    if (d.type === "question" && action) {
      const directoryLinks = new Map([...main.querySelectorAll(".reader-sidebar-items a")].map((link) =>
        [link.hash.split("?")[0], link.hash]));
      for (const link of main.querySelectorAll('.reader a[href^="#/doc/"]')) {
        const contextualHref = directoryLinks.get(link.hash);
        if (contextualHref) link.href = contextualHref;
      }
    }
    mountReader(d, api, action === "resume");
  } else if (inQuestionBank) {
    const filter = document.querySelector("#quality-filter");
    const favorite = document.querySelector("#favorite-filter");
    const results = document.querySelector("#question-results");
    results.addEventListener("click", (event) => {
      if (event.target.closest(".question-line .numbered-link")) {
        questionListViews.set(k, { hash: location.hash, scrollY });
      }
    });
    restoreListScroll(questionListViews.get(k));
    const params = new URLSearchParams(categoryPath.split("?")[1]);
    const filters = { score: filter, favorite };
    for (const [name, control] of Object.entries(filters)) {
      control.value = params.get(name) || "";
      if (control.selectedIndex < 0) control.selectedIndex = 0;
    }
    const group = track || project;
    const candidates = group ? withFollowups(sequenceItems(group))
      : other ? otherQuestions : withFollowups(mainQuestions);
    const filterQuery = () => {
      const values = new URLSearchParams();
      for (const [name, control] of Object.entries(filters))
        if (control.value) values.set(name, control.value);
      return values.size ? "?" + values : "";
    };
    const matchScore = (ratings, id) => !filter.value || (ratings.get(id) || 0) === Number(filter.value);
    const emptyQuestions = empty("没有符合条件的问题");
    const refresh = (ratings = readRatings(contentHashes)) => {
      const found = candidates.filter((item) =>
        matchesQuestionFilters(item, ratings, filter.value, favorite.value));
      const saved = k === "question" && favorite.value === "saved" && !filter.value
        ? docs.filter((item) => item.type !== "question" && api.fav(item.id)) : [];
      const pageParams = new URLSearchParams(filterQuery());
      const requestedPage = new URLSearchParams(location.hash.split("?")[1]).get("page");
      if (requestedPage) pageParams.set("page", requestedPage);
      const { entries, offset, nav, url } = paginate(found, k, pageParams);
      if (requestedPage && url !== location.hash) history.replaceState(null, "", url);
      results.innerHTML = (questionRun(entries, k !== "question" ? k : "", offset) + nav +
        (saved.length && !offset ? `<section class="index-section"><h2>其他收藏</h2>${list(saved)}</section>` : "")) || emptyQuestions;
      paintRatings(results, ratings);
    };
    const updateScopeLinks = () => {
      for (const link of main.querySelectorAll("[data-question-route]"))
        link.href = "#/" + link.dataset.questionRoute + filterQuery();
    };
    updateScopeLinks();
    for (const control of Object.values(filters)) control.onchange = () => {
      history.replaceState(null, "", "#/" + k + filterQuery());
      updateScopeLinks();
      refresh();
    };
    ratingsChanged = (ratings, id) => {
      if (filter.value && !id) return refresh(ratings);
      const row = id && document.getElementById("item-" + id);
      if (row && !matchScore(ratings, id)) {
        const hadFocus = row.contains(document.activeElement);
        refresh(ratings);
        if (hadFocus) (results.querySelector(".question-line h3") || filter).focus({ preventScroll: true });
        return;
      }
      paintRatings(results, ratings);
    };
    const file = document.querySelector("#ratings-file");
    const message = document.querySelector("#rating-message");
    document.querySelector("#ratings-export").onclick = () => {
      const data = ratingFile(readRatings(contentHashes), contentHashes);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
      const download = document.createElement("a");
      download.href = url;
      download.download = "zhixu-question-ratings.json";
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    document.querySelector("#ratings-import").onclick = () => file.click();
    file.onchange = async () => {
      const selected = file.files[0];
      if (!selected) return;
      try {
        const imported = parseRatings(JSON.parse(await selected.text()));
        const ratings = readRatings(contentHashes);
        let accepted = 0;
        let unknown = 0;
        let stale = 0;
        for (const [id, { score, hash }] of imported) {
          if (!contentHashes.has(id)) {
            unknown++;
          } else if (contentHashes.get(id) !== hash) {
            stale++;
          } else {
            ratings.set(id, score);
            accepted++;
          }
        }
        if (accepted) saveRatings(ratings, contentHashes);
        message.textContent = `已导入 ${accepted} 条${stale ? `，跳过 ${stale} 条内容已变更或缺少哈希的评分` : ""}${unknown ? `，跳过 ${unknown} 条未知内容` : ""}。`;
        ratingsChanged(ratings);
      } catch (error) {
        message.textContent = "导入失败。请确认文件是有效的知序评分 JSON，且浏览器允许本地存储。";
      } finally {
        message.hidden = false;
        file.value = "";
      }
    };
    refresh();
  } else if (isHome) {
    const form = document.querySelector(".home-search");
    form.onsubmit = (event) => {
      event.preventDefault();
      const query = form.elements.q.value.trim();
      if (query) location.hash = "/search?" + new URLSearchParams({ q: query });
    };
  } else if (k === "search") {
    const query = document.querySelector("#query");
    const kind = document.querySelector("#kind");
    const params = new URLSearchParams(categoryPath.split("?")[1]);
    query.value = params.get("q") || "";
    kind.value = params.get("type") || "";
    if (kind.selectedIndex < 0) kind.selectedIndex = 0;
    const refresh = () => {
      document.querySelector("#search-results").innerHTML = searchResults(query.value, kind.value);
    };
    query.oninput = kind.onchange = () => {
      const filters = new URLSearchParams();
      if (query.value.trim()) filters.set("q", query.value.trim());
      if (kind.value) filters.set("type", kind.value);
      history.replaceState(null, "", "#/search" + (filters.size ? "?" + filters : ""));
      refresh();
    };
    if (query.value) refresh();
    else query.focus();
  }
  if (!inQuestionBank) {
    mountProse(main);
    paintRatings(main, readRatings(contentHashes));
  }
}
function search() {
  const input = document.querySelector("#home-query, #query");
  if (input) input.focus();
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
if (import.meta.env.DEV) render();
else fetch("/__question-documents", { cache: "no-store" }).then(async (response) => {
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
  const updated = await response.json();
  if (!Array.isArray(updated)) return;
  for (const raw of updated) {
    const newline = raw.indexOf("\n");
    const meta = JSON.parse(raw.slice(0, newline));
    const doc = byId(meta.id);
    if (doc && doc.type === "question") Object.assign(doc, meta, { body: raw.slice(newline + 1) });
  }
  window.questionEditing = true;
}).catch(() => {}).finally(render);
