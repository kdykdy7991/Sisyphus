import "./style.css";
import "./reader.css";
import { icon } from "./icons.js";
import { bundles, entries } from "virtual:study-catalog";
import bundledTracks from "./tracks.json";
import bundledProjects from "./projects.json";
import { paintRatings, ratingControl, ratingLabels, readRatings, syncRatings } from "./ratings.js";
import { docHref as href } from "./content-links.js";
import { archiveCategory, archiveProjects, archiveAliases, archiveDocumentId } from "./project-archives.js";
import { writeClipboard } from "./content-id.js";
import { sortQuestions } from "./question-order.js";
import { importQuestionsControl, mountQuestionImport } from "./question-import-ui.js";
import { mountQuestionGroups, mountTrackEditor, trackEditorControl } from "./question-organizer-ui.js";
import { mountAutoHideHeader } from "./auto-hide-header.js";
const byDate = (a, b) => b.date.localeCompare(a.date);
const docs = [...entries].sort(byDate);
const bundledById = new Map(entries.map((doc) => [doc.id, doc]));
const documentsById = new Map(bundledById);
const byId = (id) => documentsById.get(archiveDocumentId(id));
let reader;

async function readQuestionLibrary(params) {
  const response = await fetch("/__question-documents?" + params, { cache: "no-store" });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  return response.json();
}

async function loadBodies(items) {
  const missing = items.filter((doc) => doc.body === undefined);
  const grouped = Map.groupBy(missing, (doc) => doc.bundle);
  const live = grouped.get(undefined) || [];
  grouped.delete(undefined);
  const loads = Array.from(grouped, async ([bundle, documents]) => {
    const { default: bodies } = await bundles[bundle]();
    for (const doc of documents) {
      if (typeof bodies[doc.id] !== "string") throw new Error("正文目录已更新，请刷新页面。");
      doc.body = bodies[doc.id];
    }
  });
  for (let offset = 0; offset < live.length; offset += 32) {
    const documents = live.slice(offset, offset + 32);
    loads.push((async () => {
      const ids = documents.map((doc) => doc.id).join(",");
      const bodies = await readQuestionLibrary(new URLSearchParams({ format: "bodies", ids }));
      const byId = new Map((bodies || []).map((doc) => [doc.id, doc]));
      for (const doc of documents) {
        const current = byId.get(doc.id);
        if (current?.bodyRevision !== doc.bodyRevision) throw new Error("题目已更新，请刷新页面。");
        doc.body = current.body;
      }
    })());
  }
  await Promise.all(loads);
}
const names = {
  home: "首页", knowledge: "知识文章", question: "知识点", archive: archiveCategory, record: "面经",
  search: "搜索", recent: "最近更新", reference: "外部面经",
};
const navKeys = ["home", "question", "archive", "record"];
const contentSection = (d) => d.archiveProject ? "archive" : d.type;

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
let noticeTimer;
let ratingsChanged = () => {};
let refreshSearch = () => {};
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
const articles = docs.filter((d) => d.type === "knowledge");
const knowledgeCategories = groups(articles, "category");
const knowledgeListViews = new Map();
const questionListViews = new Map();
const knowledgeSearchHref = (category) => "#/search?" + new URLSearchParams({ type: "knowledge", q: category });
const archiveHref = (project) => "#/archive" + (project ? "/" + project : "");
const archiveArticles = groups(knowledgeCategories.get(archiveCategory) || [], "archiveProject");
const projectArticles = (id) => [...(archiveArticles.get(id) || [])].sort((a, b) =>
  Number(b.id === "archive-" + id) - Number(a.id === "archive-" + id));
