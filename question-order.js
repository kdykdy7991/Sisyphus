export function newestQuestions(items) {
  return [...items].sort((a, b) => (b.updatedAt || b.date).localeCompare(a.updatedAt || a.date));
}
