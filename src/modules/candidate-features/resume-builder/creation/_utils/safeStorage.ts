import { toast } from "sonner";
import logger from "@/modules/foundation/logger/doors/logger";
import { FIXED_SUGGESTIONS_STORAGE_PREFIX } from "./fixedSuggestionsStorage";

/**
 * Per-resume copies the browser keeps only as a head start. The saved record on the server is the source of truth and
 * is read again when a resume opens, so losing one of these costs nothing but that head start.
 */
// The changed-text baseline (CHANGED_TEXT_STORAGE_PREFIX) is deliberately NOT in this list: it is the resume as it was when it
// was first opened, which cannot be rebuilt later. A baseline taken again after an eviction would be the already edited text,
// and every earlier edit highlight would disappear.
//
// The fixed-text copies (FIXED_TEXT_STORAGE_PREFIX, the green "this fix added" highlights, useFixedTextHighlights) are
// NOT in this list either: nothing rebuilds them, so once dropped that resume's highlights are gone for good. Only another
// resume's fixed-suggestions copy is dropped (the server's applied-fix ledger rebuilds it when that resume opens). When
// the write still does not fit, it fails and the user is told (notifyStorageFull); nothing that cannot be rebuilt is
// deleted to make room.
const REBUILDABLE_PREFIXES = [FIXED_SUGGESTIONS_STORAGE_PREFIX];

/** Shown when a write fails because the storage is full: once per page load, however many writes fail. */
export const STORAGE_FULL_MESSAGE =
  "Your browser's storage for this site is full, so this page could not save a copy of your latest changes on this device. Your saved resume is not affected.";
let storageFullNotified = false;
/** Tests only: lets the next failed write show the notice again. */
export function resetStorageFullNotice(): void {
  storageFullNotified = false;
}
function notifyStorageFull(): void {
  if (storageFullNotified) return;
  storageFullNotified = true;
  try {
    toast.error(STORAGE_FULL_MESSAGE, { id: "careerbot-storage-full" });
  } catch {
    // no toaster mounted
  }
}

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
 * Keys of the evictable (server-rebuilt) copies, except the key being written and `keepFor`'s; biggest first (so the
 * fewest are dropped).
 */
function evictionCandidates(storage: Storage, writing: string, keepFor?: string): string[] {
  const found: Array<{ key: string; size: number }> = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    const prefix = key ? REBUILDABLE_PREFIXES.find((candidate) => key.startsWith(candidate)) : undefined;
    if (!key || key === writing || prefix === undefined) continue;
    // The copies of the resume in use, by exact key: a suffix match would also keep "...112" for resume "12".
    if (keepFor && REBUILDABLE_PREFIXES.some((candidate) => key === candidate + keepFor)) continue;
    found.push({ key, size: (storage.getItem(key) ?? "").length });
  }
  return found.sort((a, b) => b.size - a.size).map((entry) => entry.key);
}

/**
 * localStorage.setItem that never throws. A full storage must not take the page down: the write is a convenience.
 * When the storage is full, the rebuildable copies of OTHER resumes are dropped one at a time (biggest first), and the
 * write is tried again after each. `keepFor` is the id of the resume in use, whose copies are never dropped. A write
 * that still does not fit fails with a visible error (a toast). Returns whether the value was saved.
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
  notifyStorageFull();
  return false;
}
