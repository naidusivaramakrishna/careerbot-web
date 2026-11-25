import { useEffect, useMemo } from "react";
import type { EnhancedSuggestion } from "@/modules/candidate-features/resume-core/doors/apiTypes";
import { collectTextUnits, unitBelongsToSuggestionSection, unitIsInSuggestionSection, unitKey, type TextUnit } from "../_utils/fixedTextHighlight";
import { FIXED_TEXT_STORAGE_PREFIX } from "../_utils/fixedSuggestionsStorage";
import { forgetChangedTextFor, resetChangedTextBaselines } from "@/app/(resume)/builder/creation/_utils/changedTextBaselines";

const NONE: TextUnit[] = [];

const STORAGE_PREFIX = FIXED_TEXT_STORAGE_PREFIX;
// A bulk fix ("Add all at once", Auto Fix everything) can rewrite many bullets in one go, and every one of them
// must still be green after a reload, so the cap only guards against a runaway list, not a big fix.
const MAX_UNITS_PER_FIX = 500;
const MAX_UNIT_LENGTH = 2000;
// Shorter text ("AWS") would match everywhere in a resume; only a real sentence or phrase is painted
const MIN_WRITTEN_TEXT_LENGTH = 12;

interface ResumeBaselines {
  /** Unit keys present when each suggestion was last seen pending. */
  before: Map<string, Set<string>>;
  /** Unit keys each suggestion added, as of the last time it was seen fixed. */
  added: Map<string, Set<string>>;
  /** The text each fix added, kept in the browser so it survives a reload. */
  stored: Map<string, TextUnit[]>;
  fixed: Set<string>;
  /** Unit keys at the last render each suggestion read pending (`before` keeps the first). */
  lastPending: Map<string, Set<string>>;
  /** Keys a fix that only removed text took out; its `added` set is empty. */
  removed: Map<string, Set<string>>;
}

// Kept outside the component so the "before" survives the preview unmounting
// (tab switch, mobile panel) while the resume is still open. Keyed by resume
// because suggestion ids such as "contact_issue_0" repeat across resumes.
const baselinesByResume = new Map<string, ResumeBaselines>();

/** Keys in the suggestion's section that were there at `previous` and are gone now. */
const removedFromSection = (previous: Set<string>, currentKeys: Set<string>, section: string): Set<string> =>
  new Set([...previous].filter((key) => !currentKeys.has(key)
    && unitBelongsToSuggestionSection({ key: key.slice(0, key.indexOf("\u0000")), text: "" }, section)));

const keysOfSection = (keys: Set<string>, section: string): string[] =>
  [...keys].filter((key) => unitIsInSuggestionSection({ key: key.slice(0, key.indexOf("\u0000")), text: "" }, section));

/** True when the section had text at `previous` and has none now: a render that dropped it, not an edit. */
const sectionWasWiped = (previous: Set<string>, currentKeys: Set<string>, section: string): boolean =>
  keysOfSection(previous, section).length > 0 && keysOfSection(currentKeys, section).length === 0;

/**
 * The text a fix is measured against. An automatic fix lands in one response together with its status, so the
 * resume as it was at the last pending render is exact. The first-ever snapshot would also count text that other
 * cards changed since (an Undo of a different fix putting skills back) as written by this one. A manual fix keeps
 * the first snapshot: what the user typed before confirming the card belongs to it.
 */
const reference = (suggestion: EnhancedSuggestion, baseline: Set<string>, state: ResumeBaselines): Set<string> =>
  suggestion.fix_type === "auto" ? (state.lastPending.get(suggestion.id) ?? baseline) : baseline;

/**
 * The user kept editing the very text a fix wrote (a year typed as "202" when the card was confirmed, then finished as
 * "2024"): the frozen text is gone and what replaces it is the same fix's text. Only when ALL of the frozen text is
 * gone and what replaces it is no bigger, so an unrelated edit or a new entry is never claimed. Null when nothing applies.
 */
function followEditedText(
  frozen: Set<string>,
  currentUnits: TextUnit[],
  currentKeys: Set<string>,
  suggestion: EnhancedSuggestion,
  baseline: Set<string>,
  state: ResumeBaselines,
): TextUnit[] | null {
  if (frozen.size === 0 || [...frozen].some((key) => currentKeys.has(key))) return null;
  const known = reference(suggestion, baseline, state);
  const replacements = currentUnits.filter(
    (unit) => !known.has(unitKey(unit)) && unitBelongsToSuggestionSection(unit, suggestion.section),
  );
  return replacements.length > 0 && replacements.length <= frozen.size ? replacements : null;
}

