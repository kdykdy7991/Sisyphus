import { idPattern } from "./content-links.js";
import { icon } from "./icons.js";

export const ratingLabels = [
  "尚未审查", "删除或合并候选", "重点研究与重写", "进一步补充与优化", "质量较好，可保留", "已满意，整理时保护",
];
const scores = [1, 2, 3, 4, 5];
let ratings = new Map();
let pending = Promise.resolve();

export const readRatings = () => ratings;

export function syncRatings(change) {
  const request = pending.then(async () => {
    const response = await fetch("/__ratings", change ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change),
    } : { cache: "no-store" });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
      throw new Error("评分服务不可用。", { cause: response.status });
    ratings = new Map(Object.entries(await response.json())
      .filter(([id, score]) => idPattern.test(id) && scores.includes(score)));
    return ratings;
  });
  pending = request.catch(() => {});
  return request;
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
