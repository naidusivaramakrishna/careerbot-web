/**
 * Resumes the user has parsed through Job Match on this browser.
 *
 * The parser returns a resume id and keeps the parsed resume cached, so a
 * resume uploaded once can be matched again by id without uploading it again.
 * The list is kept in localStorage (it has to outlive the tab) and is removed
 * on every session teardown (sign-out, and a session the server or the token
 * refresh ended; see foundation/session jobMatchSavedResumes.ts) so it never
 * reaches the next account.
 *
 * It is stored as { generation, items }. The generation is the clear mark's shared part at the time of the write, and
 * a list whose generation is not the current one is treated as empty. So a write that lands after a clear in another
 * tab (a parse that was still running for the account that left) is never shown, whatever the order of the two.
 */
import { JOB_MATCH_SAVED_RESUMES_KEY, jobMatchSavedResumesClearMark, jobMatchSavedResumesGenerationOf } from "@/modules/foundation/session";

/** Changes whenever the list is cleared (sign-in or session end, in any tab). */
export const savedResumesClearMark = jobMatchSavedResumesClearMark;

export const SAVED_RESUMES_KEY = JOB_MATCH_SAVED_RESUMES_KEY;
const MAX_SAVED = 10;

export interface SavedResumeOption {
  /** Parser resume id — the id the matcher takes as `resume_id`. */
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string | null;
  readonly sizeBytes: number | null;
}

const currentGeneration = () => jobMatchSavedResumesGenerationOf(jobMatchSavedResumesClearMark());

/** The list written for this generation. One written for another generation is from before a clear: ignored. */
function read(generation: string): SavedResumeOption[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(SAVED_RESUMES_KEY) || "null");
    const items = stored && typeof stored === "object" && !Array.isArray(stored) && (stored as { generation?: unknown }).generation === generation
      ? (stored as { items?: unknown }).items
      : null;
    if (!Array.isArray(items)) return [];
    return items.filter((item): item is SavedResumeOption =>
      Boolean(item) && typeof item.id === "string" && item.id !== "" && typeof item.name === "string");
  } catch {
    return [];
  }
}

function write(generation: string, items: SavedResumeOption[]) {
  try { window.localStorage.setItem(SAVED_RESUMES_KEY, JSON.stringify({ generation, items })); } catch { /* storage full or blocked: the list is a convenience */ }
}

/** Newest first. Async so the list can move to an API later without changing callers. */
export async function loadSavedResumes(): Promise<SavedResumeOption[]> {
  const list = read(currentGeneration());
  // Whatever is stored but not listed is unreadable or from before a clear: it is not kept on the device.
  if (list.length === 0 && typeof window !== "undefined") {
    try { window.localStorage.removeItem(SAVED_RESUMES_KEY); } catch { /* storage blocked */ }
  }
  return list;
}

/**
 * Records a resume Job Match has just parsed, moving it to the top if it is already listed.
 *
 * `since` is the clear mark taken before the parse began. The row is written for that mark's generation, not for the
 * one current now: if a sign-in or session end cleared the list meanwhile (in this tab or another, before or after
 * this write), the row belongs to the account that left and is not written, or is written where no reader accepts it.
 */
export function rememberParsedResume(resume: { id: string; name: string; sizeBytes?: number | null }, since?: string) {
  if (typeof window === "undefined" || !resume.id || !resume.name) return;
  const now = savedResumesClearMark();
  if (since !== undefined && since !== now) return;
  const generation = jobMatchSavedResumesGenerationOf(since ?? now);
  const entry: SavedResumeOption = { id: resume.id, name: resume.name, updatedAt: new Date().toISOString(), sizeBytes: resume.sizeBytes ?? null };
  // The same file uploaded again gets the same name; keep one row for it.
  write(generation, [entry, ...read(generation).filter(item => item.id !== entry.id && item.name !== entry.name)].slice(0, MAX_SAVED));
}

/** Drops a resume the server no longer has. */
export function forgetSavedResume(id: string) {
  if (typeof window === "undefined") return;
  const generation = currentGeneration();
  write(generation, read(generation).filter(item => item.id !== id));
}
