// Match document labels, not subject terms such as "unit of force".
const label = String.raw`(?:lesson|module|chapter|lecture|section|unit|topic|part|slide|week|activity|exercise|quiz|session|page|figure|table|appendix|aralin|modyul)\s*(?:no\.?\s*|#\s*)?(?:\d+(?:\.\d+)*[a-z]?|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b`;
const startsLabel = new RegExp("^" + label, "i");
const mentionsLabel = new RegExp("\\b" + label, "i");
const metadata =
  /^(?:learning (?:objectives|outcomes|targets)|table of contents|course outline|prepared by|presented by|submitted (?:by|to)|instructor|school year|answer key|references|bibliography|at the end of (?:this|the) (?:lesson|module|chapter)|(?:students|learners) (?:will|should) be able to)\b/i;
const generic =
  /^(?:lesson|module|chapter|lecture|section|topic|slide|activity|learning objectives|objectives|instructions|directions|overview|summary|introduction|conclusion|key terms|references|review questions)\s*[:–—-]/i;

export function heading(text) {
  const line = text.trim();
  return startsLabel.test(line) || metadata.test(line) || generic.test(line);
}

export function relevantCard({ question, answer }) {
  const q = question.replace(/[“”"‘’*]/g, "").trim();
  const subject = q
    .replace(/^(?:what (?:does|is|are)|define|explain)\s+(?:the\s+)?/i, "")
    .replace(/\s+mean\??$/i, "")
    .replace(/[?.!]$/, "");
  if (
    heading(q) ||
    heading(subject) ||
    generic.test(subject + ":") ||
    heading(answer)
  )
    return false;
  if (
    mentionsLabel.test(q) &&
    /\b(?:cover(?:s|ed)?|title|discuss(?:es|ed)?|focus|about|objective|topic|teach(?:es)?|introduce[sd]?|main idea)\b/i.test(
      q,
    )
  )
    return false;
  return !/^(?:what|which)\s+(?:is the\s+)?(?:lesson|module|chapter|slide|page|section)\s+(?:number|title|covers?|discusses|introduces|contains)\b/i.test(
    q,
  );
}
