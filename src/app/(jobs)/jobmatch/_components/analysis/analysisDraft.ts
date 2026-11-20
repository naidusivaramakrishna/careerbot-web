// The detailed analysis keeps the student's in-progress work on one match
// (applied fixes, added skills, the live score) in sessionStorage under this
// key — see AnalysisContent. The results overview reads it back so both
// screens show the same score for the same match (ADO 3021).
export const ANALYSIS_DRAFT_KEY = "jm_analysisDraft";
/** Fired on window when a late fix response patches the draft, so a results overview already on screen re-reads it. */
export const ANALYSIS_DRAFT_EVENT = "jm-analysis-draft-updated";

/**
 * Tells listeners the draft was patched outside React state. `source` is the
 * id of the detailed-analysis instance that made the request, so a reopened
 * instance can tell a late patch from an earlier, unmounted one (which it must
 * take in) from its own (which its state already has).
 */
export function notifyAnalysisDraftPatched(source?: string): void {
  // sessionStorage writes raise no "storage" event in the same document.
  window.dispatchEvent(new CustomEvent(ANALYSIS_DRAFT_EVENT, { detail: { source } }));
}

/** The `source` a draft patch event carries, if any. */
export function analysisDraftPatchSource(event: Event): string | undefined {
  const detail = (event as CustomEvent<{ source?: unknown } | null>).detail;
  return typeof detail?.source === "string" ? detail.source : undefined;
}

/** The id a draft is stored under. Newer results keep it on the wrapper, older ones inside `data`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const analysisMatchId = (results: any): string | undefined =>
  results?.data?.id ?? results?.data?._id ?? results?.data?.match_id ?? results?.match_id;

export interface AnalysisProgress {
  /** The Current Match Score the detailed analysis last showed. */
  score: number;
  /** Skills the student added from the detailed analysis. */
  addedSkills: string[];
  /** Suggestions (fixes) the student applied; a fixed area stops counting as "to improve". */
  appliedSuggestionIds?: string[];
  /** Section checks of the match as re-scored after the last fix; they replace the analyzed ones. */
  sectionChecks?: Record<string, unknown> | null;
}

/** What the detailed analysis has changed for this match, or null when it has nothing stored for it. */
export function readAnalysisProgress(matchResults: unknown): AnalysisProgress | null {
  try {
    const matchId = analysisMatchId(matchResults);
    if (!matchId) return null;
    const raw = sessionStorage.getItem(ANALYSIS_DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as { matchId?: unknown; liveScore?: unknown; addedSkillFields?: unknown; appliedSuggestionIds?: unknown; sectionChecks?: unknown };
    if (!draft || draft.matchId !== matchId) return null;
    if (typeof draft.liveScore !== "number" || !Number.isFinite(draft.liveScore)) return null;
    const addedSkills = Array.isArray(draft.addedSkillFields)
      ? draft.addedSkillFields.filter((skill): skill is string => typeof skill === "string")
      : [];
    const appliedSuggestionIds = Array.isArray(draft.appliedSuggestionIds)
      ? draft.appliedSuggestionIds.filter((id): id is string => typeof id === "string")
      : [];
    const sectionChecks = draft.sectionChecks && typeof draft.sectionChecks === "object" && !Array.isArray(draft.sectionChecks)
      ? draft.sectionChecks as Record<string, unknown>
      : null;
    // Only present when the draft has them, so a draft without applied fixes reads back as before.
    return {
      score: draft.liveScore,
      addedSkills,
      ...(appliedSuggestionIds.length > 0 ? { appliedSuggestionIds } : {}),
      ...(sectionChecks ? { sectionChecks } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Writes a fix response's score straight to the stored draft. The draft is
 * normally saved by AnalysisContent's effect, but a request still in flight
 * when the student goes back to the results resolves after unmount, where its
 * setState is discarded -- the overview would then show the old score.
 */
export function patchAnalysisDraftScore(matchId: string | undefined, score: number, source?: string): void {
  try {
    if (!matchId || !Number.isFinite(score)) return;
    const raw = sessionStorage.getItem(ANALYSIS_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw) as { matchId?: unknown; liveScore?: unknown };
    if (!draft || draft.matchId !== matchId) return;
    draft.liveScore = score;
    sessionStorage.setItem(ANALYSIS_DRAFT_KEY, JSON.stringify(draft));
    notifyAnalysisDraftPatched(source);
  } catch {}
}

/**
 * Writes a skill add/remove outcome straight to the stored draft, for the same
 * reason as patchAnalysisDraftScore: a request that settles after the student
 * left the detailed analysis can no longer roll its optimistic state back, and
 * the overview counts `addedSkillFields` as matched skills.
 * `present` puts the skill in (or takes it out of) the resume's skills; the
 * added list follows it unless `markAdded` is false (a removal being undone
 * for a skill the student never added from here).
 */
export function patchAnalysisDraftAddedSkill(
  matchId: string | undefined,
  skill: string,
  present: boolean,
  markAdded = true,
  source?: string,
): void {
  try {
    if (!matchId || !skill) return;
    const raw = sessionStorage.getItem(ANALYSIS_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw) as {
      matchId?: unknown;
      addedSkillFields?: unknown;
      resumeSections?: { skills?: unknown } & Record<string, unknown>;
    };
    if (!draft || draft.matchId !== matchId) return;
    const toggle = (list: unknown): string[] => {
      const items = Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
      if (!present) return items.filter((item) => item !== skill);
      return items.includes(skill) ? items : [...items, skill];
    };
    if (!present || markAdded) draft.addedSkillFields = toggle(draft.addedSkillFields);
    if (draft.resumeSections && typeof draft.resumeSections === "object") {
      draft.resumeSections = { ...draft.resumeSections, skills: toggle(draft.resumeSections.skills) };
    }
    sessionStorage.setItem(ANALYSIS_DRAFT_KEY, JSON.stringify(draft));
    notifyAnalysisDraftPatched(source);
  } catch {}
}
