/**
 * What each resume's text looked like when it was first opened in this browser (see useChangedTextHighlights).
 * Kept apart from the hook so the code that replaces a resume (a new upload or scan) can forget it without
 * importing the preview.
 */

import { CHANGED_TEXT_STORAGE_PREFIX } from "@/modules/foundation/session";

/**
 * Key under which the browser keeps a resume's baseline, so the changed text is still green after a reload. Defined in
 * foundation/session (resumeTextBaselines), whose clearStoredResumeTextBaselines removes them on every session teardown.
 */
export { CHANGED_TEXT_STORAGE_PREFIX };

/** How often each line of text was in the resume when it was first opened, per resume (kept in memory), by hashUnitKey. */
export const baselinesByResume = new Map<string, Map<string, number>>();

/**
 * Bounds on what the browser keeps: a stored baseline is dropped once its resume has not been opened here for
 * CHANGED_TEXT_BASELINE_TTL_MS, and at most MAX_STORED_CHANGED_TEXT_BASELINES resumes keep one (the least recently
 * opened other resumes go first). This is a fixed retention rule, not the quota-full eviction safeStorage refuses:
 * the resume in use is never dropped, and an expired one simply starts a new baseline when it is opened again.
 */
export const CHANGED_TEXT_BASELINE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_STORED_CHANGED_TEXT_BASELINES = 10;

/**
 * What is stored: when the resume was last opened here, and each line's hash (not its text) with its count.
 * The comparison only asks "was this exact line there, and how often", so a hash answers it without keeping the
 * resume text readable in the browser. The hash is not a secret: a short value (a date, a skill) can still be
 * confirmed by guessing it, which is why the session teardowns and the bounds above still apply.
 */
export type StoredChangedTextBaseline = { v: 2; at: number; units: Array<[string, number]> };

/** cyrb53, a fast 53-bit string hash (not cryptographic): the stored stand-in for a line of resume text. */
export function hashUnitKey(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const isEntry = (entry: unknown): entry is [string, number] =>
  Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "number";

/** True when `raw` is the first format: a plain list of [line text, count]. */
export const isPlainTextFormat = (raw: string | null): boolean => !!raw && raw.trimStart().startsWith("[");

/**
 * A stored baseline, else undefined (missing or corrupt). The first format (a plain list of [line text, count]) is
 * read as hashes, as last opened `now`, so its highlights survive; the caller writes it back hashed.
 */
export function parseStoredBaseline(raw: string | null, now = Date.now()): StoredChangedTextBaseline | undefined {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      return { v: 2, at: now, units: parsed.filter(isEntry).map(([text, count]): [string, number] => [hashUnitKey(text), count]) };
    }
    const stored = parsed as Partial<StoredChangedTextBaseline> | null;
    if (!stored || stored.v !== 2 || typeof stored.at !== "number" || !Array.isArray(stored.units)) return undefined;
    return { v: 2, at: stored.at, units: stored.units.filter(isEntry) };
  } catch {
    return undefined;
  }
}

/**
 * Applies the bounds above to every stored baseline except `keepKey`'s (the resume in use) and those this page still
 * holds in memory (opened in this page load), and rewrites first-format ones hashed.
 */
export function pruneStoredChangedTextBaselines(keepKey: string, now = Date.now()): void {
  try {
    if (typeof window === "undefined") return;
    const storage = window.localStorage;
    const drop: string[] = [];
    const kept: Array<{ key: string; at: number }> = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key?.startsWith(CHANGED_TEXT_STORAGE_PREFIX) || key === CHANGED_TEXT_STORAGE_PREFIX + keepKey) continue;
      if (baselinesByResume.has(key.slice(CHANGED_TEXT_STORAGE_PREFIX.length))) continue;
      const raw = storage.getItem(key);
      const stored = parseStoredBaseline(raw, now);
      if (!stored || now - stored.at > CHANGED_TEXT_BASELINE_TTL_MS) {
        drop.push(key);
        continue;
      }
      kept.push({ key, at: stored.at });
      if (isPlainTextFormat(raw)) {
        try {
          storage.setItem(key, JSON.stringify(stored));
        } catch {
          drop.push(key);   // cannot be rewritten hashed: do not leave the text behind
        }
      }
    }
    kept.sort((a, b) => b.at - a.at).slice(MAX_STORED_CHANGED_TEXT_BASELINES - 1).forEach(({ key }) => drop.push(key));
    drop.forEach((key) => storage.removeItem(key));
  } catch {
    // storage blocked: nothing to prune
  }
}

/** Forget what a resume looked like when it was opened (a new upload or scan replaces its data). */
export const forgetChangedTextFor = (resumeKey: string): void => {
  baselinesByResume.delete(resumeKey);
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey);
  } catch {
    // ignore
  }
};

/** Test hook: forget every recorded baseline (and, unless `keepStored`, what was kept in the browser). */
export const resetChangedTextBaselines = (options: { keepStored?: boolean } = {}): void => {
  baselinesByResume.clear();
  if (options.keepStored) return;
  try {
    if (typeof window === "undefined") return;
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(CHANGED_TEXT_STORAGE_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
};
