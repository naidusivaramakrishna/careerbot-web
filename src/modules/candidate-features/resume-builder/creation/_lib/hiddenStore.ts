import { useMemo, useSyncExternalStore } from "react";

/**
 * What a user unchecked in a resume, kept in this browser: one list of keys per account and resume (like
 * sectionTitleStorage). An unchecked item is not printed in the preview or in a download; its value is not touched.
 *
 * Reading is pure: it never writes or removes anything.
 */

const ANONYMOUS = "anon";
const NONE = "[]";

function parse(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === "string" && name !== "") : [];
  } catch {
    return [];
  }
}

export function createHiddenStore(prefix: string, eventName: string) {
  const keyFor = (email: string | null | undefined, resumeId: string) => `${prefix}_${email || ANONYMOUS}_${resumeId}`;
  // A record the browser refused to store (storage full or unavailable), kept until the page is reloaded.
  const unsaved = new Map<string, string>();
  const readRaw = (key: string): string => {
    const kept = unsaved.get(key);
    if (kept !== undefined) return kept;
    try {
      return (typeof window === "undefined" ? null : window.localStorage.getItem(key)) ?? NONE;
    } catch {
      return NONE;
    }
  };
  const subscribe = (onChange: () => void) => {
    window.addEventListener(eventName, onChange);
    window.addEventListener("storage", onChange); // another tab
    return () => {
      window.removeEventListener(eventName, onChange);
      window.removeEventListener("storage", onChange);
    };
  };

  return {
    keyFor,
    /** The unchecked keys of this resume. Empty when none, or the record is unreadable. */
    peek(email: string | null | undefined, resumeId: string | null | undefined): string[] {
      return resumeId ? parse(readRaw(keyFor(email, resumeId))) : [];
    },
    /** Checks (`hidden` false) or unchecks (`hidden` true) one key of a resume. */
    set(email: string | null | undefined, resumeId: string | null | undefined, name: string, hidden: boolean): void {
      if (typeof window === "undefined" || !resumeId) return;
      const key = keyFor(email, resumeId);
      const others = parse(readRaw(key)).filter((existing) => existing !== name);
      const next = hidden ? [...others, name] : others;
      const raw = JSON.stringify(next);
      try {
        if (next.length) window.localStorage.setItem(key, raw);
        else window.localStorage.removeItem(key);
        unsaved.delete(key);
      } catch {
        unsaved.set(key, raw);
      }
      window.dispatchEvent(new Event(eventName));
    },
    /** The unchecked keys of this resume, kept up to date. */
    useHidden(email: string | null | undefined, resumeId: string | null | undefined): string[] {
      const raw = useSyncExternalStore(subscribe, () => (resumeId ? readRaw(keyFor(email, resumeId)) : NONE), () => NONE);
      return useMemo(() => parse(raw), [raw]);
    },
  };
}
