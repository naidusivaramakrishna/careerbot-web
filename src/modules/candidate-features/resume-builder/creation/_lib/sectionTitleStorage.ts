import { useMemo, useSyncExternalStore } from "react";

/**
 * The names a user gave to sections of a resume in the editor list ("Rename" in a section's menu), kept in this
 * browser, one record per resume (like sectionOrderStorage). Only the label changes: the section keeps its own name
 * everywhere else, so its data, its position and the score are not touched.
 *
 * Reading is pure: it never writes or removes anything.
 */

const ANONYMOUS = "anon";

export type SectionTitles = Record<string, string>;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function sectionTitlesKey(email: string | null | undefined, resumeId: string): string {
  return `sectionTitles_${email || ANONYMOUS}_${resumeId}`;
}

// No prototype: a section named "constructor" or "__proto__" is an entry like any other, and a reader of the map
// (titles[name]) never gets a member every object inherits.
const noTitles = (): SectionTitles => Object.create(null);

function parseTitles(raw: string | null): SectionTitles {
  try {
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return noTitles();
    const titles = noTitles();
    for (const [name, title] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof title === "string" && title.trim()) titles[name] = title;
    }
    return titles;
  } catch {
    return noTitles();
  }
}

// Records the browser refused to store (storage full or unavailable), kept for this page: the name lasts until the page
// is reloaded, as saveSectionTitles promises. A later save that is stored drops the entry.
const unsaved = new Map<string, string | null>();

function readRaw(key: string): string | null {
  if (unsaved.has(key)) return unsaved.get(key) ?? null;
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The names this resume's sections were given, by section name. Empty when none, or the record is unreadable. */
export function peekSectionTitles(email: string | null | undefined, resumeId: string | null | undefined): SectionTitles {
  if (!resumeId) return noTitles();
  return parseTitles(readRaw(sectionTitlesKey(email, resumeId)));
}

/** Fired (in this tab) when a resume's section names change, so the editor and the preview follow at once. */
export const SECTION_TITLES_EVENT = "section-titles-changed";

/** Saves the names of a resume's sections; an empty record removes the entry. */
export function saveSectionTitles(email: string | null | undefined, resumeId: string | null | undefined, titles: SectionTitles): void {
  // On the server there is nothing to keep (and a module-level record there would be shared between requests).
  if (typeof window === "undefined" || !resumeId) return;
  const key = sectionTitlesKey(email, resumeId);
  const raw = Object.keys(titles).length === 0 ? null : JSON.stringify(titles);
  try {
    const store = storage();
    if (!store) throw new Error("localStorage is unavailable");
    if (raw === null) store.removeItem(key);
    else store.setItem(key, raw);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, raw); // storage full or unavailable: the name lasts until the page is reloaded
  }
  try {
    window.dispatchEvent(new Event(SECTION_TITLES_EVENT));
  } catch { /* no window */ }
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  // Another tab renamed a section of the same resume: what it stored replaces a record this tab could not store.
  const onStorage = (event: StorageEvent) => {
    if (event.key === null) unsaved.clear();
    else unsaved.delete(event.key);
    onChange();
  };
  window.addEventListener(SECTION_TITLES_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(SECTION_TITLES_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The names this resume's sections were given, kept up to date: a rename in the editor shows in the preview and the
 * other way round. The same object comes back until the record changes.
 */
export function useSectionTitles(email: string | null | undefined, resumeId: string | null | undefined): SectionTitles {
  const key = resumeId ? sectionTitlesKey(email, resumeId) : "";
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? readRaw(key) : null),
    () => null,
  );
  return useMemo(() => parseTitles(raw), [raw]);
}
