import { heading, relevantCard } from "../../shared/relevance.mjs";
// Build questions only from the wording in the PDF. Never infer an unstated cause.
const stop = new Set(
  "that this these those their about there where when what which through during between before after because while would should could also have were from with into some other more they been such than under over most each many only same using used example including following often important called known refers means very found occurs every different usually specific chapter figure table page".split(
    " ",
  ),
);
const noise =
  /^(?:page\s+\d+|chapter\s+\d+\b|figure\s+\d+|table\s+\d+|references\b|bibliography\b|learning objectives\b|copyright\b|all rights reserved|https?:|www\.|doi:)|©|\.{4,}|@\w+\./i;
const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const tokens = (s) =>
  (s.match(/\p{L}[\p{L}\p{N}-]*/gu) || []).filter(
    (w) =>
      (w.length >= 4 || /^[A-Z]{2,}$/.test(w)) && !stop.has(w.toLowerCase()),
  );
const lower = (s) => s.replace(/^[A-Z](?=[a-z])/, (m) => m.toLowerCase());

function sentences(page) {
  const lines = page.replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1").split("\n");
  const blocks = [];
  for (let line of lines) {
    line = line.trim().replace(/\s+/g, " ");
    if (!line || /^[\d\s/.-]+$/.test(line)) continue;
    const bullet = /^(?:[•▪◦*-]|\d+[.)])\s+/.test(line);
    line = line.replace(/^(?:[•▪◦*-]|\d+[.)])\s+/, "");
    if (heading(line)) {
      // PDF extraction can join a heading and the next fact on one line.
      const boundary = line.search(/[.!?]\s+(?=\p{Lu})/u);
      if (boundary < 0) continue;
      line = line.slice(boundary + 1).trim();
    }
    if (noise.test(line) || heading(line)) continue;
    const last = blocks.at(-1);
    if (
      last &&
      !bullet &&
      !/[.!?;]$/.test(last) &&
      (/^\p{Ll}/u.test(line) || /[:,]$/.test(last)) &&
      !/^[^:]{1,60}:\s/.test(line)
    ) {
      blocks[blocks.length - 1] += " " + line;
    } else blocks.push(line);
  }
  return blocks
    .flatMap((s) => s.split(/(?<=[.!?])\s+/))
    .filter(
      (s) =>
        s.length >= 10 &&
        s.length <= 420 &&
        !noise.test(s) &&
        !heading(s) &&
        !/[?]$/.test(s) &&
        !/^(it|they|this|these|those|he|she|we|you|as shown|see also)\b/i.test(
          s,
        ),
    );
}

