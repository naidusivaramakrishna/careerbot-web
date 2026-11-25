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

function parseTitles(raw: string | null): SectionTitles {
  try {
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const titles: SectionTitles = {};
    for (const [name, title] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof title === "string" && title.trim()) titles[name] = title;
    }
    return titles;
  } catch {
    return {};
  }
}

function readRaw(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The names this resume's sections were given, by section name. Empty when none, or the record is unreadable. */
export function peekSectionTitles(email: string | null | undefined, resumeId: string | null | undefined): SectionTitles {
  if (!resumeId) return {};
  return parseTitles(readRaw(sectionTitlesKey(email, resumeId)));
}

/** Fired (in this tab) when a resume's section names change, so the editor and the preview follow at once. */
export const SECTION_TITLES_EVENT = "section-titles-changed";

/** Saves the names of a resume's sections; an empty record removes the entry. */
export function saveSectionTitles(email: string | null | undefined, resumeId: string | null | undefined, titles: SectionTitles): void {
  const store = storage();
  if (!store || !resumeId) return;
  try {
    const key = sectionTitlesKey(email, resumeId);
    if (Object.keys(titles).length === 0) store.removeItem(key);
    else store.setItem(key, JSON.stringify(titles));
  } catch { /* storage full or unavailable: the name lasts until the page is reloaded */ }
  try {
    window.dispatchEvent(new Event(SECTION_TITLES_EVENT));
  } catch { /* no window */ }
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(SECTION_TITLES_EVENT, onChange);
  window.addEventListener("storage", onChange); // another tab renamed a section of the same resume
  return () => {
    window.removeEventListener(SECTION_TITLES_EVENT, onChange);
    window.removeEventListener("storage", onChange);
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
