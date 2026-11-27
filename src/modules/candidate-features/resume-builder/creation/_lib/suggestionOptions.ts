/**
 * How many AI Writer options a bullet section shows (AB#2990). Each section asks the AI for 5, but the AI layer returns
 * "as many points as the topic warrants", so a reply can come back with one. Fewer than MIN_OPTIONS is topped up with
 * one more request; the user then sees 4 or 5 to choose from.
 */
export const MIN_OPTIONS = 4;
export const MAX_OPTIONS = 5;

const key = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** `first` then whatever of `extra` is new (case and spacing ignored), at most MAX_OPTIONS. */
export function mergeOptions(first: string[], extra: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const text of [...first, ...extra]) {
    const cleaned = text.trim();
    if (!cleaned || seen.has(key(cleaned))) continue;
    seen.add(key(cleaned));
    merged.push(cleaned);
    if (merged.length === MAX_OPTIONS) break;
  }
  return merged;
}
