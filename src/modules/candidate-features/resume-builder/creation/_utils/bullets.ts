/**
 * The bullet points of an entry's description, one by one, as the editor lists them. A description is either plain
 * text (one point per line) or the rich text of the form's editor (list items or blocks). The downloads split it the
 * same way on the server (bullet_visibility.py, which content_visibility.py calls for every key that names a bullet or
 * a point), so both sides name a bullet alike.
 */
import { toListItems } from "../_lib/appendSuggestionBullet";

export interface Bullet {
  /** Names the bullet inside its entry: from its text, so it stays the same when bullets are moved or added. */
  token: string;
  /** The point with its inline formatting. */
  html: string;
  /** The point as plain text. */
  text: string;
}

export type BulletFormat = "plain" | "ul" | "ol";
export type BulletDraft = Pick<Bullet, "html" | "text">;

// A dash or a star is a typed bullet marker only when a space follows it ("-30% cost" keeps its sign)
const MARKERS = /^(?:\s|[•●▪◦○▫·]|[*–—-](?=\s))+/;

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ /g, "&nbsp;");

/** A bullet's text as the list shows it: without a typed bullet marker and extra spaces. */
export const bulletLabel = (text: string) => text.replace(MARKERS, "").replace(/\s+/g, " ").trim();

/** FNV-1a (32 bit) over the UTF-8 bytes: short, and the same in the browser and on the server. */
function hash(text: string): string {
  let value = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    value ^= byte;
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, "0");
}

/** A bullet made of plain text (an AI suggestion). */
export const textBullet = (text: string): BulletDraft => ({ text, html: escapeHtml(text) });

/** Spaces and a typed bullet marker do not make a different bullet. Equal bullets of one entry are numbered. */
function withTokens(items: BulletDraft[]): Bullet[] {
  const seen = new Map<string, number>();
  return items.flatMap((item) => {
    const name = item.text.replace(MARKERS, "").replace(/\s+/g, "");
    if (!name) return [];
    const id = hash(name);
    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    return [{ ...item, token: count > 1 ? `${id}-${count}` : id }];
  });
}

/** The items of a list (a custom section's list field), each as a bullet of its own text. */
export const listBullets = (items: readonly unknown[]): Bullet[] => withTokens(items.map((item) => textBullet(String(item ?? ""))));

export function splitBullets(description: unknown): { items: Bullet[]; format: BulletFormat } {
  if (typeof description !== "string" || !description) return { items: [], format: "plain" };
  // The templates read a typed "\n" (two characters) as a line break, so it is one here too
  const source = description.replace(/\\n/g, "\n");
  if (!source.includes("<")) {
    const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return { items: withTokens(lines.map(textBullet)), format: "plain" };
  }
  // A parsed document runs nothing: no script, no image load
  const body = new DOMParser().parseFromString(source, "text/html").body;
  const { items, ordered } = toListItems(body);
  return {
    items: withTokens(items.map((item) => ({ html: item.innerHTML, text: item.textContent ?? "" }))),
    format: ordered ? "ol" : "ul",
  };
}

/** The description made of these bullets, in the form it had. */
export function joinBullets(items: readonly BulletDraft[], format: BulletFormat): string {
  if (!items.length) return "";
  // Plain text stays plain, unless a point could be read as markup
  if (format === "plain" && items.every((item) => !item.text.includes("<") && item.html === escapeHtml(item.text))) {
    return items.map((item) => item.text).join("\n");
  }
  const list = format === "ol" ? "ol" : "ul";
  return `<${list}>${items.map((item) => `<li>${item.html}</li>`).join("")}</${list}>`;
}

export const bulletKey = (list: string, entry: string, token: string) => `bullet:${list}:${entry}:${token}`;

/** `description` without the unchecked bullets of this entry; unchanged (the same string) when none is unchecked. */
export function withoutHiddenBullets<T>(description: T, list: string, entry: string, hidden: ReadonlySet<string>): T | string {
  const { items, format } = splitBullets(description);
  const shown = items.filter((item) => !hidden.has(bulletKey(list, entry, item.token)));
  return shown.length === items.length ? description : joinBullets(shown, format);
}
