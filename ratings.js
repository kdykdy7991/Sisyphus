import { idPattern } from "./content-links.js";
import { icon } from "./icons.js";

export const ratingKey = "ink-question-quality-v1";
export const ratingLabels = [
  "尚未审查", "删除或合并候选", "重点研究与重写", "进一步补充与优化", "质量较好，可保留", "已满意，整理时保护",
];
const scores = [1, 2, 3, 4, 5];
const validScore = (score) => scores.includes(score);

export function readRatings() {
  try {
    const data = JSON.parse(localStorage.getItem(ratingKey));
    if (![1, 2, 3].includes(data?.version)) return new Map();
    const ratings = new Map();
    for (const [id, value] of Object.entries(data.ratings || {})) {
      const score = data.version === 2 ? value?.score : value;
      if (idPattern.test(id) && validScore(score)) ratings.set(id, score);
    }
    return ratings;
  } catch {
    return new Map();
  }
}

export function saveRatings(ratings) {
  localStorage.setItem(ratingKey, JSON.stringify({ version: 3, ratings: Object.fromEntries(ratings) }));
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
