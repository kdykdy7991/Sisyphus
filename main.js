import "./style.css";
import { icon } from "./icons.js";
import { renderReader, mountReader, mountProse, questionAnswer, levelControl } from "./reader.js";
import tracks from "./tracks.json";
import projects from "./projects.json";
import { paintRatings, parseRatings, contentHash, ratingControl, ratingFile, ratingKey, ratingLabels, readRatings, saveRatings } from "./ratings.js";
import { docHref as href } from "./content-links.js";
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
const byId = (id) => docs.find((d) => d.id === id);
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
const categoryHref = (category) => "#/knowledge/" + encodeURIComponent(category);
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
const trackQuestionIds = new Set(Object.values(tracks).flatMap((track) =>
  withFollowups(sequenceItems(track)).map((item) => item.id)));
const otherQuestions = withFollowups(mainQuestions).filter((item) => !trackQuestionIds.has(item.id));
const levels = ["未学习", "学习中", "已掌握"];

function shelf(title, content) {
  return `<nav class="shelf" aria-label="${title}"><p class="toc-title">${title}</p><div class="shelf-links">${content}</div></nav>`;
}
function knowledgeShelf(active, article) {
  return shelf("知识分类", `<ol class="knowledge-categories">${categoryNames.map((category) => {
    const selected = category === active;
    const articles = `<ol class="category-articles">
      ${knowledgeCategories.get(category).map((item) =>
        `<li>${link(href(item.id), item.title, "", item === article)}</li>`).join("")}</ol>`;
    return `<li${selected ? ' class="selected-category"' : ""}>
      <details${selected ? " open" : ""}>
        <summary class="category-link">${esc(category)}</summary>
        ${articles}
      </details></li>`;
  }).join("")}</ol>`);
}
function layout(content, side = "", reading = false) {
  return `<div class="spread${side ? " with-shelf" : ""}${reading ? " reading-spread" : ""}">${reading ? content + side : side + content}</div>`;
}
function home() {
  const last = byId(localStorage.getItem("ink-last-read"));
  const categories = [...new Set(["模型推理与部署", "Prompt 与上下文工程", "Agent 工程", "训练与微调", ...categoryNames])]
    .filter((category) => knowledgeCategories.has(category)).slice(0, 4);
  return `<div class="home">
    <h1>知序</h1>
    <form class="home-search" role="search" aria-label="全局搜索">
      ${icon("search", 22)}
      <input id="home-query" type="search" name="q" aria-label="搜索内容"
        placeholder="搜索知识、题目或面经" required>
      <button type="submit">搜索</button>
    </form>
    ${categories.length ? `<nav class="home-categories" aria-label="常用知识分类">
      ${categories.map((category) => link(categoryHref(category), category)).join("")}</nav>` : ""}
    ${last ? `<section class="home-resume" aria-labelledby="recent-reading">
      <h2 id="recent-reading">最近阅读</h2>
      <div><a href="${href(last.id)}${last.type === "knowledge" ? "?resume" : ""}">${esc(last.title)}${icon("arrow", 17)}</a></div>
    </section>` : ""}
  </div>`;
}
function knowledge(category) {
  const items = knowledgeCategories.get(category);
  const entries = items?.length ? `<ul class="knowledge-articles">${items.map((d) =>
    `<li>${contentRow(d)}</li>`).join("")}</ul>` : empty("暂无知识文章");
  return layout(`<section class="knowledge-catalog">
    ${heading(category || names.knowledge)}
    ${entries}
  </section>`, categoryNames.length ? knowledgeShelf(category) : "");
}
function questionRun(items, sequence, selfTest) {
  return items.map((d) => `<section class="question-line" id="item-${esc(d.id)}" aria-labelledby="title-${esc(d.id)}">
    <div class="question-row">
      <h3 id="title-${esc(d.id)}" tabindex="-1">
        <a href="${href(d.id)}${sequence ? "?" + sequence : ""}">${esc(d.title)}</a>
      </h3>
      ${selfTest ? "" : ratingControl(d.id)}
    </div>
    ${selfTest ? `${questionAnswer(d, docs, { selfTest: true, includeFollowups: false })}
      <div class="question-actions">
        ${levelControl(d, api)}
        <button type="button" class="icon-button" data-fav aria-label="收藏" title="收藏" aria-pressed="${api.fav(d.id)}">${icon("bookmark")}</button>
      </div>` : ""}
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
  const sections = mode === "project" ? projects : { ...tracks, other: { title: "其他技术问题" } };
  const sidebar = mode === "question" ? "" : `<nav class="bank-sidebar" aria-label="${mode === "project" ? "简历项目" : "技术专题"}">
    ${Object.entries(sections).map(([id, section]) =>
      navigation(mode + "/" + id, section.title, route === mode + "/" + id)).join("")}
  </nav>`;
  return `<div class="catalog question-bank">
    ${heading(names.question)}
    <div class="bank-toolbar">
      <nav class="bank-tabs" aria-label="题库浏览方式">
        ${Object.keys(projects).length ? navigation(mode === "project" ? route : "project/" + Object.keys(projects)[0], "按简历", mode === "project") : ""}
        ${navigation(mode === "track" ? route : "track/" + (Object.keys(tracks)[0] || "other"), "按技术专题", mode === "track")}
        ${navigation("question", "全部问答", mode === "question")}
      </nav>
      <div class="filters">
        ${select("status", "掌握程度", [["", "掌握程度"], ["pending", "待复习"], ...levels.map((level) => [level, level])])}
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
            <button class="mode-button" type="button" id="self-test" aria-pressed="false">自测模式</button>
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
    normalize([d.id, d.title, d.summary, d.category, ...d.tags, d.company, d.role, d.round,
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
function render() {
  const [k, action] = route().split("?");
  if (k === "review" || k === "favorites") {
    const filter = k === "favorites" ? "?favorite=saved" : action === "quality" ? "" : "?level=pending";
    history.replaceState(null, "", "#/question" + filter);
    return render();
  }
  const categoryPath = location.hash.slice(2);
  const isHome = k === "home";
  const [groupKind, groupId] = k.split("/");
  const track = groupKind === "track" && Object.hasOwn(tracks, groupId) ? tracks[groupId] : null;
  const project = groupKind === "project" && Object.hasOwn(projects, groupId) ? projects[groupId] : null;
  const other = k === "track/other";
  const inQuestionBank = k === "question" || track || project || other;
  const d = current();
  let content;
  let active = k;
  let title = d?.title || names[k];
  if (d) {
    active = d.type === "reference" ? "record" : d.type;
    const side = d.type === "knowledge" ? knowledgeShelf(d.category, d) : "";
    const [kind, id] = (action || "").split("/");
    const requested = kind === "track" && id === "other"
      ? otherQuestions
      : kind === "track" && Object.hasOwn(tracks, id) ? withFollowups(sequenceItems(tracks[id]))
      : kind === "project" && Object.hasOwn(projects, id) ? withFollowups(sequenceItems(projects[id])) : [];
    const defaultTrack = Object.values(tracks).find((track) => withFollowups(sequenceItems(track)).includes(d));
    const inSequence = action === kind + "/" + id && requested.includes(d);
    const sequence = inSequence ? requested : defaultTrack ? withFollowups(sequenceItems(defaultTrack)) : [];
    content = layout(renderReader(d, docs, api, sequence, inSequence ? kind + "/" + id : ""), side, !!side);
    localStorage.setItem("ink-last-read", d.id);
  } else if (k === "knowledge" || k.startsWith("knowledge/")) {
    active = "knowledge";
    const category = k === "knowledge" ? firstCategory : categoryNames.find((name) => categoryHref(name).slice(2) === categoryPath);
    if (k === "knowledge" || knowledgeCategories.has(category)) {
      title = category || names.knowledge;
      content = knowledge(category);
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
  if (d) mountReader(d, api, action === "resume");
  else if (inQuestionBank) {
    const status = document.querySelector("#status");
    const filter = document.querySelector("#quality-filter");
    const favorite = document.querySelector("#favorite-filter");
    const results = document.querySelector("#question-results");
    const selfTest = document.querySelector("#self-test");
    const params = new URLSearchParams(categoryPath.split("?")[1]);
    const filters = { level: status, score: filter, favorite };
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
      refresh();
    };
    results.onclick = (event) => {
      const button = event.target.closest("[data-reveal]");
      if (!button) {
        const bookmark = event.target.closest("[data-fav]");
        if (!bookmark) return;
        const row = bookmark.closest(".question-line");
        const id = row.id.slice(5);
        api.toggle(id);
        bookmark.setAttribute("aria-pressed", String(api.fav(id)));
        if (!matchFavorite(id)) removeRow(row, favorite);
        return;
      }
      const answer = button.nextElementSibling;
      answer.hidden = !answer.hidden;
      button.setAttribute("aria-expanded", String(!answer.hidden));
      button.textContent = answer.hidden ? "查看答案" : "隐藏答案";
    };
    const matchScore = (ratings, id) => !filter.value || (ratings.get(id) || 0) === Number(filter.value);
    const matchLevel = (id) => !status.value || (status.value === "pending"
      ? api.level(id) !== "已掌握" : api.level(id) === status.value);
    const matchFavorite = (id) => !favorite.value || api.fav(id) === (favorite.value === "saved");
    const emptyQuestions = empty("没有符合条件的问题");
    const removeRow = (row, control) => {
      const next = row.nextElementSibling || row.previousElementSibling;
      if (row.contains(document.activeElement)) (next?.querySelector("h3") || control).focus({ preventScroll: true });
      row.remove();
      if (!results.firstElementChild) results.innerHTML = emptyQuestions;
    };
    const refresh = (ratings = readRatings(contentHashes)) => {
      const found = candidates.filter((item) =>
        matchScore(ratings, item.id) && matchLevel(item.id) && matchFavorite(item.id));
      const saved = k === "question" && favorite.value === "saved" && !status.value && !filter.value
        ? docs.filter((item) => item.type !== "question" && api.fav(item.id)) : [];
      results.innerHTML = (questionRun(found, k !== "question" ? k : "", selfTest.getAttribute("aria-pressed") === "true") +
        (saved.length ? `<section class="index-section"><h2>其他收藏</h2>${list(saved)}</section>` : "")) || emptyQuestions;
      mountProse(results);
      paintRatings(results, ratings);
      syncAnswers();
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
      if (row && !matchScore(ratings, id)) removeRow(row, filter);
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
    results.onchange = (event) => {
      if (!event.target.matches("[data-level]")) return;
      const row = event.target.closest(".question-line");
      const id = row.id.slice(5);
      api.setLevel(id, event.target.value);
      if (!matchLevel(id)) removeRow(row, status);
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
render();