const isTextUnit =(value: unknown): value is TextUnit =>
  !!value && typeof value === "object"
  && typeof (value as TextUnit).key === "string" && typeof (value as TextUnit).text === "string";

function readStored(resumeKey: string): Map<string, TextUnit[]> {
  const stored = new Map<string, TextUnit[]>();
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_PREFIX + resumeKey) : null;
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    if (parsed && typeof parsed === "object") {
      for (const [id, units] of Object.entries(parsed)) {
        if (Array.isArray(units)) stored.set(id, units.filter(isTextUnit));
      }
    }
  } catch {
    // Storage blocked or corrupt: behave as if nothing was stored.
  }
  return stored;
}

function writeStored(resumeKey: string, stored: Map<string, TextUnit[]>): void {
  try {
    if (typeof window === "undefined") return;
    if (stored.size === 0) window.localStorage.removeItem(STORAGE_PREFIX + resumeKey);
    else window.localStorage.setItem(STORAGE_PREFIX + resumeKey, JSON.stringify(Object.fromEntries(stored)));
  } catch {
    // Quota or blocked storage: highlights just won't survive a reload.
  }
}

const baselinesFor = (resumeKey: string): ResumeBaselines => {
  let entry = baselinesByResume.get(resumeKey);
  if (!entry) {
    entry = {
      before: new Map(), added: new Map(), stored: readStored(resumeKey), fixed: new Set(),
      lastPending: new Map(), removed: new Map(),
    };
    baselinesByResume.set(resumeKey, entry);
  }
  return entry;
};

/** Forget the green highlights recorded for one resume (memory and browser). */
export const forgetFixedTextFor = (resumeKey: string): void => {
  baselinesByResume.delete(resumeKey);
  forgetChangedTextFor(resumeKey);
  try {
    if (typeof window !== "undefined") window.localStorage.removeItem(STORAGE_PREFIX + resumeKey);
  } catch {
    // ignore
  }
};

