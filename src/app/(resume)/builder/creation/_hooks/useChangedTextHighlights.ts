import { useMemo } from "react";
import { collectTextUnits, unitKey, type TextUnit } from "../_utils/fixedTextHighlight";
import { baselinesByResume, CHANGED_TEXT_STORAGE_PREFIX } from "../_utils/changedTextBaselines";
import { safeSetItem } from "../_utils/safeStorage";

export { forgetChangedTextFor, resetChangedTextBaselines } from "../_utils/changedTextBaselines";

const NONE: TextUnit[] = [];

// The baseline (how often each line of text was in the resume when it was first opened) is kept outside the
// component so it survives the preview unmounting (tab switch, mobile panel), and in the browser so it survives a
// reload: the text changed since then must stay green after a refresh, when the saved resume already contains it.
// Resumes opened without an id all share the key "current" and are different resumes: nothing is kept for them.
const isPersisted = (resumeKey: string): boolean => resumeKey !== "current";

const countUnits = (units: TextUnit[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const unit of units) counts.set(unitKey(unit), (counts.get(unitKey(unit)) ?? 0) + 1);
  return counts;
};

function readBaseline(resumeKey: string): Map<string, number> | undefined {
  if (!isPersisted(resumeKey) || typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return undefined;
    const counts = new Map<string, number>();
    for (const entry of parsed) {
      if (Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "number") counts.set(entry[0], entry[1]);
    }
    return counts;
  } catch {
    // Storage blocked or corrupt: behave as if nothing was kept.
    return undefined;
  }
}

function writeBaseline(resumeKey: string, counts: Map<string, number>): void {
  if (!isPersisted(resumeKey)) return;
  safeSetItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey, JSON.stringify(Array.from(counts)), { keepFor: resumeKey });
}

/**
 * The resume text to highlight green because the user changed it, whether or not a suggestion was involved.
 *
 * The baseline is the resume as it was when it was first opened in this browser. A line (a bullet, a skill, a date,
 * a field) that is not in the baseline is "changed": a word edited inside a bullet makes the whole bullet a new
 * line, so the whole bullet is painted. Lines are counted, not just looked up, so a date moved to a value another
 * entry already has still counts as a change. Putting a line back as it was removes its highlight. The baseline is
 * kept in the browser, so the highlights are still there after a reload. UI-only, like the fix highlights: the
 * resume data and the export are never touched.
 *
 * `ready` is false while the resume is still loading; the baseline waits for it, or the placeholder the page
 * starts with would make every line of the loaded resume count as changed.
 */
export function useChangedTextHighlights(resumeKey: string, resumeData: unknown, ready = true): TextUnit[] {
  return useMemo(() => {
    if (!ready) return NONE;
    const currentUnits = collectTextUnits(resumeData);
    // A load that failed (or answered with an empty resume) has no text. A baseline taken from it would be written to the
    // browser for good, and the real resume opened next would then be painted green line by line. Wait for real text.
    if (currentUnits.length === 0) return NONE;
    let baseline = baselinesByResume.get(resumeKey);
    if (!baseline) {
      baseline = readBaseline(resumeKey);
      if (baseline) {
        baselinesByResume.set(resumeKey, baseline);
      } else {
        const fresh = countUnits(currentUnits);
        baselinesByResume.set(resumeKey, fresh);
        writeBaseline(resumeKey, fresh);
        return NONE;
      }
    }
    const seen = new Map<string, number>();
    const changed = new Map<string, TextUnit>();
    for (const unit of currentUnits) {
      const id = unitKey(unit);
      const position = (seen.get(id) ?? 0) + 1;
      seen.set(id, position);
      if (position > (baseline.get(id) ?? 0)) changed.set(id, unit);
    }
    return changed.size > 0 ? Array.from(changed.values()) : NONE;
  }, [resumeKey, resumeData, ready]);
}
