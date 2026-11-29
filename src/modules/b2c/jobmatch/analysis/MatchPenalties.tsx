"use client";

import React, { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ChevronDown, ChevronUp, ChevronRight, Check, Plus, CheckCircle2, Loader2, RotateCcw, Pencil,
  Briefcase, Code2, FileText, GraduationCap, Award, UsersRound, Target, ListChecks, Tag, Zap, FileCheck2,
  CircleAlert, Sparkles, Settings,
} from "lucide-react";
import { toast } from "sonner";
import { resultScore, resultColor } from "./resultsSummary";
import recommendationStyles from "./Recommendations.module.css";
import fixStyles from "./ActionableFixes.module.css";
import { hasMetricBlank } from "../metricBlank";

interface Penalty {
  suggestion_id: string;
  category: string;
  severity: string;
  fix_type: string;
  penalty: number;
  message: string;
  target?: string;
  before_example?: string;
  after_example?: string;
  is_bulk_parent?: boolean;
}

// The backend also emits pure informational notes into this same
// Match_Penalties.penalties array (e.g. "why your skills score may stay
// below 100%") that carry only category/message/label — no suggestion_id,
// severity, fix_type or penalty, despite the Penalty type above claiming
// those are always present (the array is cast from `any`, so TS can't catch
// this at compile time). True for a real, actionable/countable suggestion —
// false for one of those notes. Use this (not just !is_bulk_parent) anywhere
// we count "N suggestions" or sum recoverable points, so a note doesn't
// inflate a pending count or (via Math.abs(undefined) === NaN) silently
// corrupt a points total.
function isRealSuggestion(p: Penalty): boolean {
  return !!p.suggestion_id;
}

// What onApplyFix reports. "applied_not_in_preview": the backend applied the
// fix (the score moved) but wrote nothing the preview can show
// (`resume_updated: false`). The API keeps no undo bookkeeping for such a fix,
// so the row shows "Applied" without Undo, like a bulk-applied child.
export type ApplyFixResult = boolean | "applied_not_in_preview" | "needs_number";

interface MatchPenaltiesProps {
  readonly recommendations?: boolean;
  /** Recommendations view: the current score and the estimate if every fix were applied. */
  readonly estimate?: { from: number; to: number };
  /** Recommendations view: when given, the list is an overview. Its rows and the banner button open the fixes screen instead of applying anything. */
  readonly onOpenFixes?: (suggestionId?: string) => void;
  /** "review": the Actionable Fixes screen. Fixes are grouped by category and each is reviewed as a draft before it is applied. */
  readonly layout?: "review";
  /** Review layout: the fix a recommendation row opened. Its category starts expanded and its draft open. */
  readonly focusSuggestionId?: string;
  /** Review layout: called once the focused fix has been opened, so a later remount does not reopen it. */
  readonly onFocusHandled?: () => void;
  readonly compact?: boolean;
  readonly expandAll?: boolean;
  readonly applyAllRef?: React.Ref<ApplyAllHandle>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly matchResult: any;
  /** Returns whether the skill was actually persisted server-side (not just applied to local state). */
  readonly onAddSkill: (skill: string, suggestion_id?: string) => Promise<boolean> | boolean;
  readonly onRemoveSkill?: (skill: string, suggestion_id?: string) => Promise<boolean> | boolean;
  /** Apply a non-skill fix (job title / summary / bullet rewrite). Returns whether it actually changed anything (see ApplyFixResult). */
  readonly onApplyFix?: (suggestion_id: string, category: string, opts?: { deferBlank?: boolean }) => Promise<ApplyFixResult>;
  /** Undo a previously-applied non-skill fix. Returns whether it actually succeeded. */
  readonly onRemoveFix?: (suggestion_id: string, category: string) => Promise<boolean>;
  /** Open the resume section editor (manual-fix suggestions with no auto-resolver route here). */
  readonly onOpenSection?: (sectionKey: string) => void;
  /** Hide the Add/Fix All/Improve action buttons and show suggestions as plain read-only text. */
  readonly readOnly?: boolean;
  /** suggestion_ids already applied in a previous session — seeds the "Added" state so it survives navigating away and back instead of resetting to "Apply fix". */
  readonly appliedSuggestionIds?: string[];
  /** Reports a suggestion_id's applied state changing (add or Undo) so the caller can persist it. */
  readonly onSuggestionApplied?: (suggestionId: string, applied: boolean) => void;
  /** suggestion_ids applied via a BULK parent in a previous session. Undo is not offered for these: the backend recorded only the parent id, so removing by a child id 404s. */
  readonly bulkAppliedSuggestionIds?: string[];
  /** Reports suggestion_ids that were just applied via a bulk parent, so the caller can persist their provenance. */
  readonly onBulkApplied?: (suggestionIds: string[]) => void;
  /** Which impact tier to show — controlled by the caller's own tab bar. Omit (or pass "all") to show every category unfiltered, e.g. for a read-only summary view with no tab bar of its own. */
  readonly impactFilter?: "all" | "high" | "medium" | "low";
}

/** "plain" = only fixes that need no number from the user; "blanks" = only the ones with an
 *  n% / n+ / $n blank to fill. Omitted = every fix, in list order. */
export type ApplyPhase = "plain" | "blanks";

export interface ApplyAllHandle {
  applyAll: (phase?: ApplyPhase) => Promise<boolean>;
}

// Resume section ids the manual-editor popup understands — mirrors ALL_SECTIONS
// in AnalysisContent.tsx / the `case` list in JobMatchSectionEditor.tsx.
const KNOWN_SECTION_IDS = new Set([
  "contact", "summary", "education", "skills", "softSkills", "experience",
  "internships", "projects", "certifications", "achievements", "languages",
  "hobbies", "references",
]);

// A penalty's category matches a section id by name for most cases (e.g.
// "education"); the rest are aliased to the closest editable section.
const CATEGORY_SECTION_ALIASES: Record<string, string> = {
  technical_skills: "skills",
  soft_skills: "softSkills",
  job_title: "contact",
  capabilities: "certifications",
  requirements: "experience",
  star_pattern: "experience",
  formatting: "contact",
};

export function categoryToSectionKey(category: string, target?: string): string | undefined {
  // "formatting" bundles fields that live in different resume sections — email/phone/
  // location are contact fields, but e.g. a missing "experience" field belongs in
  // Experience. When the target names a real section id directly, prefer that over
  // the blanket "contact" alias below.
  if (category === "formatting" && target && KNOWN_SECTION_IDS.has(target)) return target;
  // "technical_skills" isn't itself a section id (the resume section is "skills").
  if (category === "formatting" && target === "technical_skills") return "skills";
  if (KNOWN_SECTION_IDS.has(category)) return category;
  return CATEGORY_SECTION_ALIASES[category];
}

