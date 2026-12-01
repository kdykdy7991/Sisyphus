import { idPattern } from "./content-links.js";
import { icon } from "./icons.js";

export const ratingKey = "ink-question-quality-v1";
export const ratingLabels = [
  "尚未审查", "删除或合并候选", "重点研究与重写", "进一步补充与优化", "质量较好，可保留", "已满意，整理时保护",
];
const scores = [1, 2, 3, 4, 5];
const validScore = (score) => scores.includes(score);

export function contentHash({ title, body }) {
  const content = JSON.stringify([title, body.replace(/\r\n/g, "\n")]);
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(content))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash.toString(16).padStart(16, "0");
}

export function readRatings(hashes, prune = false) {
  let stored;
  try {
    stored = parseRatings(JSON.parse(localStorage.getItem(ratingKey) || '{"version":2,"ratings":{}}'));
  } catch {
    return new Map();
  }
  const current = new Map([...stored].filter(([id, rating]) => hashes.get(id) === rating.hash && hashes.has(id)));
  const scores = new Map([...current].map(([id, rating]) => [id, rating.score]));
  if (prune && current.size !== stored.size) {
    try { saveRatings(scores, hashes); }
    catch { /* Stale ratings are still excluded when storage is unavailable. */ }
  }
  return scores;
}

export function parseRatings(data) {
  if (![1, 2].includes(data?.version) || !data.ratings || typeof data.ratings !== "object" || Array.isArray(data.ratings))
    throw new Error("评分文件格式或版本无效");
  const entries = Object.entries(data.ratings).map(([id, value]) =>
    [id, data.version === 1 ? { score: value } : value]);
  if (entries.some(([id, rating]) => !idPattern.test(id) || !validScore(rating?.score) ||
    (data.version === 2 && (typeof rating.hash !== "string" || !/^[0-9a-f]{16}$/.test(rating.hash)))))
    throw new Error("评分文件包含无效的内容 ID、星级或内容哈希");
  return new Map(entries);
}

export function ratingFile(ratings, hashes) {
  return {
    version: 2,
    ratings: Object.fromEntries([...ratings.entries()].filter(([id]) => hashes.has(id))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, score]) => [id, { score, hash: hashes.get(id) }])),
  };
}

export function saveRatings(ratings, hashes) {
  localStorage.setItem(ratingKey, JSON.stringify(ratingFile(ratings, hashes)));
}

export function ratingControl(id) {
  return `<div class="quality-rating" data-rating="${id}" role="group" aria-label="内容质量评分">
    ${scores.map((score) => `<button type="button" data-score="${score}" aria-label="${score} 星" aria-pressed="false" title="${score} 星">${icon("star", 18)}</button>`).join("")}
    <button type="button" data-score="0" aria-label="取消评分" title="取消评分" hidden>×</button>
  </div>`;
}

export function paintRatings(root, ratings) {
  for (const control of root.querySelectorAll("[data-rating]")) {
    const score = ratings.get(control.dataset.rating) || 0;
    for (const button of control.querySelectorAll("button")) {
      const value = Number(button.dataset.score);
      if (value === 0) {
        button.hidden = !score;
      } else {
        button.setAttribute("aria-pressed", String(value === score));
        button.toggleAttribute("data-filled", value <= score);
      }
    }
  }
}
