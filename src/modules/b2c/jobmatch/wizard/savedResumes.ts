/**
 * Resumes the user has parsed through Job Match on this browser.
 *
 * The parser returns a resume id and keeps the parsed resume cached, so a
 * resume uploaded once can be matched again by id without uploading it again.
 * The list is kept in localStorage (it has to outlive the tab) and is removed
 * on every session teardown (sign-out, and a session the server or the token
 * refresh ended; see foundation/session jobMatchSavedResumes.ts) so it never
 * reaches the next account.
 */
import { JOB_MATCH_SAVED_RESUMES_KEY, jobMatchSavedResumesClearCount } from "@/modules/foundation/session";

/** Changes whenever the list is cleared (sign-in or session end, in any tab). */
export const savedResumesClearCount = jobMatchSavedResumesClearCount;

export const SAVED_RESUMES_KEY = JOB_MATCH_SAVED_RESUMES_KEY;
const MAX_SAVED = 10;

export interface SavedResumeOption {
  /** Parser resume id — the id the matcher takes as `resume_id`. */
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string | null;
  readonly sizeBytes: number | null;
}

function read(): SavedResumeOption[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SAVED_RESUMES_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedResumeOption =>
      Boolean(item) && typeof item.id === "string" && item.id !== "" && typeof item.name === "string");
  } catch {
    return [];
  }
}

function write(list: SavedResumeOption[]) {
  try { window.localStorage.setItem(SAVED_RESUMES_KEY, JSON.stringify(list)); } catch { /* storage full or blocked: the list is a convenience */ }
}

/** Newest first. Async so the list can move to an API later without changing callers. */
export async function loadSavedResumes(): Promise<SavedResumeOption[]> {
  return read();
}

/** Records a resume Job Match has just parsed, moving it to the top if it is already listed. */
export function rememberParsedResume(resume: { id: string; name: string; sizeBytes?: number | null }) {
  if (typeof window === "undefined" || !resume.id || !resume.name) return;
  const entry: SavedResumeOption = { id: resume.id, name: resume.name, updatedAt: new Date().toISOString(), sizeBytes: resume.sizeBytes ?? null };
  // The same file uploaded again gets the same name; keep one row for it.
  write([entry, ...read().filter(item => item.id !== entry.id && item.name !== entry.name)].slice(0, MAX_SAVED));
}

/** Drops a resume the server no longer has. */
export function forgetSavedResume(id: string) {
  if (typeof window === "undefined") return;
  write(read().filter(item => item.id !== id));
}