/** Test hook: forget every recorded "before" (and what was kept in the browser). */
export const resetFixedTextBaselines = (options: { keepStored?: boolean } = {}): void => {
  baselinesByResume.clear();
  resetChangedTextBaselines(options);
  if (options.keepStored) return;
  try {
    if (typeof window === "undefined") return;
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
};

/**
 * The resume text to highlight green: only what applied fixes added.
 *
 * It is derived, not captured. For each fixed suggestion it is the resume text
 * that was not there when the suggestion was last seen pending, in whatever
 * section the fix wrote it (no per-section list to keep in step with the ATS
 * backend, so every current and future section is covered). Recomputing on
 * every render means it cannot miss a moment, so it holds for every way a fix
 * lands: an Auto Fix or "Add all at once" written by the server, and a Manual
 * Fix typed and autosaved before the card was confirmed.
 *
 * The text each fix added is also kept in the browser, per resume, because the
 * server never returns the pre-fix resume: without it, reloading the page (or
 * reopening the resume) would leave every earlier fix unhighlighted. A fix
 * applied before anything was kept highlights nothing rather than a whole
 * section. Undo removes the text (or the card), and the stored copy with it.
 */
/** The parts of the resume that hold `written` (a fix's own text), as highlight units. */
export function unitsWritingText(currentUnits: TextUnit[], written?: string | null): TextUnit[] {
  const target = (written ?? "").replace(/\s+/g, " ").trim();
  if (target.length < MIN_WRITTEN_TEXT_LENGTH) return NONE;
  const found: TextUnit[] = [];
  for (const unit of currentUnits) {
    if (unit.text.replace(/\s+/g, " ").includes(target)) found.push({ key: unit.key, text: target });
  }
  if (found.length > 0) return found;
  // The server may have merged the rewrite into the bullet that was there (skills worked in, closing full stop
  // dropped), so the whole text is not found: paint the sentences of it that are.
  for (const sentence of target.split(/(?<=[.!?])\s+/)) {
    const part = sentence.replace(/[\s.!?]+$/, "");
    if (part.length < MIN_WRITTEN_TEXT_LENGTH) continue;
    for (const unit of currentUnits) {
      if (unit.text.replace(/\s+/g, " ").includes(part)) found.push({ key: unit.key, text: part });
    }
  }
  return found.length > 0 ? found : NONE;
}

export function useFixedTextHighlights(
  resumeKey: string,
  resumeData: unknown,
  suggestions: EnhancedSuggestion[],
  isIgnored: (suggestion: EnhancedSuggestion) => boolean,
  // False while the resume is still loading. The ATS report mounts the preview before the
  // resume arrives: a "before" taken from the empty placeholder would make every line of
  // the resume count as added by the first fix.
  ready = true,
): TextUnit[] {
  const currentUnits = useMemo(() => collectTextUnits(resumeData), [resumeData]);

  // After render, so a suggestion that flips to fixed in a later render finds
  // the baseline recorded while it was still pending.
  useEffect(() => {
    if (!ready) return;
    const state = baselinesFor(resumeKey);
    const currentKeys = new Set(currentUnits.map(unitKey));
    const fixedNow = new Set<string>();
    let storedChanged = false;
    for (const suggestion of suggestions) {
      if (isIgnored(suggestion)) continue;
      const baseline = state.before.get(suggestion.id);
      if (suggestion.status === "fixed") {
        fixedNow.add(suggestion.id);
        // Freeze what this card added on its first pending -> fixed transition.
        // Recomputing against the old pending snapshot on every fixed render
        // would incorrectly attribute later user edits in the same section to
        // this fix (and persist them as its green highlight after reload).
        // Some API responses mark a card fixed one render before their resume
        // data arrives. Do not freeze an empty set in that transient render;
        // wait until the fix has actually produced text, then keep that set.
        if (!baseline) continue;
        const frozen = state.added.get(suggestion.id);
        if (frozen) {
          // The user kept editing the very field the fix filled (a year typed as "202", then finished as "2024"):
          // the frozen unit is gone and its replacement is the same fix's text. Follow it, but only when the
          // frozen text is entirely gone and what replaces it is no bigger, so unrelated edits never get claimed.
          const replacements = followEditedText(frozen, currentUnits, currentKeys, suggestion, baseline, state);
          if (replacements) {
            state.added.set(suggestion.id, new Set(replacements.map(unitKey)));
            state.stored.set(
              suggestion.id,
              replacements.filter((unit) => unit.text.length <= MAX_UNIT_LENGTH).map((unit) => ({ key: unit.key, text: unit.text })),
            );
            storedChanged = true;
          }
          continue;
        }
        const addedUnits = currentUnits.filter(
          (unit) => !reference(suggestion, baseline, state).has(unitKey(unit)) && unitBelongsToSuggestionSection(unit, suggestion.section),
        );
        // A fix that only removed text (deleting a flagged skill) has landed too:
        // freeze the empty set, or text typed there later would count as this fix.
        // Compare with the last pending render, not `before`: text the user deleted
        // while the card was pending is not this fix landing.
        const removed = addedUnits.length === 0
          ? removedFromSection(state.lastPending.get(suggestion.id) ?? baseline, currentKeys, suggestion.section)
          : new Set<string>();
        if (removed.size > 0) {
          state.added.set(suggestion.id, new Set());
          state.removed.set(suggestion.id, removed);
          continue;
        }
        // Keep what this fix added. An empty result is never stored: the card can
        // read fixed a render before the data lands.
        if (addedUnits.length > 0) {
          state.added.set(suggestion.id, new Set(addedUnits.map(unitKey)));
          // Stored whole (a truncated line would never match the resume again).
          const units = addedUnits
            .filter((unit) => unit.text.length <= MAX_UNIT_LENGTH)
            .slice(0, MAX_UNITS_PER_FIX)
            .map((unit) => ({ key: unit.key, text: unit.text }));
          if (JSON.stringify(state.stored.get(suggestion.id)) !== JSON.stringify(units)) {
            state.stored.set(suggestion.id, units);
            storedChanged = true;
          }
        }
        continue;
      }

      // The resume can reach the preview for a render with a whole section missing (a server re-sync rebuilds the
      // list). Nothing may be remembered from such a render: it would make every line of the section look new, and
      // the next fixed render would paint all of them green (every certificate, when a year was added to one).
      const previousPending = state.lastPending.get(suggestion.id);
      if (previousPending && sectionWasWiped(previousPending, currentKeys, suggestion.section)) continue;
      state.lastPending.set(suggestion.id, currentKeys);
      // A card reading as pending is only an Undo if the text it added is gone
      // from the resume. The list is rebuilt from server snapshots whenever
      // another fix lands, and a card can read as pending (or lose its status)
      // for a render while its text is still there; resetting anything then
      // would make its own text look old once it is fixed again.
      const stored = state.stored.get(suggestion.id);
      if (stored && stored.some((unit) => !currentKeys.has(unitKey(unit)))) {
        state.stored.delete(suggestion.id);
        // The fix was really undone. Its next application needs a new frozen
        // key set; keeping the old one makes the new text flash once and then
        // disappear on the following render.
        state.added.delete(suggestion.id);
        // Text that was in the resume before is still old text: never shrink the baseline to a thinner render.
        state.before.set(suggestion.id, new Set([...(baseline ?? []), ...currentKeys]));
        storedChanged = true;
      }
      if (!baseline) {
        state.before.set(suggestion.id, currentKeys);
        continue;
      }
      // Undo of a removal-only fix: the text it removed is back, so forget the empty set.
      // Start the next application from today's text too, as the other Undo paths do:
      // anything typed while the fix was applied is not that fix's text.
      const removed = state.removed.get(suggestion.id);
      if (removed && [...removed].every((key) => currentKeys.has(key))) {
        state.added.delete(suggestion.id);
        state.removed.delete(suggestion.id);
        state.before.set(suggestion.id, currentKeys);
      }
      if (state.fixed.has(suggestion.id)) {
        const added = state.added.get(suggestion.id);
        if (added && [...added].some((key) => !currentKeys.has(key))) {
          state.before.set(suggestion.id, currentKeys);
          state.added.delete(suggestion.id);
        }
      }
    }
    state.fixed = fixedNow;
    if (storedChanged) writeStored(resumeKey, state.stored);
  }, [resumeKey, suggestions, currentUnits, isIgnored, ready]);

  return useMemo(() => {
    const state = baselinesFor(resumeKey);
    const currentKeys = new Set(currentUnits.map(unitKey));
    const units = new Map<string, TextUnit>();
    for (const suggestion of suggestions) {
      if (suggestion.status !== "fixed" || isIgnored(suggestion)) continue;
      const baseline = state.before.get(suggestion.id);
      const added = state.added.get(suggestion.id);
      // Once frozen, `added` is the fix's text even after a one-render pending
      // read: the pre-fix baseline would also count text typed since then.
      if (added) {
        for (const unit of currentUnits) {
          if (added.has(unitKey(unit))) units.set(unitKey(unit), unit);
        }
        // The text the fix wrote was edited further (a year finished after the card was confirmed).
        if (baseline) {
          for (const unit of followEditedText(added, currentUnits, currentKeys, suggestion, baseline, state) ?? []) {
            units.set(unitKey(unit), unit);
          }
        }
      } else if (baseline) {
        // First fixed render: effects have not frozen `added` yet, so paint
        // the transition immediately. Later renders use the frozen key set.
        for (const unit of currentUnits) {
          if (!reference(suggestion, baseline, state).has(unitKey(unit)) && unitBelongsToSuggestionSection(unit, suggestion.section)) {
            units.set(unitKey(unit), unit);
          }
        }
      }
      // What the fix added, as kept from before a reload.
      for (const unit of state.stored.get(suggestion.id) ?? []) {
        if (currentKeys.has(unitKey(unit))) units.set(unitKey(unit), unit);
      }
      // A fix applied before this browser saw the resume (the automatic fixes made when it was uploaded) has
      // no "before" to compare with, but the server says what it wrote: paint that text where it is in the resume.
      if (!added && !baseline && !state.stored.has(suggestion.id)) {
        for (const unit of unitsWritingText(currentUnits, suggestion.after_example)) {
          units.set(unitKey(unit), unit);
        }
      }
    }
    return units.size > 0 ? Array.from(units.values()) : NONE;
  }, [resumeKey, suggestions, currentUnits, isIgnored]);
}
