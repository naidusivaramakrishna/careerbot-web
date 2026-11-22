import { useMemo } from "react";
import { collectTextUnits, unitKey, type TextUnit } from "../_utils/fixedTextHighlight";
import {
  baselinesByResume,
  CHANGED_TEXT_BASELINE_TTL_MS,
  CHANGED_TEXT_STORAGE_PREFIX,
  hashUnitKey,
  isPlainTextFormat,
  parseStoredBaseline,
  pruneStoredChangedTextBaselines,
} from "../_utils/changedTextBaselines";
import { safeSetItem } from "../_utils/safeStorage";

export { forgetChangedTextFor, resetChangedTextBaselines } from "../_utils/changedTextBaselines";

const NONE: TextUnit[] = [];

// The baseline (how often each line of text was in the resume when it was first opened) is kept outside the
// component so it survives the preview unmounting (tab switch, mobile panel), and in the browser so it survives a
// reload: the text changed since then must stay green after a refresh, when the saved resume already contains it.
// Resumes opened without an id all share the key "current" and are different resumes: nothing is kept for them.
// What is kept is each line's hash, not its readable text, and only within the bounds in changedTextBaselines (30 days since the
// resume was last opened here, 10 resumes); every session teardown removes it (foundation/session resumeTextBaselines).
const isPersisted = (resumeKey: string): boolean => resumeKey !== "current";

const lineId = (unit: TextUnit): string => hashUnitKey(unitKey(unit));

const countUnits = (units: TextUnit[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const unit of units) {
    const id = lineId(unit);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
};

function writeBaseline(resumeKey: string, counts: Map<string, number>): boolean {
  if (!isPersisted(resumeKey)) return false;
  pruneStoredChangedTextBaselines(resumeKey);
  const stored = { v: 2, at: Date.now(), units: Array.from(counts) };
  return safeSetItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey, JSON.stringify(stored), { keepFor: resumeKey });
}

function readBaseline(resumeKey: string): Map<string, number> | undefined {
  if (!isPersisted(resumeKey) || typeof window === "undefined") return undefined;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey);
  } catch {
    // Storage blocked: behave as if nothing was kept.
    return undefined;
  }
  const stored = parseStoredBaseline(raw);
  // Corrupt, or not opened here for longer than the TTL: start again from this text.
  if (!stored || Date.now() - stored.at > CHANGED_TEXT_BASELINE_TTL_MS) return undefined;
  const counts = new Map<string, number>(stored.units);
  // Opened again: its 30 days start over (and a first-format baseline is written back hashed). A first-format one
  // that cannot be rewritten is removed rather than left as text; this page keeps using it from memory.
  if (!writeBaseline(resumeKey, counts) && isPlainTextFormat(raw)) {
    try {
      window.localStorage.removeItem(CHANGED_TEXT_STORAGE_PREFIX + resumeKey);
    } catch {
      // storage blocked
    }
  }
  return counts;
}

/**
 * The resume text to highlight green because the user changed it, whether or not a suggestion was involved.
 *
 * The baseline is the resume as it was when it was first opened in this browser. A line (a bullet, a skill, a date,
 * a field) that is not in the baseline is "changed": a word edited inside a bullet makes the whole bullet a new
 * line, so the whole bullet is painted. Lines are counted, not just looked up, so a date moved to a value another
 * entry already has still counts as a change. Putting a line back as it was removes its highlight. The baseline is
 * kept in the browser (as line hashes, within the bounds above), so the highlights are still there after a reload. UI-only, like the fix highlights: the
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
      const id = lineId(unit);
      const position = (seen.get(id) ?? 0) + 1;
      seen.set(id, position);
      if (position > (baseline.get(id) ?? 0)) changed.set(id, unit);
    }
    return changed.size > 0 ? Array.from(changed.values()) : NONE;
  }, [resumeKey, resumeData, ready]);
}
