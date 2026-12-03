export function headingMarkup(text, depth) {
  if (depth === 2) return text.replace(/^(\d{1,2})[.、](\s+)/, (_, n, space) =>
    `<span class="chapter-number">${n.padStart(2, "0")}</span>${space}`);
  if (depth !== 3) return text;
  return text.replace(/^(\d+(?:\.\d+)+)[.、]?(\s+)/, '<span class="heading-number">$1</span>$2');
}

export function answerHeading(body) {
  return /^##\s+2[.、]\s/m.test(body) ? "1. 面试回答" : "参考回答";
}