function withFollowups(items) {
  const seen = new Set(items.map((item) => item.id));
  const ordered = [];
  function append(item) {
    ordered.push(item);
    for (const id of item.followups ?? []) {
      const followup = byId(id);
      if (!followup || seen.has(id)) continue;
      seen.add(id);
      append(followup);
    }
  }
  items.forEach(append);
  return ordered;
}
let tracks = bundledTracks, projects = bundledProjects;
let visibleTracks, defaultQuestionPath, groupRevision;
const allQuestionsPath = "question/all";
let rateableIds, mainQuestions, otherQuestions;
function indexQuestions() {
  visibleTracks = Object.fromEntries(Object.entries(tracks).filter(([id, track]) => id !== "other" && !track.mergedInto));
  defaultQuestionPath = "track/" + (Object.keys(visibleTracks)[0] || "other");
  const questions = docs.filter((d) => d.type === "question");
  rateableIds = new Set([...questions, ...articles].map((d) => d.id));
  mainQuestions = questions.filter((d) => !d.parent);
  const trackQuestionIds = new Set(Object.values(visibleTracks).flatMap((track) =>
    withFollowups(sequenceItems(track)).map((item) => item.id)));
  const explicitlyOther = tracks.other ? withFollowups(sequenceItems(tracks.other)) : [];
  const explicitlyOtherIds = new Set(explicitlyOther.map((item) => item.id));
  otherQuestions = withFollowups(mainQuestions).filter((item) =>
    explicitlyOtherIds.has(item.id) || !trackQuestionIds.has(item.id));
}
indexQuestions();

