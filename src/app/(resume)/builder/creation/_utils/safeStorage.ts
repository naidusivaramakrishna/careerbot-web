import logger from "@/lib/logger";
import { FIXED_SUGGESTIONS_STORAGE_PREFIX, FIXED_TEXT_STORAGE_PREFIX } from "./fixedSuggestionsStorage";

/**
 * Per-resume copies the browser keeps only as a head start. The saved record on the server is the source of truth and
 * is read again when a resume opens, so losing one of these costs nothing but that head start.
 */
// The changed-text baseline (CHANGED_TEXT_STORAGE_PREFIX) is deliberately NOT in this list: it is the resume as it was when it
// was first opened, which cannot be rebuilt later. A baseline taken again after an eviction would be the already edited text,
// and every earlier edit highlight would disappear.
//
// The two copies here are not equal. Another resume's fixed-suggestions copy is rebuilt from the server's applied-fix
// ledger when that resume opens. Its fixed-text copy (the green "this fix added" highlights, useFixedTextHighlights) is
// not: once dropped, that resume's highlights are gone. So fixed-text copies are dropped only as a last resort, after
// every other resume's fixed-suggestions copy is gone and the write still does not fit (a full storage must still not
// take the page down).
const REBUILDABLE_PREFIXES = [FIXED_SUGGESTIONS_STORAGE_PREFIX, FIXED_TEXT_STORAGE_PREFIX];
/** Lower is dropped first: the server-rebuilt copies, then the highlights that cannot be rebuilt. */
const EVICTION_TIER: Record<string, number> = { [FIXED_SUGGESTIONS_STORAGE_PREFIX]: 0, [FIXED_TEXT_STORAGE_PREFIX]: 1 };

/** Logging must never be the reason a save fails. */
function warn(message: string, ...details: unknown[]): void {
  try {
    logger.warn(message, ...details);
  } catch {
    // no logger available
  }
}

/** The browser refused a write because the site's storage is full (the name differs between browsers). */
export function isQuotaError(error: unknown): boolean {
  const e = error as { name?: string; code?: number } | null;
  return !!e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22 || e.code === 1014);
}

/**
 * Keys of the evictable copies, except the key being written and `keepFor`'s: the server-rebuilt copies first, then the
 * highlights (see EVICTION_TIER); within a tier biggest first (so the fewest are dropped).
 */
function evictionCandidates(storage: Storage, writing: string, keepFor?: string): string[] {
  const found: Array<{ key: string; size: number; tier: number }> = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    const prefix = key ? REBUILDABLE_PREFIXES.find((candidate) => key.startsWith(candidate)) : undefined;
    if (!key || key === writing || prefix === undefined) continue;
    // The copies of the resume in use, by exact key: a suffix match would also keep "...112" for resume "12".
    if (keepFor && REBUILDABLE_PREFIXES.some((candidate) => key === candidate + keepFor)) continue;
    found.push({ key, size: (storage.getItem(key) ?? "").length, tier: EVICTION_TIER[prefix] });
  }
  return found.sort((a, b) => a.tier - b.tier || b.size - a.size).map((entry) => entry.key);
}

/**
 * localStorage.setItem that never throws. A full storage must not take the page down: the write is a convenience.
 * When the storage is full, the rebuildable copies of OTHER resumes are dropped one at a time (biggest first), and the
 * write is tried again after each. `keepFor` is the id of the resume in use, whose copies are never dropped.
 * Returns whether the value was saved.
 */
export function safeSetItem(key: string, value: string, options: { keepFor?: string } = {}): boolean {
  if (typeof window === "undefined") return false;
  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch {
    return false;   // storage blocked (private mode, disabled site data)
  }
  try {
    storage.setItem(key, value);
    return true;
  } catch (error) {
    if (!isQuotaError(error)) {
      warn("[storage] could not save", key, error);
      return false;
    }
  }

  try {
    for (const candidate of evictionCandidates(storage, key, options.keepFor)) {
      storage.removeItem(candidate);
      try {
        storage.setItem(key, value);
        warn("[storage] was full: dropped other resumes' cached copies to save", key);
        return true;
      } catch (error) {
        if (!isQuotaError(error)) return false;
      }
    }
  } catch (error) {
    warn("[storage] could not free space for", key, error);
  }
  warn("[storage] is full: not saved", key);
  return false;
}