function prettifySectionKey(key: string): string {
  const spaced = key.replace(/([a-z])([A-Z])/g, "$1 $2");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

// Categories with a bulk resolver on the backend (job_matcher.py's
// _BULK_TEXT_SUGGESTION_IDS: star_pattern/requirements/capabilities/
// certifications/leadership/experience — soft_skills has its own bulk id too
// but goes through the separate onAddSkill path below, not onApplyFix).
// Gates the per-category "Fix All" bulk button. Individual-row applyability
// is decided by isPenaltyApplyable below, which trusts the backend's own
// fix_type rather than re-deriving it from category — keep this list in sync
// with the backend set above for the bulk button, but it is not the source
// of truth for whether a single suggestion can be applied.
const TEXT_ACTIONABLE_CATEGORIES = new Set(["job_title", "summary", "requirements", "experience", "star_pattern", "certifications", "capabilities", "leadership"]);

// /enhance/apply always calls the AI layer for ANY suggestion_id, even when
// the deterministic resolver (_resolve_text_edit_ops in job_matcher.py) finds
// no before/after pair to rewrite — a bare "Demonstrate capability: X" with
// only a `target` and no example text still resolves through that AI call.
// So fix_type:"auto" from the backend IS the authoritative signal for "this
// suggestion_id can be applied", not any category list the frontend
// maintains — a hardcoded category whitelist drifts out of sync every time
// the backend adds a new resolvable category (this already happened twice:
// certifications, then capabilities). The category/before-after checks below
// stay only as a fallback for suggestions from before fix_type was reliably
// set.
function isPenaltyApplyable(p: Penalty): boolean {
  // A suggestion_id-less informational note (see isRealSuggestion) has
  // nothing for onApplyFix to resolve — never treat it as applyable, even if
  // it happens to land in a category/fix_type the checks below would
  // otherwise trust.
  if (!p.suggestion_id) return false;
  if (p.fix_type === "auto") return true;
  if (TEXT_ACTIONABLE_CATEGORIES.has(p.category)) return true;
  return !!(p.before_example && p.after_example && p.before_example !== p.after_example);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function hasAutomaticFixes(matchResult: any, appliedIds: string[]): boolean {
  return ((matchResult?.Match_Penalties?.penalties ?? []) as Penalty[]).some(item =>
    !item.is_bulk_parent && item.fix_type !== "manual" && !appliedIds.includes(item.suggestion_id) &&
    ((["technical_skills", "soft_skills"].includes(item.category) && !!item.target) || isPenaltyApplyable(item))
  );
}

// Same category set ScoreBreakdown.tsx uses (Hard Skills/Soft Skills/etc.) —
// same icons reused here so the two tabs read as one consistent system.
const CATEGORY_META: Record<string, { label: string; color: string; lightBg: string; border: string; icon: LucideIcon }> = {
  technical_skills: { label: "Technical Fixes", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: Code2 },
  soft_skills:      { label: "Soft Skills", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: UsersRound },
  star_pattern:     { label: "STAR Bullets", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: ListChecks },
  capabilities:     { label: "Capabilities", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: Target },
  job_title:        { label: "Job Title", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: Tag },
  requirements:     { label: "Action Verbs", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: Zap },
  experience:       { label: "Experience", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: Briefcase },
  summary:          { label: "Summary", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: FileText },
  education:        { label: "Education", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: GraduationCap },
  certifications:   { label: "Certifications", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: Award },
  formatting:       { label: "ATS Formatting", color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: FileCheck2 },
};

function prettifyCategory(category: string): string {
  return category
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const SEVERITY_META: Record<string, { label: string; color: string; bg: string }> = {
  critical:     { label: "critical",     color: "#B91C1C", bg: "#FEE2E2" },
  important:    { label: "important",    color: "#92400E", bg: "#FEF3C7" },
  nice_to_have: { label: "nice to have", color: "#166534", bg: "#DCFCE7" },
};

// Severity, reframed as the "Impact" filter/badge the reference design uses
// instead of the raw backend severity vocabulary. Same three tiers, just a
// friendlier label — no new information invented. Colours are the guide's
// impact-tag tokens (High red, Medium amber, Low green).
const IMPACT_META: Record<string, { label: string; filter: "high" | "medium" | "low"; color: string; bg: string }> = {
  critical:     { label: "High Impact",   filter: "high",   color: "#B91C1C", bg: "#FEE2E2" },
  important:    { label: "Medium Impact", filter: "medium", color: "#92400E", bg: "#FEF3C7" },
  nice_to_have: { label: "Low Impact",    filter: "low",    color: "#166534", bg: "#DCFCE7" },
};
const SEVERITY_RANK: Record<string, number> = { critical: 3, important: 2, nice_to_have: 1 };

// A category's overall severity/impact = the highest-severity individual
// item it still has outstanding — matches how the reference's per-category
// badge reads (one badge per category, not one per fix).
function dominantSeverity(items: Penalty[]): string {
  let best = "nice_to_have";
  let bestRank = 0;
  for (const p of items) {
    const rank = SEVERITY_RANK[p.severity] ?? 1;
    if (rank > bestRank) { bestRank = rank; best = p.severity; }
  }
  return best;
}

// Counts follow the category-level impact used by the visible filters.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getFixImpactCounts(matchResult: any) {
  const grouped: Record<string, Penalty[]> = {};
  for (const item of (matchResult?.Match_Penalties?.penalties ?? []) as Penalty[]) {
    if (!item.is_bulk_parent && isRealSuggestion(item)) (grouped[item.category] ??= []).push(item);
  }
  if (matchResult?.Formatting_Check?.missing_fields?.includes("technical_skills") &&
      !grouped.formatting?.some(item => item.target === "technical_skills")) {
    (grouped.formatting ??= []).push({ suggestion_id: "suggest_add_technical_skills_section", category: "formatting", severity: "nice_to_have", fix_type: "manual", penalty: 0, message: "", target: "technical_skills" });
  }
  const counts = { all: 0, high: 0, medium: 0, low: 0 };
  for (const items of Object.values(grouped)) {
    const impact = IMPACT_META[dominantSeverity(items)]?.filter ?? "low";
    counts[impact] += items.length;
    counts.all += items.length;
  }
  return counts;
}

// Table-row text derivation — our data doesn't carry separate "gap" vs
// "suggested improvement" fields the way the reference mockup assumes, so
// these compose the clearest honest phrasing from what a penalty actually
// has: a resolved before/after pair when one exists, the missing skill name
// for skill suggestions, or the backend's own message as a last resort.
function issueGapText(p: Penalty, isSkillActionable: boolean): string {
  if (isSkillActionable && p.target) return `${p.target} not mentioned`;
  if (p.before_example) return p.before_example;
  return p.message;
}
function suggestedImprovementText(p: Penalty, isSkillActionable: boolean): string {
  if (isSkillActionable && p.target) return `Add "${p.target}" to your skills section.`;
  if (p.after_example && p.after_example !== p.before_example) return p.after_example;
  return p.message;
}

/** A short name for one fix: the missing skill, or the area of the resume it improves. */
function fixTitle(p: Penalty, isSkillActionable: boolean): string {
  return isSkillActionable && p.target ? `${p.target} not in your resume` : prettifyCategory(p.category);
}

// Shared bulk-action button content — used by both the single-parent header
// button and each per-subgroup button, which render identically.
function bulkButtonContent(isLoading: boolean, allAdded: boolean, label: string) {
  if (isLoading) return <Loader2 className="w-3 h-3 animate-spin" />;
  if (allAdded) return <><CheckCircle2 className="w-3 h-3" /> All Added</>;
  return <><Plus className="w-3 h-3" /> {label}</>;
}

// Per-item "Add skill" / "Apply fix" button content.
function actionButtonContent(isLoading: boolean, isAdded: boolean, isBulkUnverified: boolean, isManual: boolean) {
  if (isLoading) return <Loader2 className="w-3 h-3 animate-spin" />;
  if (isAdded) return <><CheckCircle2 className="w-3 h-3" /> {isBulkUnverified ? "Applied" : "Added"}</>;
  return <><Plus className="w-3 h-3" /> {isManual ? "Edit" : "Apply"}</>;
}

// One penalty as a table row — extracted from CategoryGroup's sg.items.map
// callback, same as before, just laid out as <tr>/<td> cells (Issue/Gap |
// Suggested Improvement | Est. Points | Action) instead of a stacked card.
function PenaltyRow({
  p, meta, isSkillActionable, isAdded, isBulkUnverified, isLoading, isRemoving,
  canApplyTextFix, readOnly, canRemoveSkill, canRemoveTextFix, onOpenSection,
  onAdd, onRemoveSkillClick, onRemoveTextFix, compact, recommendationIndex,
}: {
  p: Penalty;
  recommendationIndex?: number;
  compact?: boolean;
  meta: { label: string; color: string; lightBg: string; border: string };
  isSkillActionable: boolean;
  isAdded: boolean;
  isBulkUnverified: boolean;
  isLoading: boolean;
  isRemoving: boolean;
  canApplyTextFix: boolean;
  readOnly?: boolean;
  canRemoveSkill: boolean;
  canRemoveTextFix: boolean;
  onOpenSection?: (sectionKey: string) => void;
  onAdd: () => void;
  onRemoveSkillClick: () => void;
  onRemoveTextFix: () => void;
}) {
  let suggestionType: "skill" | "fix" | "manual";
  if (isSkillActionable) suggestionType = "skill";
  else if (canApplyTextFix) suggestionType = "fix";
  else suggestionType = "manual";

  const manualSectionKey = suggestionType === "manual" ? categoryToSectionKey(p.category, p.target) : undefined;
  const canPrimaryAction = isSkillActionable ? !!p.target : canApplyTextFix;
  const canUndo = (isSkillActionable && canRemoveSkill) || (!isSkillActionable && canRemoveTextFix && !isBulkUnverified);
  // Some penalties are informational-only (e.g. a partial-credit note with no
  // single fixable target) — no `target`/before-after pair to act on, and no
  // real point value either. Math.abs(undefined).toFixed(1) rendered "+NaN"
  // for these instead of just admitting there's no estimate.
  const hasAction = (suggestionType === "manual" && !!manualSectionKey && !!onOpenSection) || canPrimaryAction;
  const points = Number.isFinite(p.penalty) ? Math.abs(p.penalty) : null;

  return (
    <tr role="row" data-applied={isAdded}>
      {recommendationIndex !== undefined ? <>
        <td role="cell">{recommendationIndex}</td>
        <td role="cell"><strong className={recommendationStyles.rowTitle}>{fixTitle(p, isSkillActionable)}</strong>{suggestedImprovementText(p, isSkillActionable)}</td>
        <td role="cell"><span className={recommendationStyles.priority} data-level={p.severity === "critical" ? "high" : p.severity === "important" ? "medium" : "low"}>{p.severity === "critical" ? "High" : p.severity === "important" ? "Medium" : "Low"}</span></td>
        <td role="cell" className={recommendationStyles.impact}>{points === null ? "Not provided" : `+${points} pts`}</td>
      </> : <>
      {compact && <td className="text-body">{p.target || meta.label}</td>}
      <td className="min-w-[140px] px-4 py-3 align-top text-body text-[#334155]">
        {issueGapText(p, isSkillActionable)}
      </td>
      <td className="min-w-[160px] px-4 py-3 align-top text-body text-[#64748B]">
        {suggestedImprovementText(p, isSkillActionable)}
      </td>
      <td className="whitespace-nowrap px-4 py-3 align-top text-body font-extrabold text-[#15803D]">
        {points !== null ? compact ? `+${points} pts` : `+${points.toFixed(1)}` : <span className="font-normal text-[#94A3B8]">—</span>}
      </td>
      </>}
      <td role="cell" className="px-4 py-3 align-top text-body">
        {!hasAction ? (
          <span className="text-body-sm text-[#94A3B8]">—</span>
        ) : readOnly ? (
          isAdded && <span className="inline-flex items-center gap-1 text-body-sm font-extrabold text-[#15803D]"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Added</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {suggestionType === "manual" && manualSectionKey && onOpenSection ? (
              <button
                type="button"
                onClick={() => onOpenSection(manualSectionKey)}
                className="flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-2 text-label text-white transition-all hover:opacity-90"
                style={{ background: meta.color }}
              >
                <Pencil className="w-3 h-3" aria-hidden="true" /> Edit {prettifySectionKey(manualSectionKey)}
              </button>
            ) : (
              canPrimaryAction && (
                <button
                  type="button"
                  onClick={onAdd}
                  disabled={isAdded || isLoading}
                  className="flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-2 text-label text-white transition-all hover:opacity-90 disabled:opacity-80"
                  style={{ background: isAdded ? "#15803D" : meta.color }}
                >
                  {(compact || recommendationIndex !== undefined) && !isLoading && !isAdded ? "Apply Fix" : actionButtonContent(isLoading, isAdded, isBulkUnverified, false)}
                </button>
              )
            )}
            {isAdded && canUndo && (
              <button
                type="button"
                disabled={isRemoving}
                aria-label="Undo applied fix"
                onClick={isSkillActionable ? onRemoveSkillClick : onRemoveTextFix}
                className="flex min-h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-label text-[#111827] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {isRemoving ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="h-3 w-3" aria-hidden="true" />}
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

// One fix on the Actionable Fixes screen: a summary line with Review / Hide, and under it the
// draft (what the resume says now, what is suggested, why) with Apply to Resume. Same handlers
// as PenaltyRow, so applying, undoing and the metric-blank prompt behave identically.
function ReviewRow({
  p, isSkillActionable, isAdded, isBulkUnverified, isLoading, isRemoving,
  canApplyTextFix, readOnly, canRemoveSkill, canRemoveTextFix, onOpenSection,
  onAdd, onRemoveSkillClick, onRemoveTextFix, focused,
}: {
  p: Penalty;
  /** Opened from its recommendation row: starts with the draft open and scrolls into view. */
  focused?: boolean;
  isSkillActionable: boolean;
  isAdded: boolean;
  isBulkUnverified: boolean;
  isLoading: boolean;
  isRemoving: boolean;
  canApplyTextFix: boolean;
  readOnly?: boolean;
  canRemoveSkill: boolean;
  canRemoveTextFix: boolean;
  onOpenSection?: (sectionKey: string) => void;
  onAdd: () => void;
  onRemoveSkillClick: () => void;
  onRemoveTextFix: () => void;
}) {
  const [open, setOpen] = useState(!!focused);
  const rowRef = React.useRef<HTMLLIElement>(null);
  useEffect(() => { if (focused) rowRef.current?.scrollIntoView?.({ block: "nearest" }); }, [focused]);
  const draftId = React.useId();
  const manual = !isSkillActionable && !canApplyTextFix;
  const manualSectionKey = manual ? categoryToSectionKey(p.category, p.target) : undefined;
  const canPrimaryAction = isSkillActionable ? !!p.target : canApplyTextFix;
  const canUndo = (isSkillActionable && canRemoveSkill) || (!isSkillActionable && canRemoveTextFix && !isBulkUnverified);
  const hasAction = (manual && !!manualSectionKey && !!onOpenSection) || canPrimaryAction;
  const points = Number.isFinite(p.penalty) && p.penalty !== 0 ? Math.abs(p.penalty) : null;
  const suggestion = suggestedImprovementText(p, isSkillActionable);
  const current = isSkillActionable ? "" : (p.before_example ?? "");

  let actions: React.ReactNode;
  if (isAdded) {
    actions = <>
      <span className={fixStyles.applied}><Check aria-hidden="true" /> Applied</span>
      {!readOnly && canUndo && (
        <button type="button" className={fixStyles.undo} disabled={isRemoving} aria-label="Undo applied fix" onClick={isSkillActionable ? onRemoveSkillClick : onRemoveTextFix}>
          {isRemoving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null} Undo
        </button>
      )}
    </>;
  } else if (!hasAction || readOnly) {
    actions = <span className={fixStyles.none}>—</span>;
  } else if (manual && manualSectionKey && onOpenSection) {
    // Needs the person's own input (a phone number, a degree), so it opens the section editor.
    actions = <button type="button" className={fixStyles.review} onClick={() => onOpenSection(manualSectionKey)}>Edit {prettifySectionKey(manualSectionKey)}</button>;
  } else {
    actions = <button type="button" className={fixStyles.review} aria-expanded={open} aria-controls={draftId} onClick={() => setOpen(value => !value)}>{open ? "Hide" : "Review"}</button>;
  }

  return (
    <li ref={rowRef} className={fixStyles.row} data-applied={isAdded}>
      <div className={fixStyles.rowHead}>
        <div className={fixStyles.rowText}>
          <strong>{fixTitle(p, isSkillActionable)}</strong>
          <p>{suggestion}</p>
        </div>
        {points !== null && <span className={fixStyles.points}>+{points} pts</span>}
        <div className={fixStyles.rowActions}>{actions}</div>
      </div>
      {open && !isAdded && canPrimaryAction && !readOnly && (
        <div id={draftId} className={fixStyles.draft}>
          <div className={fixStyles.compare}>
            <div><h4>Current — from your resume</h4>{current ? <p>{current}</p> : <p data-empty>Not in your resume yet.</p>}</div>
            <div data-suggestion><h4>AI suggestion</h4><p>{suggestion}</p></div>
          </div>
          {p.message && p.message !== suggestion && <p className={fixStyles.why}><strong>Why this helps:</strong> {p.message}</p>}
          <div className={fixStyles.draftActions}>
            <button type="button" className={fixStyles.apply} onClick={onAdd} disabled={isLoading} aria-busy={isLoading}>
              {isLoading && <Loader2 className="animate-spin" aria-hidden="true" />} Apply to Resume
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function CategoryGroup({
  category, items, onAddSkill, onRemoveSkill, onApplyFix, onRemoveFix, onOpenSection, readOnly, appliedSuggestionIds, onSuggestionApplied, bulkAppliedSuggestionIds, onBulkApplied, defaultOpen, applyAllRef, compact, expandAll, sectionScore, recommendationIndexes, review, focusSuggestionId,
}: {
  readonly focusSuggestionId?: string;
  readonly compact?: boolean;
  readonly expandAll?: boolean;
  readonly sectionScore?: number | null;
  readonly recommendationIndexes?: Map<string, number>;
  /** Actionable Fixes layout: rows are reviewed as drafts (ReviewRow) instead of table rows. */
  readonly review?: boolean;
  readonly applyAllRef?: React.Ref<ApplyAllHandle>;
  readonly category: string;
  readonly items: Penalty[];
  readonly onAddSkill: (skill: string, suggestion_id?: string) => Promise<boolean> | boolean;
  readonly onRemoveSkill?: (skill: string, suggestion_id?: string) => Promise<boolean> | boolean;
  readonly onApplyFix?: (suggestion_id: string, category: string, opts?: { deferBlank?: boolean }) => Promise<ApplyFixResult>;
  readonly onRemoveFix?: (suggestion_id: string, category: string) => Promise<boolean>;
  readonly onOpenSection?: (sectionKey: string) => void;
  readonly readOnly?: boolean;
  readonly appliedSuggestionIds?: string[];
  readonly onSuggestionApplied?: (suggestionId: string, applied: boolean) => void;
  readonly bulkAppliedSuggestionIds?: string[];
  readonly onBulkApplied?: (suggestionIds: string[]) => void;
  readonly defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(!!defaultOpen);
  useEffect(() => { if (expandAll !== undefined) setOpen(expandAll); }, [expandAll]);
  // Seeded from the persisted appliedSuggestionIds so a suggestion applied in
  // a previous mount (before navigating away and back) still shows "Added"
  // instead of resetting to "Apply fix" — see onSuggestionApplied below.
  const [addedIds, setAddedIds] = useState<Set<string>>(() => new Set(appliedSuggestionIds));
  // A skill can now also be added from the compact chip controls in
  // ScoreBreakdown's Suggestion card (same onAddSkill/onSuggestionApplied
  // handlers, different UI surface) — without this, addedIds stays frozen at
  // its mount-time seed and this row keeps showing "Add skill" even after the
  // chip control already added it, since the two controls share no state of
  // their own. One-directional merge (union, never remove) is enough: this
  // component's own adds already flow the other way via onSuggestionApplied.
  useEffect(() => {
    setAddedIds((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const id of appliedSuggestionIds ?? []) {
        if (!next.has(id)) { next.add(id); changed = true; }
      }
      return changed ? next : prev;
    });
  }, [appliedSuggestionIds]);
  // A bulk-parent apply rewrites all of a group's bullets server-side from
  // one call, but the frontend can only ever mirror a before/after pair keyed
  // to that SAME parent id into the live preview — it has no way to know
  // which (if any) specific child bullet that corresponds to. These ids are
  // still added to addedIds (so the button disables and it isn't re-applied),
  // but tracked separately so their row can say "applied, not yet confirmed
  // in preview" honestly instead of claiming the same verified "Added" state
  // an individually-applied fix gets.
  // A single fix the backend applied without writing anything to the resume
  // (ApplyFixResult "applied_not_in_preview") joins this set for the same
  // reason: it is applied, not shown in the preview, and has nothing to undo.
  // Seeded from persisted provenance so a restored draft still knows which
  // children came from a bulk parent -- otherwise they render an Undo that
  // sends the child id the backend never recorded, and always 404s.
  const [bulkAppliedIds, setBulkAppliedIds] = useState<Set<string>>(() => new Set(bulkAppliedSuggestionIds));
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set());
  const [bulkLoadingKey, setBulkLoadingKey] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  // Fixes the server said need a number, left for the second pass of "Apply all fixes".
  const deferredIds = React.useRef<Set<string>>(new Set());
  // Live copy of loadingIds. The imperative handle (and handleAdd) close over the state from their
  // last render, which is stale when "Apply all fixes" moves to its second pass before React has
  // re-rendered the row the first pass just finished.
  const loadingRef = React.useRef<Set<string>>(new Set());

  const meta = CATEGORY_META[category] ?? { label: prettifyCategory(category), color: "#2557A7", lightBg: "#F8FAFC", border: "#E2E8F0", icon: CircleAlert };
  // A category can carry MORE THAN ONE bulk parent — e.g. technical_skills
  // ships "suggest_add_critical_all_skills" AND "suggest_add_nice_to_have_all_skills"
  // side by side. Each bulk parent's `severity` matches the severity of the
  // individual items it summarizes, so pair them up instead of grabbing just
  // the first one (which used to leave the second "all" fix stranded, unlabeled,
  // among the plain individual rows).
  const bulkParents = items.filter(p => p.is_bulk_parent);
  // Kept separate from `individuals` on purpose: informational notes (no
  // suggestion_id) still render as a row below, but must not count toward
  // "N suggestions" or the recoverable-points total.
  const individuals = items.filter(p => !p.is_bulk_parent);
  const countableIndividuals = individuals.filter(isRealSuggestion);
  const isSkillActionable = category === "technical_skills" || category === "soft_skills";
  // Group-level: gates the "Fix All" bulk button, which calls the bulk
  // suggestion's own id — only meaningful for categories the backend's
  // _BULK_TEXT_SUGGESTION_IDS actually maps (star_pattern/requirements/experience).
  const categoryBulkActionable = !!onApplyFix && TEXT_ACTIONABLE_CATEGORIES.has(category);
  const canAct = isSkillActionable || categoryBulkActionable;
  const totalPts = Math.abs(countableIndividuals.reduce((a, p) => a + Math.abs(p.penalty ?? 0), 0))
    || Math.abs(bulkParents.reduce((a, p) => a + Math.abs(p.penalty ?? 0), 0));
  const pending = countableIndividuals.length - addedIds.size;
  const bulkActionLabel = isSkillActionable ? "Add all skills" : "Apply all fixes";
  // The review card lists only real fixes, so its badge reads them alone (a note has no severity).
  const impact = IMPACT_META[dominantSeverity(review ? countableIndividuals : individuals)] ?? IMPACT_META.important;

  const consumed = new Set<string>();
  const subgroups: { parent?: Penalty; items: Penalty[] }[] = bulkParents.map(bp => {
    const groupItems = individuals.filter(p => p.severity === bp.severity && !consumed.has(p.suggestion_id));
    groupItems.forEach(p => consumed.add(p.suggestion_id));
    return { parent: bp, items: groupItems };
  });
  const leftover = individuals.filter(p => !consumed.has(p.suggestion_id));
  if (leftover.length || subgroups.length === 0) subgroups.push({ items: leftover });
  const multiBulk = bulkParents.length > 1;

  // `silent` skips the per-item error toast — used during "Fix All" so a run
  // of rate-limited calls doesn't spam one toast per skill; the bulk loop
  // shows a single summary toast instead.
  const handleAdd = async (p: Penalty, opts?: { silent?: boolean; deferBlank?: boolean }): Promise<boolean> => {
    // Already applied — genuinely a success, nothing left to do.
    if (addedIds.has(p.suggestion_id)) return true;
    // Already in flight from another click: the outcome is unknown, so don't
    // report success. The bulk loop counts a true return toward its "Added N
    // of M" toast, and this item's own request may still fail.
    if (loadingRef.current.has(p.suggestion_id)) return false;
    if (isSkillActionable && !p.target) return false;
    if (!isSkillActionable && !(onApplyFix && isPenaltyApplyable(p))) return false;
    loadingRef.current.add(p.suggestion_id);
    setLoadingIds(prev => new Set(prev).add(p.suggestion_id));
    let applied = true;
    try {
      if (isSkillActionable) {
        applied = await onAddSkill(p.target!, p.suggestion_id);
      } else {
        const result = opts?.deferBlank
          ? await onApplyFix!(p.suggestion_id, p.category, { deferBlank: true })
          : await onApplyFix!(p.suggestion_id, p.category);
        if (result === "needs_number") {
          deferredIds.current.add(p.suggestion_id);
          return false;
        }
        applied = result !== false;
        if (result === "applied_not_in_preview") {
          setBulkAppliedIds(prev => new Set(prev).add(p.suggestion_id));
          onBulkApplied?.([p.suggestion_id]);
        }
      }
      if (applied) {
        setAddedIds(prev => new Set(prev).add(p.suggestion_id));
        onSuggestionApplied?.(p.suggestion_id, true);
      } else if (isSkillActionable && !opts?.silent) {
        toast.error("Couldn't add this skill. Please try again.");
      }
    } finally {
      loadingRef.current.delete(p.suggestion_id);
      setLoadingIds(prev => { const n = new Set(prev); n.delete(p.suggestion_id); return n; });
    }
    return applied;
  };

  // Undo an individually-applied (non-bulk) text fix. Bulk-applied items are
  // excluded: the backend only recorded the bulk PARENT's suggestion_id in
  // its apply bookkeeping, so removing by a child's own id would 404 —
  // reverting a bulk fix would need to target the parent, which isn't wired
  // up here yet.
  const handleRemoveFix = async (p: Penalty) => {
    if (!onRemoveFix || !addedIds.has(p.suggestion_id) || removingIds.has(p.suggestion_id)) return;
    setRemovingIds(prev => new Set(prev).add(p.suggestion_id));
    try {
      const ok = await onRemoveFix(p.suggestion_id, p.category);
      if (ok) {
        setAddedIds(prev => { const n = new Set(prev); n.delete(p.suggestion_id); return n; });
        onSuggestionApplied?.(p.suggestion_id, false);
      } else {
        toast.error("Couldn't undo this fix. Please try again.");
      }
    } finally {
      setRemovingIds(prev => { const n = new Set(prev); n.delete(p.suggestion_id); return n; });
    }
  };

  // Undo an individually-applied skill add. Mirrors handleRemoveFix above,
  // extracted verbatim from the inline onClick it used to live in so the
  // per-item row can stay a small presentational component.
  const handleRemoveSkillClick = async (p: Penalty) => {
    if (!onRemoveSkill || removingIds.has(p.suggestion_id)) return;
    setRemovingIds(prev => new Set(prev).add(p.suggestion_id));
    try {
      const ok = await onRemoveSkill(p.target!, p.suggestion_id);
      if (ok) {
        setAddedIds(prev => { const n = new Set(prev); n.delete(p.suggestion_id); return n; });
        onSuggestionApplied?.(p.suggestion_id, false);
      } else {
        toast.error("Couldn't remove this skill. Please try again.");
      }
    } finally {
      setRemovingIds(prev => { const n = new Set(prev); n.delete(p.suggestion_id); return n; });
    }
  };

  // The two branches handleGroupBulkAdd used to inline — split out so each
  // stays independently readable and the dispatcher's own complexity drops.
  const applyBulkTextFix = async (parent: Penalty, groupItems: Penalty[]) => {
    const applied = await onApplyFix!(parent.suggestion_id, category);
    if (!applied) {
      // onApplyFix already toasts the specific reason (rate limit, needs a
      // number, etc.) when it fails outright — but a cancelled fill-in-the-
      // blank prompt resolves `false` with no toast of its own, and this
      // button would otherwise just go quiet with nothing "pending" or
      // "added" changing, looking like a dead click.
      toast.error("This fix wasn't applied.");
      return;
    }
    setAddedIds(prev => {
      const n = new Set(prev);
      groupItems.forEach(p => n.add(p.suggestion_id));
      return n;
    });
    groupItems.forEach(p => onSuggestionApplied?.(p.suggestion_id, true));
    setBulkAppliedIds(prev => {
      const n = new Set(prev);
      groupItems.forEach(p => n.add(p.suggestion_id));
      return n;
    });
    onBulkApplied?.(groupItems.map(p => p.suggestion_id));
  };

  const applyBulkSkills = async (groupItems: Penalty[]) => {
    // Sequential, not Promise.all: firing every skill at once both blows
    // through the backend's per-minute rate limit and races concurrent
    // writes to the same resume document (last write wins, silently
    // dropping most of the added skills). One at a time, and stop as
    // soon as one fails instead of continuing to hammer a limit we've
    // already hit.
    const targets = groupItems.filter(p => p.target && !addedIds.has(p.suggestion_id));
    let succeeded = 0;
    for (const p of targets) {
      const ok = await handleAdd(p, { silent: true });
      if (!ok) break;
      succeeded++;
    }
    if (succeeded < targets.length) {
      toast.error(
        succeeded > 0
          ? `Added ${succeeded} of ${targets.length} skills — hit the request limit. Wait a minute and click "Fix All" again for the rest.`
          : `Couldn't add skills right now — please wait a minute and try again.`
      );
    }
  };

  // Applies one subgroup (a bulk parent + the individuals it summarizes), or
  // the whole category when called with all individuals and no parent.
  const handleGroupBulkAdd = async (groupItems: Penalty[], parent?: Penalty) => {
    const key = parent?.suggestion_id ?? "__all__";
    const groupAllAdded = groupItems.length > 0 && groupItems.every(p => addedIds.has(p.suggestion_id));
    if (!canAct || bulkLoadingKey || groupAllAdded) return;
    setBulkLoadingKey(key);
    try {
      if (categoryBulkActionable && parent) {
        await applyBulkTextFix(parent, groupItems);
      } else {
        await applyBulkSkills(groupItems);
      }
    } finally { setBulkLoadingKey(null); }
  };

  React.useImperativeHandle(applyAllRef, () => ({
    async applyAll(phase?: ApplyPhase) {
      if (readOnly || bulkLoadingKey || loadingRef.current.size > 0) return false;
      // Reuse individual apply handlers, including persistence and manual-input checks.
      // Real fixes only: an informational note (no suggestion_id) can't be applied, and in a skills
      // category handleAdd refuses it (no target), which would stop "Apply all" before the real fixes.
      for (const item of countableIndividuals) {
        if (addedIds.has(item.suggestion_id) || item.fix_type === "manual") continue;
        const needsNumber = hasMetricBlank(item.after_example);
        if (phase === "plain" && needsNumber) continue;
        if (phase === "blanks" && !needsNumber && !deferredIds.current.has(item.suggestion_id)) continue;
        if (!isSkillActionable && !isPenaltyApplyable(item)) continue;
        if (!(await handleAdd(item, { silent: true, deferBlank: phase === "plain" }))) {
          // Needs a number: not a failure, the second pass asks for it.
          // Only the first pass defers; a refusal in the second pass (cancelled prompt) is a real "no".
          if (phase === "plain" && deferredIds.current.has(item.suggestion_id)) continue;
          deferredIds.current.delete(item.suggestion_id);
          return false;
        }
        deferredIds.current.delete(item.suggestion_id);
      }
      return true;
    },
  }));

  if (individuals.length === 0) return null;

  if (recommendationIndexes) {
    return <>{individuals.filter(p => recommendationIndexes.has(p.suggestion_id)).map(p => <PenaltyRow
      key={p.suggestion_id}
      p={p}
      recommendationIndex={recommendationIndexes.get(p.suggestion_id)}
      meta={meta}
      isSkillActionable={isSkillActionable}
      isAdded={addedIds.has(p.suggestion_id)}
      isBulkUnverified={addedIds.has(p.suggestion_id) && bulkAppliedIds.has(p.suggestion_id)}
      isLoading={loadingIds.has(p.suggestion_id)}
      isRemoving={removingIds.has(p.suggestion_id)}
      canApplyTextFix={!!onApplyFix && isPenaltyApplyable(p)}
      readOnly={readOnly}
      canRemoveSkill={!!onRemoveSkill}
      canRemoveTextFix={!!onRemoveFix}
      onOpenSection={onOpenSection}
      onAdd={() => handleAdd(p)}
      onRemoveSkillClick={() => handleRemoveSkillClick(p)}
      onRemoveTextFix={() => handleRemoveFix(p)}
    />)}</>;
  }

  if (review) {
    const title = category === "technical_skills" ? "Technical Skills" : category === "soft_skills" ? "Soft Skills" : prettifyCategory(category);
    const rows = subgroups.flatMap(sg => sg.items).filter(isRealSuggestion);
    return (
      <div data-fix-group className={fixStyles.group}>
        <div
          role="button"
          aria-expanded={open}
          tabIndex={0}
          onClick={() => setOpen(v => !v)}
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(v => !v); } }}
          className={fixStyles.groupHead}
        >
          <p className={fixStyles.groupTitle}>{title}</p>
          <span className={fixStyles.impact} style={{ color: impact.color, background: impact.bg }}>{impact.label.replace("Impact", "impact")}</span>
          {totalPts > 0 && <span className={fixStyles.groupPoints}>+{Number(totalPts.toFixed(1))} pts</span>}
          <span aria-hidden="true" className={fixStyles.chevron}>{open ? <ChevronUp /> : <ChevronDown />}</span>
        </div>
        {open && <>
          {!readOnly && canAct && subgroups.some(sg => sg.parent && sg.items.length > 0) && (
            <div className={fixStyles.bulk}>
              {subgroups.map((sg) => {
                if (!sg.parent || sg.items.length === 0) return null;
                const groupAllAdded = sg.items.every(item => addedIds.has(item.suggestion_id));
                const isGroupLoading = bulkLoadingKey === sg.parent.suggestion_id;
                const sevMeta = SEVERITY_META[sg.parent.severity] ?? SEVERITY_META.important;
                return (
                  <button key={sg.parent.suggestion_id} type="button" onClick={() => handleGroupBulkAdd(sg.items, sg.parent)} disabled={isGroupLoading || groupAllAdded}>
                    {bulkButtonContent(isGroupLoading, groupAllAdded, multiBulk ? `${bulkActionLabel} (${sevMeta.label})` : bulkActionLabel)}
                  </button>
                );
              })}
            </div>
          )}
          <ul className={fixStyles.rows}>
            {rows.map(item => {
              const isAdded = addedIds.has(item.suggestion_id);
              return <ReviewRow
                key={item.suggestion_id}
                p={item}
                isSkillActionable={isSkillActionable}
                isAdded={isAdded}
                isBulkUnverified={isAdded && bulkAppliedIds.has(item.suggestion_id)}
                isLoading={loadingIds.has(item.suggestion_id)}
                isRemoving={removingIds.has(item.suggestion_id)}
                canApplyTextFix={!!onApplyFix && isPenaltyApplyable(item)}
                readOnly={readOnly}
                canRemoveSkill={!!onRemoveSkill}
                canRemoveTextFix={!!onRemoveFix}
                onOpenSection={onOpenSection}
                onAdd={() => handleAdd(item)}
                onRemoveSkillClick={() => handleRemoveSkillClick(item)}
                onRemoveTextFix={() => handleRemoveFix(item)}
                focused={item.suggestion_id === focusSuggestionId}
              />;
            })}
          </ul>
        </>}
      </div>
    );
  }

  const Icon = compact && category === "technical_skills" ? Settings : meta.icon;

  return (
    <div data-fix-group data-compact={compact} className="overflow-hidden rounded-[9px] border border-[#E2E8F0] bg-white">
      {/* Compact row header — icon, label, suggestion count, impact badge,
          total recoverable points, chevron. Matches ScoreBreakdown's row
          style so the two tabs read as one system. */}
      <div
        role="button"
        aria-expanded={open}
        tabIndex={0}
        onClick={() => setOpen(v => !v)}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(v => !v); }
        }}
        className="flex min-h-12 w-full cursor-pointer items-center gap-2.5 bg-white px-[15px] py-[13px] text-[14px] hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2557A7]"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md" style={{ background: meta.lightBg }}>
          <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" style={{ color: meta.color }} />
        </div>
        <div className="min-w-0 flex-1">
          <div data-fix-title><p className="text-body-sm font-bold text-[#111827]">{compact ? category === "technical_skills" ? "Technical Skills" : category === "soft_skills" ? "Soft Skills" : prettifyCategory(category) : meta.label}</p>
          {compact && <span data-priority style={{color: impact.filter === "low" ? "#166534" : impact.color, background: impact.filter === "low" ? "#DCFCE7" : impact.bg}}>{impact.label.replace("Impact", "Priority")}</span>}</div>
          <p className="mt-0.5 text-[12px] leading-[1.5] text-[#64748B]">
            {pending > 0 ? `${pending} suggestion${pending === 1 ? "" : "s"}` : "All applied"}
          </p>
        </div>
        {!compact && <span
          className="hidden shrink-0 rounded-[5px] px-2 py-0.5 text-[11px] font-bold leading-4 sm:inline-block"
          style={{ color: impact.color, background: impact.bg }}
        >
          {impact.label}
        </span>}
        <span className="min-w-[38px] shrink-0 text-right text-h3" style={{color: compact ? resultColor(sectionScore ?? null) : "#15803D"}}>{compact ? sectionScore == null ? "N/A" : `${sectionScore}%` : `+${totalPts.toFixed(1)}`}</span>
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center text-[#334155]">
          {open ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </span>
      </div>

      {open && (
        <div className="border-t border-[#E2E8F0] bg-[#FCFDFE]">
          {/* Bulk "Fix all" actions — one per severity subgroup that has a
              bulk parent, same handleGroupBulkAdd logic as before, just
              placed as compact buttons above the table instead of their own
              bordered cards. */}
          {!readOnly && canAct && subgroups.some(sg => sg.parent && sg.items.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[#EEF2F7] bg-[#F8FAFC] px-[15px] py-2.5">
              {subgroups.map((sg) => {
                if (!sg.parent || sg.items.length === 0) return null;
                const groupAllAdded = sg.items.every(p => addedIds.has(p.suggestion_id));
                const isGroupLoading = bulkLoadingKey === sg.parent.suggestion_id;
                const sevMeta = SEVERITY_META[sg.parent.severity] ?? SEVERITY_META.important;
                return (
                  <button
                    key={sg.parent.suggestion_id}
                    type="button"
                    onClick={() => handleGroupBulkAdd(sg.items, sg.parent)}
                    disabled={isGroupLoading || groupAllAdded}
                    className="flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-2 text-label text-white transition-all hover:opacity-90 disabled:opacity-80"
                    style={{ background: groupAllAdded ? "#15803D" : meta.color }}
                  >
                    {bulkButtonContent(isGroupLoading, groupAllAdded, multiBulk ? `${bulkActionLabel} (${sevMeta.label})` : bulkActionLabel)}
                  </button>
                );
              })}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-left text-body-sm text-[#64748B]">
                  {compact && <th scope="col">Skill / Issue</th>}
                  <th className="px-4 py-2 text-overline uppercase">{compact ? "Issue" : "Issue / Gap"}</th>
                  <th className="px-4 py-2 text-overline uppercase">Suggested Improvement</th>
                  <th className="px-4 py-2 text-overline uppercase">Est. Points</th>
                  <th className="px-4 py-2 text-overline uppercase">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {subgroups.flatMap(sg => sg.items).map(p => {
                  const isAdded = !!p.suggestion_id && addedIds.has(p.suggestion_id);
                  return (
                    <PenaltyRow
                      key={p.suggestion_id ?? `note-${category}-${p.message}`}
                      p={p}
                      compact={compact}
                      meta={meta}
                      isSkillActionable={isSkillActionable}
                      isAdded={isAdded}
                      isBulkUnverified={isAdded && bulkAppliedIds.has(p.suggestion_id)}
                      isLoading={loadingIds.has(p.suggestion_id)}
                      isRemoving={removingIds.has(p.suggestion_id)}
                      canApplyTextFix={!!onApplyFix && isPenaltyApplyable(p)}
                      readOnly={readOnly}
                      canRemoveSkill={!!onRemoveSkill}
                      canRemoveTextFix={!!onRemoveFix}
                      onOpenSection={onOpenSection}
                      onAdd={() => handleAdd(p)}
                      onRemoveSkillClick={() => handleRemoveSkillClick(p)}
                      onRemoveTextFix={() => handleRemoveFix(p)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MatchPenalties({ recommendations, estimate, onOpenFixes, layout, focusSuggestionId, onFocusHandled, compact, expandAll, matchResult, impactFilter, onAddSkill, onRemoveSkill, onApplyFix, onRemoveFix, onOpenSection, readOnly, appliedSuggestionIds, onSuggestionApplied, bulkAppliedSuggestionIds, onBulkApplied, applyAllRef }: MatchPenaltiesProps) {
  const groups = React.useRef(new Map<string, ApplyAllHandle>());
  const [recommendationFilter, setRecommendationFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const [applyingAll, setApplyingAll] = useState(false);
  // Runs after the focused row's own effects (children first): it has opened and scrolled by now.
  useEffect(() => { if (layout === "review" && focusSuggestionId) onFocusHandled?.(); }, [layout, focusSuggestionId, onFocusHandled]);
  // Every row's own apply handler, one after another: the same code path as clicking each
  // Apply button, so persistence, the metric-blank prompt and rate-limit handling are shared.
  const applyEverything = async (): Promise<boolean> => {
    for (const group of Array.from(groups.current.values())) {
      if (!(await group.applyAll())) return false;
    }
    return true;
  };
  React.useImperativeHandle(applyAllRef, () => ({ applyAll: applyEverything }));
  // The button's run, in two passes. First every fix that needs no number from the user, so a
  // question can never stop the run with most of it undone. Then the fixes with an n% / n+ blank,
  // one at a time through the same prompt as a single Apply. A prompt that is cancelled skips only
  // that fix; a real failure (rate limit, save error) in the first pass still stops the run.
  const applyAllFixes = async () => {
    if (applyingAll) return;
    setApplyingAll(true);
    try {
      for (const group of Array.from(groups.current.values())) {
        if (!(await group.applyAll("plain"))) {
          toast.warning("Some fixes were not applied. Check the list and try again.");
          return;
        }
      }
      let leftForUser = 0;
      for (const group of Array.from(groups.current.values())) {
        if (!(await group.applyAll("blanks"))) leftForUser += 1;
      }
      if (leftForUser > 0) {
        toast.warning(
          `${leftForUser} ${leftForUser === 1 ? "fix needs" : "fixes need"} a number from you. ` +
          "Click Apply on " + (leftForUser === 1 ? "that row" : "those rows") + " to add it.",
        );
      } else {
        toast.success("All fixes applied.");
      }
    } finally {
      setApplyingAll(false);
    }
  };
  const backendPenalties: Penalty[] = matchResult?.Match_Penalties?.penalties ?? [];

  // The backend flags a missing "technical_skills" field in Formatting_Check but,
  // unlike email/phone/location, never ships a suggest_add_contact_technical_skills
  // penalty for it. Synthesize one so it gets the same actionable "Edit Skills" card
  // as the other formatting gaps instead of sitting unfixable in Score Breakdown's reason text.
  const missingFormattingFields: string[] = matchResult?.Formatting_Check?.missing_fields ?? [];
  const hasTechnicalSkillsFix = backendPenalties.some(
    (p) => p.category === "formatting" && p.target === "technical_skills"
  );
  const penalties: Penalty[] = missingFormattingFields.includes("technical_skills") && !hasTechnicalSkillsFix
    ? [
        ...backendPenalties,
        {
          suggestion_id: "suggest_add_technical_skills_section",
          category: "formatting",
          severity: "nice_to_have",
          fix_type: "manual",
          penalty: 0,
          message: "Your resume is missing a dedicated Technical Skills section — add one so ATS parsers and recruiters can find your skills.",
          target: "technical_skills",
        },
      ]
    : backendPenalties;

  // The Actionable Fixes screen keeps its empty state (it can be opened from the overview with nothing to fix).
  if (!penalties.length && !recommendations && layout !== "review") return null;

  const totalPenalty = Math.abs(matchResult?.Match_Penalties?.total_penalty ?? 0);

  const grouped: Record<string, Penalty[]> = {};
  for (const p of penalties) {
    if (!grouped[p.category]) grouped[p.category] = [];
    grouped[p.category].push(p);
  }

  const ORDER = ["technical_skills", "soft_skills", "capabilities", "star_pattern", "job_title"];
  const sortedCategories = [
    ...ORDER.filter(c => grouped[c]),
    ...Object.keys(grouped).filter(c => !ORDER.includes(c)),
  ];

  // Visible categories — a category's impact is its highest-severity
  // outstanding individual item (mirrors dominantSeverity inside
  // CategoryGroup), filtered to whichever tier the caller's own tab bar
  // currently has selected.
  const individualsByCategory = sortedCategories.map(cat => grouped[cat].filter(p => !p.is_bulk_parent));
  const visibleCategories = sortedCategories.filter((_cat, idx) => {
    const items = individualsByCategory[idx];
    if (items.length === 0) return false;
    if (!impactFilter || impactFilter === "all") return true;
    return IMPACT_META[dominantSeverity(items)]?.filter === impactFilter;
  });

  if (recommendations) {
    const tier = (p: Penalty) => p.severity === "critical" ? "high" : p.severity === "important" ? "medium" : "low";
    // Informational notes (no suggestion_id) aren't a recommendation — they'd
    // otherwise show up here as a fake row with "Not provided" impact.
    const individualRows = sortedCategories.flatMap(cat => grouped[cat].filter(p => !p.is_bulk_parent && isRealSuggestion(p)));
    const isAutomatic = (p: Penalty) =>
      p.category === "technical_skills" || p.category === "soft_skills" ||
      (!!onApplyFix && isPenaltyApplyable(p));
    const orderedRows = [...individualRows].sort((a, b) => Number(isAutomatic(b)) - Number(isAutomatic(a)));
    // Fixes the button would apply: automatic ones not applied yet. Manual rows (a phone number,
    // a degree) need the person's own input, so they are never counted or applied here.
    const pendingAutomatic = individualRows.filter(
      p => p.fix_type !== "manual" && isAutomatic(p) && !(appliedSuggestionIds ?? []).includes(p.suggestion_id),
    ).length;
    const filteredRows = orderedRows.filter(p => recommendationFilter === "all" || tier(p) === recommendationFilter);
    const indexes = new Map(filteredRows.map((p, index) => [p.suggestion_id, index + 1]));
    const gain = estimate && Math.round(estimate.to) > Math.round(estimate.from) ? estimate : null;
    const canApplyAll = !readOnly && !onOpenFixes && pendingAutomatic > 0;
    const pointsOf = (p: Penalty) => (Number.isFinite(p.penalty) ? Math.abs(p.penalty) : 0);
    // The overview is ranked by estimated effect; the working list keeps one-click fixes first.
    const listed = onOpenFixes ? [...filteredRows].sort((x, y) => pointsOf(y) - pointsOf(x)) : orderedRows;
    return <section className={recommendationStyles.panel} aria-labelledby="recommendations-title">
      <header className={recommendationStyles.header}><div><h2 id="recommendations-title">Recommendations</h2><p>{onOpenFixes ? "Ranked by estimated effect on your score. Each opens as a draft to review." : "Suggested fixes and their estimated effect on your score. Apply the ones that are true of you."}</p></div><div className={recommendationStyles.filter}><select aria-label="Filter recommendations" value={recommendationFilter} onChange={event => setRecommendationFilter(event.target.value as typeof recommendationFilter)}><option value="all">All Recommendations</option><option value="high">High Impact Fixes</option><option value="medium">Medium Impact Fixes</option><option value="low">Additional Suggestions</option></select><ChevronDown size={16} aria-hidden="true"/></div></header>
      {(gain || canApplyAll || (onOpenFixes && individualRows.length > 0)) && <div className={recommendationStyles.banner}>
        {gain
          ? <p>Applying fixes would give an estimated <strong>{Math.round(gain.from)}% → {Math.round(gain.to)}%</strong><small>Estimated, not guaranteed.</small></p>
          : <p>Review the fixes that are true of you, then download the updated resume.</p>}
        {onOpenFixes && individualRows.length > 0 && <button type="button" className={recommendationStyles.applyAll} onClick={() => onOpenFixes()}>Open Fixes</button>}
        {canApplyAll && <button type="button" className={recommendationStyles.applyAll} onClick={() => void applyAllFixes()} disabled={applyingAll} aria-busy={applyingAll}>{applyingAll ? "Applying fixes…" : `Apply all fixes (${pendingAutomatic})`}</button>}
      </div>}
      <div className={recommendationStyles.tableScroll}><table role="table" className={recommendationStyles.table}><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">#</th><th role="columnheader" scope="col">Recommendation</th><th role="columnheader" scope="col">Priority</th><th role="columnheader" scope="col" title="Estimated score points returned by the analysis">Est. Impact</th><th role="columnheader" scope="col">Action</th></tr></thead><tbody role="rowgroup">
        {onOpenFixes
          ? listed.map((p, index) => {
            const skill = p.category === "technical_skills" || p.category === "soft_skills";
            const applied = (appliedSuggestionIds ?? []).includes(p.suggestion_id);
            const title = fixTitle(p, skill);
            return <tr role="row" key={p.suggestion_id} data-applied={applied} data-overview>
              <td role="cell">{index + 1}</td>
              <td role="cell"><strong className={recommendationStyles.rowTitle}>{title}</strong>{suggestedImprovementText(p, skill)}</td>
              <td role="cell"><span className={recommendationStyles.priority} data-level={tier(p)}>{tier(p) === "high" ? "High" : tier(p) === "medium" ? "Medium" : "Low"}</span></td>
              <td role="cell" className={recommendationStyles.impact}>{applied ? "Applied" : pointsOf(p) ? `+${pointsOf(p)} pts` : "—"}</td>
              <td role="cell"><button type="button" className={recommendationStyles.open} onClick={() => onOpenFixes(p.suggestion_id)} aria-label={`Open fix: ${title}`}><ChevronRight aria-hidden="true"/></button></td>
            </tr>;
          })
          : orderedRows.map(p => <CategoryGroup key={p.suggestion_id} category={p.category} items={[p]} recommendationIndexes={indexes} applyAllRef={handle => { if (handle) groups.current.set(p.suggestion_id, handle); else groups.current.delete(p.suggestion_id); }} onAddSkill={onAddSkill} onRemoveSkill={onRemoveSkill} onApplyFix={onApplyFix} onRemoveFix={onRemoveFix} onOpenSection={onOpenSection} readOnly={readOnly} appliedSuggestionIds={appliedSuggestionIds} bulkAppliedSuggestionIds={bulkAppliedSuggestionIds} onBulkApplied={onBulkApplied} onSuggestionApplied={onSuggestionApplied}/>)}
      </tbody></table>{filteredRows.length === 0 && <p className={recommendationStyles.empty} role="status">{individualRows.length ? "No recommendations at this priority." : "No recommendations were returned for this analysis."}</p>}</div>
    </section>;
  }

  if (layout === "review") {
    // This screen shows only real fixes (its rows skip informational notes), so a category with only
    // notes has no card, and the impact tabs read the fixes alone, like getFixImpactCounts' counts.
    const reviewCategories = sortedCategories.filter(cat => {
      const items = grouped[cat].filter(p => !p.is_bulk_parent && isRealSuggestion(p));
      if (items.length === 0) return false;
      if (!impactFilter || impactFilter === "all") return true;
      return IMPACT_META[dominantSeverity(items)]?.filter === impactFilter;
    });
    // Fixes "Apply all" would apply: automatic ones not applied yet (manual rows need the person's own input).
    const applied = new Set(appliedSuggestionIds ?? []);
    const pendingAutomatic = reviewCategories.flatMap(cat => grouped[cat]).filter(p =>
      !p.is_bulk_parent && isRealSuggestion(p) && p.fix_type !== "manual" && !applied.has(p.suggestion_id) &&
      (p.category === "technical_skills" || p.category === "soft_skills" || (!!onApplyFix && isPenaltyApplyable(p)))).length;
    // A fix opened from its recommendation row: its category starts expanded instead of the first one.
    const focusCategory = focusSuggestionId ? reviewCategories.find(cat => grouped[cat].some(p => p.suggestion_id === focusSuggestionId)) : undefined;
    return (
      <section aria-label="Actionable resume fixes">
        {!readOnly && pendingAutomatic > 0 && (
          <div className={fixStyles.toolbar}>
            <p><strong>{pendingAutomatic} {pendingAutomatic === 1 ? "fix" : "fixes"} can be applied in one step.</strong><span>Fixes that need a number from you are asked for one at a time. You can undo any of them.</span></p>
            <button type="button" className={fixStyles.applyAll} onClick={() => void applyAllFixes()} disabled={applyingAll} aria-busy={applyingAll}>
              {applyingAll ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {applyingAll ? "Applying fixes…" : `Apply all fixes (${pendingAutomatic})`}
            </button>
          </div>
        )}
        <div className={fixStyles.list}>
          {reviewCategories.map((cat, idx) => (
            <CategoryGroup
              key={cat}
              review
              applyAllRef={(handle) => { if (handle) groups.current.set(cat, handle); else groups.current.delete(cat); }}
              category={cat}
              items={grouped[cat]}
              defaultOpen={focusCategory ? cat === focusCategory : idx === 0}
              focusSuggestionId={focusSuggestionId}
              onAddSkill={onAddSkill}
              onRemoveSkill={onRemoveSkill}
              onApplyFix={onApplyFix}
              onRemoveFix={onRemoveFix}
              onOpenSection={onOpenSection}
              readOnly={readOnly}
              appliedSuggestionIds={appliedSuggestionIds}
              bulkAppliedSuggestionIds={bulkAppliedSuggestionIds}
              onBulkApplied={onBulkApplied}
              onSuggestionApplied={onSuggestionApplied}
            />
          ))}
          {reviewCategories.length === 0 && <p className={fixStyles.empty} role="status">No fixes at this impact level.</p>}
        </div>
      </section>
    );
  }

  return (
    <section data-compact={compact} className="space-y-4" aria-label="Actionable resume fixes">
      {/* Header */}
      {!compact && <div className="flex items-center justify-between px-1">
        <div>
          <h3 className="flex items-center gap-1.5 text-h3 text-[#111827]">
            <Sparkles className="h-4 w-4 text-[#2557A7]" aria-hidden="true" /> Actionable fixes
          </h3>
          <p className="mt-[5px] text-body-sm text-[#64748B]">Apply the highest-impact changes directly to your resume.</p>
        </div>
        <span className="rounded-full bg-[#DCFCE7] px-[11px] py-[3px] text-[12px] font-bold leading-[1.5] text-[#166534]">
          Recover up to +{totalPenalty.toFixed(1)} pts
        </span>
      </div>}

      <div className="space-y-[9px]">
        {visibleCategories.map((cat, idx) => (
          <CategoryGroup
            key={cat}
            applyAllRef={(handle) => { if (handle) groups.current.set(cat, handle); else groups.current.delete(cat); }}
            compact={compact}
            expandAll={expandAll}
            sectionScore={(() => {
              const keys: Record<string, string> = {technical_skills: "Technical_Skills_Check", soft_skills: "Soft_Skills_Check", experience: "Experience_Check", education: "Education_Check", certifications: "Certifications_Check", capabilities: "Capabilities_Check", summary: "Summary_Check", job_title: "Job_Title_Check", requirements: "Requirements_Check", star_pattern: "STAR_Pattern_Check", formatting: "Formatting_Check"};
              const section = matchResult?.[keys[cat]] ?? matchResult?.[cat === "technical_skills" ? "Technical_Skills" : cat === "soft_skills" ? "Soft_Skills" : ""];
              return section?.execution_failed ? null : resultScore(section?.match_score);
            })()}
            category={cat}
            items={grouped[cat]}
            defaultOpen={idx === 0}
            onAddSkill={onAddSkill}
            onRemoveSkill={onRemoveSkill}
            onApplyFix={onApplyFix}
            onRemoveFix={onRemoveFix}
            onOpenSection={onOpenSection}
            readOnly={readOnly}
            appliedSuggestionIds={appliedSuggestionIds}
            bulkAppliedSuggestionIds={bulkAppliedSuggestionIds}
            onBulkApplied={onBulkApplied}
            onSuggestionApplied={onSuggestionApplied}
          />
        ))}
        {visibleCategories.length === 0 && (
          <p className="px-1 py-6 text-center text-body-sm text-[#64748B]">No suggestions at this impact level.</p>
        )}
      </div>
    </section>
  );
}