function restoreListScroll(view) {
  if (!view) return;
  requestAnimationFrame(() => {
    if (view.hash === location.hash) scrollTo(0, view.scrollY);
  });
}
function readerSidebar({ title, label }) {
  const expanded = matchMedia("(min-width: 661px)").matches;
  return `<aside class="bank-sidebar reader-sidebar">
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
  const resumeIcon = { knowledge: "book", question: "question", archive: "folder", record: "record", reference: "record" };
  const resumeMeta = last ? [last.source || (last.archiveProject ? "" : names[last.type]), last.category].filter(Boolean).join(" · ") : "";
  return `<div class="home">
    <h1 class="home-wordmark" lang="en"><img src="/home-wordmark.png" alt="You Know Nothing." width="2172" height="724"></h1>
    <form class="home-search" role="search" aria-label="全局搜索">
      <div class="search-field">
        ${icon("search", 22)}
        <input id="home-query" type="search" name="q" aria-label="搜索内容"
          placeholder="搜索全站内容" required>
      </div>
      <button class="button-primary" type="submit">搜索 ${icon("arrow", 19)}</button>
    </form>
    ${last ? `<section class="home-resume" aria-labelledby="recent-reading">
      <h2 id="recent-reading">继续阅读</h2>
      <a href="${href(last.id)}${last.type === "knowledge" ? "?resume" : ""}">
        ${icon(resumeIcon[contentSection(last)], 20)}
        <span class="home-resume-content">
          <span class="home-resume-title">${esc(last.title)}</span>
          <span class="home-resume-meta">${esc(resumeMeta)}</span>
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
const questionPageSize = 8;
function paginate(items, route, query, pageSize = listPageSize) {
  const params = new URLSearchParams(query);
  const last = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(last, Math.max(1, parseInt(params.get("page"), 10) || 1));
  const offset = (page - 1) * pageSize;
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
  return { entries: items.slice(offset, offset + pageSize), offset, nav, url: pageHref(page) };
}
function articleList(items, url, query, message) {
  const { entries, offset, nav } = paginate(items, url.slice(2), query);
  return entries.length ? `<ol class="knowledge-articles" role="list">${entries.map((d, index) => `
    <li class="article-line">
      <div class="bank-row"><h3>${numberedLink(href(d.id), d.title, offset + index)}</h3></div>
    </li>`).join("")}</ol>${nav}` : empty(message);
}
function archiveIndex(project, query) {
  if (project) return `<div class="catalog knowledge-catalog">
    <a class="reader-back archive-back" href="${archiveHref()}">${icon("back")}<span>返回项目档案</span></a>
    ${heading(archiveProjects[project])}
    ${articleList(projectArticles(project), archiveHref(project), query, "暂无项目文档")}
  </div>`;
  return `<div class="catalog archive-catalog">
    ${heading(archiveCategory)}
<nav class="archive-projects" aria-label="项目档案">
    ${Object.entries(archiveProjects).map(([id, name]) => {
      const article = projectArticles(id)[0];
      if (!article) return "";
      return `<a class="archive-cover" href="${href(article.id)}">
        <span class="archive-cover-heading">${icon("record", 21)}<strong>${esc(name)}</strong></span>
        <span class="archive-cover-summary">${esc(article.summary)}</span>
        <span class="archive-cover-action">阅读全文 ${icon("arrow", 15)}</span>
      </a>`;
    }).join("")}
  </nav>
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
function questionBankTable(doc) {
  const lines = (doc?.body || "").split("\n").map((line) => line.trim()).filter((line) => line.startsWith("|"));
  const cells = (line) => line.slice(1, -1).split("|").map((cell) => cell.trim());
  const [header, , ...rows] = lines;
  if (!header || !rows.length) return "";
  return `<div class="question-bank-table-wrap"><table class="question-bank-table">
    <thead><tr>${cells(header).map((cell) => `<th>${esc(cell)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${cells(row).map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}
function recordIndex() {
  const questionBankSection = questionBankTable(byId("ref-question-bank"));
  const records = docs.filter((d) => d.type === "record");
  return `<div class="catalog">${heading(names.record)}
    ${records.length ? `<section class="index-section sequence-support"><h2>我的面经</h2><div class="record-list">${records.map((d) =>
      contentRow(d, `<a class="record-entry" href="${href(d.id)}"><strong>${esc(d.title)}</strong>
        <time datetime="${esc(d.date)}">${esc(d.date)}</time></a>`)).join("")}</div></section>` : ""}
    ${questionBankSection ? `<section class="index-section sequence-support"><h2>面试问答</h2>${questionBankSection}</section>` : ""}
    <section class="index-section sequence-support"><h2>外部面经</h2>
      ${list(docs.filter((d) => d.type === "reference" && d.id !== "ref-question-bank"))}</section></div>`;
}

function select(id, label, options) {
  return `<select id="${id}" aria-label="${label}">${options.map(([value, title]) =>
    `<option value="${esc(value)}">${esc(title)}</option>`).join("")}</select>`;
}
function questionIndex(title, route, materials = []) {
  const mode = route.split("/")[0];
  const isTopic = mode === "track";
  const materialRows = materials.map((doc) => {
    const context = doc.type === "knowledge" ? "?" + route : "";
    return `<li><a class="topic-material-link" href="${href(doc.id) + context}">
      ${icon("record")}<span>${esc(doc.title)}</span>${icon("chev", 16)}
    </a></li>`;
  }).join("");
  const questionResults = '<div class="question-list" id="question-results"></div>';
  const navigation = (path, label, active) =>
    `<a href="#/${esc(path)}" data-question-route="${esc(path)}"${active ? ' aria-current="page"' : ""}>${esc(label)}</a>`;
  const scopeLink = (id, label) => navigation(mode + "/" + id, label, route === mode + "/" + id);
  const topicLinks = isTopic ? Object.entries(visibleTracks).map(([id, track], index) => ({
    section: track.section,
    markup: scopeLink(id, `${index + 1}. ${track.title}`),
  })) : [];
  let sidebar = "";
  if (isTopic) {
    topicLinks.push({ markup: scopeLink("other", "其他技术问题") });
    sidebar = `<nav class="bank-sidebar track-sidebar" aria-label="技术专题">
      ${Array.from(groups(topicLinks, "section"), ([section, links]) =>
        `<div class="track-section">
          ${section ? `<h2>${esc(section)}</h2>` : ""}
          <div class="track-section-links">${links.map(({ markup }) => markup).join("")}</div>
        </div>`).join("")}
    </nav>`;
  } else if (mode === "project") {
    sidebar = `<nav class="bank-sidebar" aria-label="简历项目">
      ${Object.entries(projects).map(([id, project]) => scopeLink(id, project.title)).join("")}
    </nav>`;
  }
  return `<div class="catalog question-bank">
    ${heading(names.question)}
    <div class="bank-toolbar">
      <nav class="bank-tabs" aria-label="${names.question}浏览方式">
        ${navigation(mode === "track" ? route : defaultQuestionPath, "按技术专题", mode === "track")}
        ${Object.keys(projects).length ? navigation(mode === "project" ? route : "project/" + Object.keys(projects)[0], "按简历", mode === "project") : ""}
        ${navigation(allQuestionsPath, "全部问答", mode === "question")}
      </nav>
      <div class="filters">
        ${select("quality-filter", "问答评分", [["", "问答评分"], ...ratingLabels.map((label, n) => [n, n ? n + " 星 · " + label : "未评分"])])}
        ${select("sort-filter", "排序方式", [["", "时间倒序"], ["time-asc", "时间正序"], ["rating-asc", "星级正序"], ["rating-desc", "星级倒序"]])}
      </div>
    </div>
    <div class="bank-content${sidebar ? " with-bank-sidebar" : ""}">
      ${sidebar}
      <div class="bank-list${isTopic ? " topic-bank-list" : ""}">
        <div class="bank-list-header">
          <h2>${esc(mode === "question" ? "全部问答" : title)}</h2>
          <div class="bank-actions">
            ${mode === "track" && groupRevision ? trackEditorControl : ""}
            ${window.questionEditing ? importQuestionsControl : ""}
            ${select("favorite-filter", "收藏状态", [["", "收藏状态"], ["saved", "已收藏"], ["unsaved", "未收藏"]])}
          </div>
        </div>
        ${isTopic ? `<section class="topic-bank-section" aria-labelledby="topic-materials-heading">
          <div class="topic-section-heading"><h3 id="topic-materials-heading">专题资料</h3><span>${materials.length} 篇</span></div>
          ${materialRows ? `<ul class="topic-materials">${materialRows}</ul>` : empty("暂无专题资料")}
        </section>
        <section class="topic-bank-section" aria-labelledby="topic-questions-heading">
          <div class="topic-section-heading"><h3 id="topic-questions-heading">面试问答</h3><span id="topic-question-count"></span></div>
          ${questionResults}
        </section>` : questionResults}
      </div>
    </div>
  </div>`;
}
const normalize = (s) => s.normalize("NFKC").toLowerCase().replace(/[\s_-]/g, "");
function searchResults(query, type) {
  const tokens = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (!tokens.length) return "";
  const items = docs.filter((d) => (!type || contentSection(d) === type) && tokens.every((token) =>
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
    ${select("kind", "内容类型", [["", "全部内容"], ...["knowledge", "question", "archive", "record", "reference"].map((key) => [key, names[key]])])}
    </div><div id="search-results" aria-live="polite"></div></div>`;
}
function matchesQuestionFilters(item, ratings, score, favorite) {
  return (!score || (ratings.get(item.id) || 0) === Number(score)) &&
    (!favorite || api.fav(item.id) === (favorite === "saved"));
}
let renderVersion = 0;
let liveQuestionsChecked = false;
let unmountHeader;
function render({ preserve = false, loadFailed = false } = {}) {
  const version = ++renderVersion;
  const hash = location.hash;
  refreshSearch = () => {};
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
    history.replaceState(null, "", "#/" + allQuestionsPath + filter);
    return render();
  }
  const categoryPath = location.hash.slice(2);
  const [path, query] = categoryPath.split("?");
  const legacyArchive = k.match(/^knowledge\/项目档案(?:\/([a-z-]+))?$/);
  if (legacyArchive) {
    history.replaceState(null, "", archiveHref(legacyArchive[1]) + (query ? "?" + query : ""));
    return render();
  }
  if (k === "knowledge" || k.startsWith("knowledge/")) {
    history.replaceState(null, "", knowledgeSearchHref(k.slice("knowledge/".length)));
    return render();
  }
  if (k === "question") {
    history.replaceState(null, "", "#/" + (query ? allQuestionsPath + "?" + query : defaultQuestionPath));
    return render();
  }
  const trackRoute = k.startsWith("doc/") ? action : k;
  const legacyTrackId = trackRoute?.match(/^track\/([a-z0-9-]+)$/)?.[1];
  const mergedTrackId = legacyTrackId && tracks[legacyTrackId]?.mergedInto;
  if (mergedTrackId) {
    const target = "track/" + mergedTrackId;
    const next = k.startsWith("doc/") ? path + "?" + target : target + (query ? "?" + query : "");
    history.replaceState(null, "", "#/" + next);
    return render();
  }
  if (liveQuestionsChecked && !k.startsWith("doc/") && legacyTrackId && legacyTrackId !== "other" && !Object.hasOwn(tracks, legacyTrackId)) {
    history.replaceState(null, "", "#/track/other" + (query ? "?" + query : ""));
    return render();
  }
  const isHome = k === "home";
  const [groupKind, groupId] = k.split("/");
  const track = groupKind === "track" && Object.hasOwn(visibleTracks, groupId) ? visibleTracks[groupId] : null;
  const project = groupKind === "project" && Object.hasOwn(projects, groupId) ? projects[groupId] : null;
  const other = k === "track/other";
  const inQuestionBank = k === allQuestionsPath || track || project || other;
  const d = current();
  const answerRefDocs = (d?.answerRefs || []).map((ref) => byId(ref.id)).filter(Boolean);
  const requiredBodies = d ? withFollowups([d, ...answerRefDocs]) : k === "record" ? [byId("ref-question-bank")].filter(Boolean) : [];
  const needsContent = (d && !reader) || requiredBodies.some((doc) => doc.body === undefined);
  if (needsContent && !loadFailed) {
    const loadReader = d && !reader ? import("./reader.js").then((module) => { reader = module; }) : null;
    const current = () => version === renderVersion && hash === location.hash;
    Promise.all([loadReader, loadBodies(requiredBodies)]).then(() => {
      if (current()) render({ preserve });
    }, () => {
      if (current()) render({ preserve, loadFailed: true });
    });
    if (preserve) return;
  }
  let content;
  let sidebarConfig;
  let active = k;
  let title = d?.title || names[k];
  if (needsContent) {
    content = `<div class="catalog">${heading(title)}${loadFailed
      ? '<p role="alert">内容加载失败。<button type="button" class="mode-button" data-retry-content>重试</button></p>'
      : '<p role="status">正在加载正文…</p>'}</div>`;
  } else if (d) {
    active = d.type === "reference" ? "record" : contentSection(d);
    const [kind, id] = (action || "").split("/");
    const requested = kind === "track" && id === "other"
      ? otherQuestions
      : kind === "track" && Object.hasOwn(tracks, id) ? withFollowups(sequenceItems(tracks[id]))
      : kind === "project" && Object.hasOwn(projects, id) ? withFollowups(sequenceItems(projects[id])) : [];
    const inSequence = action === kind + "/" + id && requested.includes(d);
    const context = inSequence ? kind + "/" + id : "";
    if (d.type === "knowledge") {
      const project = d.archiveProject;
      const topic = kind === "track" && Object.hasOwn(visibleTracks, id) ? visibleTracks[id] : null;
      const topicPath = topic?.related?.includes(d.id) ? "track/" + id : "";
      if (topicPath) active = "question";
      const items = topicPath ? topic.related.map(byId).filter((item) => item?.type === "knowledge")
        : project ? projectArticles(project) : knowledgeCategories.get(d.category);
      sidebarConfig = {
        item: d, items,
        title: topicPath ? topic.title : project ? archiveProjects[project] : d.category, label: "文章目录",
        backHref: topicPath ? questionListViews.get(topicPath)?.hash || "#/" + topicPath
          : project ? knowledgeListViews.get(project)?.hash || archiveHref() : knowledgeSearchHref(d.category),
        backLabel: topicPath ? "返回专题" : project ? "返回项目档案" : "搜索同类文章",
        context: topicPath,
      };
    } else if (d.type === "question") {
      const scope = context || allQuestionsPath;
      const group = kind === "project" ? projects[id] : tracks[id];
      const backHref = questionListViews.get(scope)?.hash || "#/" + scope;
      const items = inSequence ? requested : withFollowups(mainQuestions);
      const params = new URLSearchParams(backHref.split("?")[1]);
      const ratings = readRatings();
      const filtered = items.filter((entry) =>
        matchesQuestionFilters(entry, ratings, params.get("score"), params.get("favorite")));
      sidebarConfig = {
        item: d, items: filtered.includes(d) ? filtered : items,
        title: inSequence ? group?.title || "其他技术问题" : "全部问答", label: "题目目录",
        backHref, backLabel: "返回" + names.question, context,
      };
    }
    const reading = reader.renderReader(d, docs, api, sidebarConfig, d.type === "question" && Boolean(groupRevision));
    content = sidebarConfig
      ? `<div class="catalog bank-content with-bank-sidebar">${readerSidebar(sidebarConfig)}${reading}</div>`
      : `<div class="spread">${reading}</div>`;
    localStorage.setItem("ink-last-read", d.id);
  } else if (groupKind === "archive" && (k === "archive" || (k === "archive/" + groupId && Object.hasOwn(archiveProjects, groupId)))) {
    active = "archive";
    title = groupId ? archiveProjects[groupId] : archiveCategory;
    content = archiveIndex(groupId, query);
    if (!preserve) restoreListScroll(knowledgeListViews.get(groupId || archiveCategory));
  } else if (inQuestionBank) {
    active = "question";
    title = track?.title || project?.title || (other ? "其他技术问题" : names.question);
    content = questionIndex(title, k, track?.related?.map(byId).filter(Boolean));
  } else {
    const views = { home, record: recordIndex, search: searchView };
    if (Object.hasOwn(views, k)) content = views[k]();
    else if (["reference", "recent"].includes(k)) {
      const items = docs.filter((item) => k === "recent" || item.type === "reference");
      content = `<div class="catalog">${heading(title)}<div class="record-list">${list(items)}</div></div>`;
      if (k === "reference") active = "record";
    }
  }
  if (!content && !liveQuestionsChecked && (k.startsWith("doc/") || legacyTrackId || groupKind === "project"))
    content = '<div class="catalog"><p role="status">正在同步目录…</p></div>';
  const previousFocus = preserve ? document.activeElement : null;
  const previousScroll = scrollY;
  document.title = isHome ? "知序" : (title || "内容详情") + " · 知序";
  unmountHeader?.();
  document.querySelector("#app").innerHTML = `
    <div class="mast-slot"><div class="mast-edge" aria-hidden="true"></div>
    <header class="mast${isHome ? " home-mast" : ""}"><div class="mast-inner">
      <nav aria-label="全局导航">${navKeys.map((key) => link("#/" + (key === "question" ? defaultQuestionPath : key), names[key], "nav", active === key)).join("")}</nav>
      ${isHome ? "" : `<a class="search-link" href="#/search" aria-label="搜索"${k === "search" ? ' aria-current="page"' : ""}>${icon("search")}<span>搜索</span></a>`}
    </div></header></div>
    <main${isHome ? ' class="home-page"' : inQuestionBank ? ' class="bank-page"' : ""}>${content || `<div class="catalog">${heading("找不到该内容")}</div>`}
      <span id="copy-status" class="visually-hidden" role="status"></span>
    </main>`;
  unmountHeader = mountAutoHideHeader(document.querySelector(".mast-slot"));
  const main = document.querySelector("main");
  if (needsContent) {
    ratingsChanged = () => {};
    const retry = main.querySelector("[data-retry-content]");
    if (retry) retry.onclick = () => render({ preserve: true });
    return;
  }
  if (sidebarConfig) mountSidebar(main.querySelector(".reader-sidebar"), sidebarConfig);
  const knowledgeList = main.querySelector(".knowledge-articles, .archive-projects");
  if (knowledgeList) {
    knowledgeList.addEventListener("click", (event) => {
      const articleLink = event.target.closest("a");
      const article = articleLink && byId(articleLink.hash.slice("#/doc/".length));
      if (article) {
        const view = { hash: location.hash, scrollY };
        knowledgeListViews.set(article.archiveProject || article.category, view);
        if (knowledgeList.matches(".archive-projects")) knowledgeListViews.set(archiveCategory, view);
      }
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
  ratingsChanged = (ratings) => paintRatings(main, ratings);
  main.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-score]");
    if (!button) return;
    const control = button.closest("[data-rating]");
    const id = control.dataset.rating;
    if (!rateableIds.has(id)) return;
    const score = Number(button.dataset.score);
    try {
      const ratings = await syncRatings({ id, score });
      if (!score && document.activeElement === button) control.querySelector("button").focus({ preventScroll: true });
      ratingsChanged(ratings, id);
    } catch (error) {
      notice(error.cause === 401
        ? "评分未能保存。请登录服务器站点后重试。"
        : "评分未能保存。请确认评分服务正在运行后重试。", "error");
    }
  });
  if (d) {
    if (d.type === "question" && action) {
      const directoryLinks = new Map([...main.querySelectorAll(".reader-sidebar-items a")].map((link) =>
        [link.hash.split("?")[0], link.hash]));
      for (const link of main.querySelectorAll('.reader a[href^="#/doc/"]')) {
        const contextualHref = directoryLinks.get(link.hash);
        if (contextualHref) link.href = contextualHref;
      }
    }
    for (const link of main.querySelectorAll('.r-prose a[href^="#/doc/"]')) {
      if (!byId(link.hash.slice("#/doc/".length))) link.replaceWith(...link.childNodes);
    }
    const next = d.type === "question" ? sidebarConfig.items[sidebarConfig.items.indexOf(d) + 1] : null;
    const nextAfterDelete = next ? href(next.id) + (sidebarConfig.context ? "?" + sidebarConfig.context : "") : sidebarConfig?.backHref;
    reader.mountReader(d, api, action === "resume" && !preserve, nextAfterDelete);
    reader.mountProse(main);
    const assignableTracks = tracks.other ? { ...visibleTracks, other: tracks.other } : visibleTracks;
    mountQuestionGroups(main, d, assignableTracks, projects, groupRevision);
  } else if (inQuestionBank) {
    mountQuestionImport(main);
    mountTrackEditor(main, visibleTracks, groupRevision, groupId);
    const trackSidebar = main.querySelector(".track-sidebar");
    if (trackSidebar && trackSidebar.scrollWidth > trackSidebar.clientWidth) {
      const active = trackSidebar.querySelector("[aria-current]");
      if (active) trackSidebar.scrollLeft += Math.max(0, active.getBoundingClientRect().right - trackSidebar.getBoundingClientRect().right);
    }
    const filter = document.querySelector("#quality-filter");
    const favorite = document.querySelector("#favorite-filter");
    const results = document.querySelector("#question-results");
    const questionCount = main.querySelector("#topic-question-count");
    results.addEventListener("click", (event) => {
      if (event.target.closest(".question-line .numbered-link")) {
        questionListViews.set(k, { hash: location.hash, scrollY });
      }
    });
    if (!preserve) restoreListScroll(questionListViews.get(k));
    const params = new URLSearchParams(categoryPath.split("?")[1]);
    const filters = { score: filter, favorite, sort: document.querySelector("#sort-filter") };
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
    const refresh = (ratings = readRatings()) => {
      const found = sortQuestions(candidates.filter((item) =>
        matchesQuestionFilters(item, ratings, filter.value, favorite.value)), filters.sort.value, ratings);
      if (questionCount) questionCount.textContent = found.length + " 道";
      const saved = k === allQuestionsPath && favorite.value === "saved" && !filter.value
        ? docs.filter((item) => item.type !== "question" && api.fav(item.id)) : [];
      const pageParams = new URLSearchParams(filterQuery());
      const requestedPage = new URLSearchParams(location.hash.split("?")[1]).get("page");
      if (requestedPage) pageParams.set("page", requestedPage);
      const { entries, offset, nav, url } = paginate(found, k, pageParams, questionPageSize);
      if (liveQuestionsChecked && requestedPage && url !== location.hash) history.replaceState(null, "", url);
      results.innerHTML = (questionRun(entries, k !== allQuestionsPath ? k : "", offset) + nav +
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
      if (filters.sort.value.startsWith("rating")) return refresh(ratings);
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
    const results = main.querySelector("#search-results");
    let corpus;
    const refresh = async () => {
      if (!query.value.trim()) {
        results.replaceChildren();
        return;
      }
      if (!corpus) {
        if (!results.childElementCount) results.innerHTML = '<p role="status">正在加载全文搜索…</p>';
        corpus = loadBodies(docs);
      }
      const requested = corpus;
      try {
        await requested;
        if (main.isConnected && requested === corpus) results.innerHTML = searchResults(query.value, kind.value);
      } catch {
        if (!main.isConnected || requested !== corpus) return;
        corpus = undefined;
        if (!query.value.trim()) return;
        results.innerHTML = '<p role="alert">搜索内容加载失败。<button type="button" class="mode-button">重试</button></p>';
        results.querySelector("button").onclick = refresh;
      }
    };
    refreshSearch = () => {
      corpus = undefined;
      refresh();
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
  if (!inQuestionBank) paintRatings(main, readRatings());
  if (preserve) {
    const focus = previousFocus?.id && document.getElementById(previousFocus.id);
    if (focus) {
      if (focus.type === "search") {
        focus.value = previousFocus.value;
        focus.setSelectionRange(previousFocus.selectionStart, previousFocus.selectionEnd);
      }
      focus.focus({ preventScroll: true });
    }
    scrollTo(0, previousScroll);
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
function refreshRatings() {
  return syncRatings().then((ratings) => ratingsChanged(ratings)).catch(() => {});
}
async function loadLiveQuestions() {
  const library = await readQuestionLibrary("format=index&include=groups");
  if (!Array.isArray(library?.questions) || library.questions.some((item) =>
    item.type !== "question" || typeof item.bodyRevision !== "string")) return;
  const liveQuestions = library.questions.map((item) => {
    const bundled = bundledById.get(item.id);
    return bundled?.bodyRevision === item.bodyRevision
      ? { ...item, bundle: bundled.bundle, body: bundled.body }
      : item;
  });
  for (const doc of docs) if (doc.type === "question") documentsById.delete(doc.id);
  for (const doc of liveQuestions) documentsById.set(doc.id, doc);
  docs.splice(0, docs.length, ...docs.filter((doc) => doc.type !== "question"), ...liveQuestions);
  docs.sort(byDate);
  if (library.tracks && library.projects && typeof library.revision === "string") {
    tracks = library.tracks;
    projects = library.projects;
    groupRevision = library.revision;
  }
  indexQuestions();
  window.questionEditing = true;
}
window.addEventListener("focus", refreshRatings);
render();
refreshRatings();
loadLiveQuestions().catch(() => {}).finally(() => {
  liveQuestionsChecked = true;
  const [path] = route().split("?");
  const doc = current();
  if (window.questionEditing && path === "search") return refreshSearch();
  if (/^(?:track|project|question)\//.test(path) || (path.startsWith("doc/") && (!doc || doc.type === "question")) ||
    (window.questionEditing && ["home", "recent"].includes(path))) render({ preserve: true });
});