function makeCard(sentence, frequency) {
  const text = sentence.replace(/[.;!]$/, "").trim();
  const relation = text.match(/^(.{4,145}?)\s+(because|by)\s+(.{5,})$/i);
  if (relation) {
    const [, clause, link, detail] = relation;
    const why = link.toLowerCase() === "because";
    if (why || /^\w+ing\b/i.test(detail)) {
      const auxiliary = clause.match(
        /^(.{1,65}?) (is|are|can|will|was|were|has been|have been) (.+)$/i,
      );
      let question;
      if (auxiliary) {
        const [, subject, verb, predicate] = auxiliary;
        const [first, ...rest] = verb.split(" ");
        question =
          [why ? "Why" : "How", first, lower(subject), ...rest, predicate].join(
            " ",
          ) + "?";
      } else {
        const verb = clause.match(
          /^(.{1,60}?) (occur|happen|rise|fall|expand|contract|increase|decrease|produce|absorb|release|transport|generate|reduce|prevent|help|work|move|form|grow|survive|function|change|melt|float|lose|gain|regulate|control|maintain|protect|convert|make|obtain|cool|heat|need|use|store)(s?)( .+)?$/i,
        );
        if (verb)
          question =
            (why ? "Why " : "How ") +
            (verb[3] ? "does " : "do ") +
            lower(verb[1]) +
            " " +
            verb[2] +
            (verb[4] || "") +
            "?";
      }
      if (question)
        return {
          question,
          answer: (why ? "Because " : "By ") + detail,
          score: 10,
        };
    }
  }
  const definition = text.match(
    /^(.{1,70}?)(?:\s*[:–—]\s*|\s+-\s+|\s+(is defined as|are defined as|means|refers to|is|are)\s+)(.{3,})$/i,
  );
  if (definition) {
    const [, subject, verb, answer] = definition;
    if (
      subject.split(" ").length <= 8 &&
      /\p{L}/u.test(subject) &&
      !/^(?:note|example|answer|summary|source|contents|exercise|question|chapter|section|lecture)s?\b/i.test(
        subject,
      )
    ) {
      if (!verb || !/^(is|are)$/i.test(verb))
        return {
          question: "What does “" + subject + "” mean?",
          answer,
          score: 9,
        };
      if (/^(?:caused|driven|triggered) by /i.test(answer))
        return {
          question: "What causes " + lower(subject) + "?",
          answer: answer.replace(/^\w+ by /i, ""),
          score: 9,
        };
      if (/^(?:a |an |the |[a-z-]+s\b)/i.test(answer))
        return {
          question: "What " + verb.toLowerCase() + " " + lower(subject) + "?",
          answer,
          score: 8,
        };
    }
  }
  const action = text.match(
    /^(.{1,65}?) (produce|absorb|release|transport|generate|control|store|contain|include|require|prevent|provide|measure|regulate|protect|use|need|cause|convert)(s?) (.{2,})$/i,
  );
  if (action && !/^(?:to|by|and|or)\b/i.test(action[4])) {
    return {
      question:
        "What " +
        (action[3] ? "does " : "do ") +
        lower(action[1]) +
        " " +
        action[2] +
        "?",
      answer: action[4],
      score: 7,
    };
  }
  if (text.split(/\s+/).length < 4) return;
  const rank = (w) =>
    Math.min(6, frequency.get(w.toLowerCase()) || 0) +
    Math.min(w.length, 12) / 4 +
    (/^[A-Z]{2,}$/.test(w) ? 3 : 0);
  const word = tokens(text).sort((a, b) => rank(b) - rank(a))[0];
  if (!word) return;
  const question = sentence.replace(/\p{L}[\p{L}\p{N}-]*/gu, (w) =>
    w.toLowerCase() === word.toLowerCase() ? "_____" : w,
  );
  return { question, answer: word, score: 2 + Math.min(3, rank(word) / 3) };
}

export function generateCards(pages) {
  const seen = new Set(),
    questions = new Set(),
    cards = [];
  let group = [],
    words = 0;
  function flush() {
    const frequency = new Map();
    for (const { sentence } of group) {
      for (const token of tokens(sentence)) {
        const term = token.toLowerCase();
        frequency.set(term, (frequency.get(term) || 0) + 1);
      }
    }
    const candidates = [];
    for (const { sentence, page } of group) {
      const card = makeCard(sentence, frequency);
      if (card && relevantCard(card)) candidates.push({ ...card, page });
    }
    // Keep distinct definitions, causes and processes. Sample only fill-in-the-blank cards.
    const selected = new Set(candidates.filter((c) => c.score >= 7));
    const blanks = candidates.filter((c) => c.score < 7);
    const buckets = Math.min(10, blanks.length);
    for (let i = 0; i < buckets; i++) {
      const from = Math.floor((i * blanks.length) / buckets);
      const to = Math.floor(((i + 1) * blanks.length) / buckets);
      const options = blanks.slice(from, to).sort((a, b) => b.score - a.score);
      if (i === buckets - 1 && options.at(-1).score === options[0].score)
        options.reverse();
      selected.add(options[0]);
    }
    for (const candidate of candidates) {
      if (!selected.has(candidate)) continue;
      const { question, answer, page } = candidate;
      const key = normalize(question);
      if (!key || !answer.trim() || questions.has(key)) continue;
      questions.add(key);
      cards.push({ question, answer, page });
    }
    group = [];
    words = 0;
  }
  for (const [i, page] of pages.entries()) {
    for (const sentence of sentences(page)) {
      const key = normalize(sentence);
      if (seen.has(key)) continue;
      seen.add(key);
      group.push({ sentence, page: i + 1 });
      words += sentence.split(/\s+/).length;
      if (words >= 1200) flush();
    }
  }
  if (group.length) flush();
  if (cards.length > 2000)
    return Array.from(
      { length: 2000 },
      (_, i) => cards[Math.round((i * (cards.length - 1)) / 1999)],
    );
  return cards;
}
