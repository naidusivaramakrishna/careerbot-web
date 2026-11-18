/**
 * Splits AI-generated text into one entry per bullet point.
 *
 * The model can return several bullets in one suggestion, separated by "•" on
 * a single line, or with leading "-", "*", or "1." markers. Each point must
 * become its own list item, or the editor shows them run together.
 */
const BULLET_SEPARATOR = /\r?\n|•/;
const LEADING_MARKER = /^\s*(?:[-*•]|\d+[.)])\s+/;

export const splitBulletPoints = (text: string): string[] =>
  text
    .split(BULLET_SEPARATOR)
    .map((point) => point.replace(LEADING_MARKER, "").trim())
    .filter(Boolean);

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** Builds a `<ul>` with one `<li>` per bullet point. */
export const bulletPointsToHtmlList = (texts: string[]): string => {
  const items = texts.flatMap(splitBulletPoints);
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
};

/**
 * Adds the bullet points in `text` to the end of an existing description, starting a list if
 * there is none. A suggestion joined by "•" on one line becomes one list item per point.
 */
export const appendBulletToHtmlList = (html: string, text: string): string => {
  const items = splitBulletPoints(text)
    .map((point) => `<li>${escapeHtml(point)}</li>`)
    .join("");
  if (!items) return html;
  if (!html.trim()) return `<ul>${items}</ul>`;
  // A function replacer keeps "$" in the AI text literal; a string replacement would expand "$&", "$$" and similar.
  if (html.includes("</ul>")) return html.replace(/<\/ul>(?![\s\S]*<\/ul>)/, () => `${items}</ul>`);
  return `${html}<ul>${items}</ul>`;
};
