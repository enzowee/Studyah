// Select short passages across the whole document within a single request.
export function selectExcerpts(pages) {
  const available = pages
    .map((text, i) => ({ page: i + 1, text: text.trim() }))
    .filter((p) => p.text);
  const n = Math.min(8, available.length);
  const width = Math.floor(4000 / n);
  return Array.from({ length: n }, (_, i) => {
    const { page, text } =
      available[
        n === 1 ? 0 : Math.round((i * (available.length - 1)) / (n - 1))
      ];
    return { page, text: text.slice(0, width) };
  });
}

export function combineCards(ai, local) {
  const seen = new Set();
  return [...ai, ...local]
    .filter((card) => {
      const question = card.question
        .trim()
        .toLowerCase()
        .replace(/[?!.,]+$/, "");
      if (seen.has(question)) return false;
      seen.add(question);
      return true;
    })
    .slice(0, 2000);
}
// Keep related PDF pages together, with a stable set order even after shuffling.
export function quizSets(cards) {
  const sets = [];
  const seen = new Set();
  let used = 0;
  const target = Math.ceil(cards.length / Math.ceil(cards.length / 16));
  for (const card of [...cards].sort((a, b) => (a.page || 0) - (b.page || 0))) {
    const key = card.question
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[?.!]+$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const text =
      card.question.slice(0, 2000) + "\n" + card.answer.slice(0, 1999);
    if (
      !sets.length ||
      sets.at(-1).length === target ||
      used + text.length > 4000
    ) {
      sets.push([]);
      used = 0;
    }
    const group = sets.at(-1);
    group.push({ page: card.page || group.length + 1, text });
    used += text.length;
  }
  return sets;
}
