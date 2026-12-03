export function sortQuestions(items, order, ratings) {
  return [...items].sort((a, b) => {
    if (order.startsWith("rating")) {
      const left = ratings.get(a.id) || 0, right = ratings.get(b.id) || 0;
      if (!left || !right) return Number(!left) - Number(!right);
      return order === "rating-asc" ? left - right : right - left;
    }
    const compare = (a.updatedAt || a.date).localeCompare(b.updatedAt || b.date);
    return order === "time-asc" ? compare : -compare;
  });
}
