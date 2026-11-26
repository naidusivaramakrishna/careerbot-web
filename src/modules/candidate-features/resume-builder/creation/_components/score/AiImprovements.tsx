"use client";

import React, { useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ChevronRight, ChevronUp, Loader2, Pencil, Zap } from "lucide-react";
import {
  applyBuilderScoreFix,
  type ApplyBuilderScoreFixResponse,
  type BuilderScoreBulkSuggestion,
  type BuilderScoreSuggestion,
} from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { formatPoints } from "../../_utils/enhancedScore";
import { getScoreSectionAction } from "../../_utils/scoreSectionRouting";

// The AI names its sections like this; the editor and the breakdown call them by these labels.
const SECTION_TITLES: Record<string, string> = {
  Contact: "Contact Information",
  Summary: "Professional Summary",
  Experience: "Work Experience",
};
const sectionTitle = (section: string | null | undefined): string => {
  const name = (section ?? "").trim();
  return SECTION_TITLES[name] ?? (name || "General");
};

/** "skills_evidence_gap_0" -> "Skills evidence gap": only used when the AI gave no text for a fix. */
export function humanizeFixId(id: string): string {
  const words = id.replace(/_\d+$/, "").split(/[_\s]+/).filter(Boolean).join(" ");
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Suggested improvement";
}

/** What a card says it is about: the AI's reason, else that a change is proposed (shown below), else the fix's name. */
export function fixTitle(item: BuilderScoreSuggestion): string {
  const reason = item.reason?.trim() || item.messages?.find((message) => message.trim());
  if (reason) return reason;
  if (item.after_example) return "Suggested improvement";
  return humanizeFixId(item.suggestion_id);
}

const REASON_TEXT: Record<string, string> = {
  unknown_suggestion: "That suggestion is no longer available. Reload the suggestions.",
  manual_edit_required: "This fix needs you to make the change yourself. Use Fix to open the editor.",
  no_fix_available: "This item only explains your score; there is nothing to apply.",
  account_email: "The email belongs to your account and cannot be changed here.",
  not_applied: "This fix could not be applied.",
  cannot_save: "This fix cannot be saved yet.",
  not_saved: "The change was not kept when the resume was saved.",
  preview_only: "This fix did not change your resume.",
};

/** Why an apply did not change the resume, in a sentence for the user. */
export function applyFailureMessage(result: ApplyBuilderScoreFixResponse): string {
  const said = result.correction_applied?.trim();
  if (said && !result.was_applied) return said;
  return REASON_TEXT[result.reason ?? ""] ?? (said || "This fix could not be applied.");
}

type RequestFailure = { response?: { status?: number; data?: { detail?: { message?: string } | string; message?: string } }; message?: string };
/** The message of a failed request (the backend names what to do: recalculate, retry, which field is invalid). */
export function requestFailureMessage(error: unknown): string {
  const failure = error as RequestFailure;
  const detail = failure.response?.data?.detail;
  const text = typeof detail === "string" ? detail : detail?.message ?? failure.response?.data?.message;
  return text || failure.message || "Could not apply the fix. Please try again.";
}

/** The resume really changed (the server saved something), not just a preview of points. */
export const changedTheResume = (result: ApplyBuilderScoreFixResponse): boolean =>
  result.was_applied === true && (result.resume_changed_fields?.length ?? 0) > 0;

const positive = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

interface AppliedFix {
  item: BuilderScoreSuggestion;
  points: number;
}

const normalizeText = (value: string | null | undefined): string => (value ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Which fix a card is. An id alone is not enough: the scorer numbers per-item ids by position (`skills_evidence_gap_0`
 * is the first skill still unproven), so once that skill is fixed the next one comes back under the same id. The
 * fix is the id plus the text it is about (`before_example`, else the reason), so a NEW problem that reuses an id
 * is not hidden behind the green card of the one that was applied.
 */
export const fixKey = (item: BuilderScoreSuggestion): string =>
  `${item.suggestion_id}|${normalizeText(item.before_example) || normalizeText(item.reason)}`;

const fixButtonClass = "inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#2557a7] px-4 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#1a4585] disabled:cursor-not-allowed disabled:opacity-60";

function PendingBadge({ count }: { count: number }) {
  return (
    <span
      role="img"
      aria-label={`${count} ${count === 1 ? "suggestion" : "suggestions"} pending`}
      className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold leading-none text-white"
    >
      {count}
    </span>
  );
}

function PointsChip({ points, applied = false }: { points: number; applied?: boolean }) {
  if (!(points > 0)) return null;
  return applied ? (
    <span data-testid="applied-points" className="rounded-full bg-emerald-200 px-1.5 py-px text-[10px] font-bold text-emerald-900">
      +{formatPoints(points)} pts
    </span>
  ) : (
    <span
      data-testid="pending-points"
      title="Estimated score gain. The score above shows the exact change once it is recalculated."
      className="rounded-full bg-[#eaf2fe] px-2 py-0.5 text-[11px] font-semibold text-[#1d4fa8]"
    >
      +{formatPoints(points)} pts
    </span>
  );
}

function BeforeAfter({ item }: { item: BuilderScoreSuggestion }) {
  if (!item.before_example && !item.after_example) return null;
  return (
    <div className="mt-3 flex flex-col gap-2 text-[13px] leading-snug">
      {item.before_example && (
        <div className="rounded-lg border border-[#dde5f1] bg-[#f3f6fb] px-3 py-2">
          <p className="text-[12px] font-semibold text-gray-500">Before</p>
          <p className="mt-0.5 text-gray-600 line-through decoration-gray-400">{item.before_example}</p>
        </div>
      )}
      {item.after_example && (
        <div className="rounded-lg border border-[#c8ecd6] bg-[#e6f7ec] px-3 py-2">
          <p className="text-[12px] font-semibold text-[#17803d]">After</p>
          <p className="mt-0.5 text-gray-900">{item.after_example}</p>
        </div>
      )}
    </div>
  );
}

interface Props {
  resumeId: string;
  suggestions: BuilderScoreSuggestion[];
  bulkSuggestions?: BuilderScoreBulkSuggestion[];
  /** Opens the editor on a section (the manual Fix). */
  onFixNow?: (section: string, entryIndex?: number) => void;
  /** After a fix changed the resume on the server: the caller reloads the resume and recalculates the score. */
  onApplied: (result: ApplyBuilderScoreFixResponse) => void | Promise<void>;
}

/**
 * The AI's improvements for a builder resume: one card per fix with the points it recovers, grouped by section.
 * An automatic fix is applied here (the server writes it into the resume); a manual one opens the editor; an item
 * that only explains the score says so. "Apply all" offers apply every automatic fix they cover at once.
 */
export default function AiImprovementGroups({ resumeId, suggestions, bulkSuggestions = [], onFixNow, onApplied }: Props) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [applied, setApplied] = useState<Record<string, AppliedFix>>({});
  // An "Apply all" offer is finished for the fixes it listed: a later offer under the same id (after the score was recalculated
  // the AI returned new fixes) lists other fix ids and must be offered again.
  const [doneBulk, setDoneBulk] = useState<Record<string, boolean>>({});
  const bulkKey = (offer: BuilderScoreBulkSuggestion) => `${offer.suggestion_id}|${(offer.fix_ids ?? []).join(",")}`;
  const [problems, setProblems] = useState<Record<string, string>>({});
  // Where each section was first seen, so a section keeps its place (and its open state) when its last fix is
  // applied or the refreshed list no longer has it.
  const sectionOrder = useRef<string[]>([]);

  const setProblem = (id: string, text: string | null) =>
    setProblems((current) => {
      const next = { ...current };
      if (text) next[id] = text; else delete next[id];
      return next;
    });

  const markApplied = (items: BuilderScoreSuggestion[], pointsFor: (item: BuilderScoreSuggestion) => number) =>
    setApplied((current) => {
      const next = { ...current };
      for (const item of items) next[fixKey(item)] = { item, points: pointsFor(item) };
      return next;
    });

  const applyOne = async (item: BuilderScoreSuggestion) => {
    setBusy(item.suggestion_id);
    setProblem(item.suggestion_id, null);
    try {
      const result = await applyBuilderScoreFix(resumeId, { suggestion_id: item.suggestion_id, fix_type: "auto" });
      if (changedTheResume(result)) {
        markApplied([item], () => positive(result.score_diff?.delta) || positive(item.penalty_pts));
        toast.success("Fix applied. Your score will update shortly.");
        await onApplied(result);
      } else {
        setProblem(item.suggestion_id, applyFailureMessage(result));
      }
    } catch (error) {
      setProblem(item.suggestion_id, requestFailureMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const applyBulk = async (offer: BuilderScoreBulkSuggestion) => {
    setBusy(offer.suggestion_id);
    setProblem(offer.suggestion_id, null);
    try {
      const result = await applyBuilderScoreFix(resumeId, { suggestion_id: offer.suggestion_id, fix_type: "auto" });
      if (changedTheResume(result)) {
        const report = result.apply_all;
        // Without `applied_ids`, every offered fix counts as applied EXCEPT the ones the server says failed or are still
        // remaining: marking those green would take them off the pending list with no way to retry.
        const isPartial = result.reason === "partial" || report?.outcome === "partial";
        const notApplied = new Set([...(report?.failed ?? []).map((entry) => entry.id), ...(report?.remaining_ids ?? [])]);
        // A partial result that lists what WAS applied: every other offered fix was not, whether or not it is listed.
        if (isPartial && report?.applied_ids?.length) {
          const applied = new Set(report.applied_ids);
          for (const id of offer.fix_ids ?? []) if (!applied.has(id)) notApplied.add(id);
        }
        // A partial result that lists nothing (no applied, failed or remaining ids; all optional) does not say WHICH
        // fixes landed. Marking every offered fix green would take the unapplied ones off the list with no retry, so
        // none is marked and the offer stays open; the refreshed list (onApplied) shows what is still pending.
        const unlistedPartial = isPartial && !report?.applied_ids?.length && notApplied.size === 0;
        const done = new Set(
          unlistedPartial
            ? []
            : report?.applied_ids?.length ? report.applied_ids : (offer.fix_ids ?? []).filter((id) => !notApplied.has(id)),
        );
        markApplied(suggestions.filter((item) => done.has(item.suggestion_id)), (item) => positive(item.penalty_pts));
        if (!unlistedPartial) setDoneBulk((current) => ({ ...current, [bulkKey(offer)]: true }));
        // Not applied = failed OR still remaining (an id can be in both lists; a remaining one is as open as a failed one).
        const failed = [...notApplied].filter((id) => !done.has(id)).length;
        if (failed > 0) {
          toast.success(`${done.size} of ${done.size + failed} fixes applied. The rest need your input.`);
          setProblem(offer.suggestion_id, `${failed} fix${failed === 1 ? "" : "es"} could not be applied and still need your input.`);
        } else if (isPartial) {
          // Partial with no count of what is left: never "0 fixes could not be applied".
          toast.success("Some fixes were applied. The rest need your input.");
          setProblem(offer.suggestion_id, "Some fixes still need your input.");
        } else {
          toast.success("Fixes applied. Your score will update shortly.");
        }
        await onApplied(result);
      } else {
        setProblem(offer.suggestion_id, applyFailureMessage(result));
      }
    } catch (error) {
      setProblem(offer.suggestion_id, requestFailureMessage(error));
    } finally {
      setBusy(null);
    }
  };

  // Sections in the order of their most urgent fix (the list arrives most urgent first); a fix applied here stays in
  // its section as a green card even once the refreshed list no longer has it.
  const groups: Array<{ section: string; pending: BuilderScoreSuggestion[]; done: AppliedFix[] }> = [];
  const groupFor = (section: string) => {
    let group = groups.find((entry) => entry.section === section);
    if (!group) {
      group = { section, pending: [], done: [] };
      groups.push(group);
    }
    if (!sectionOrder.current.includes(section)) sectionOrder.current.push(section);
    return group;
  };
  for (const item of suggestions) {
    const group = groupFor(sectionTitle(item.section));
    if (!applied[fixKey(item)]) group.pending.push(item);
  }
  for (const entry of Object.values(applied)) groupFor(sectionTitle(entry.item.section)).done.push(entry);
  groups.sort((a, b) => sectionOrder.current.indexOf(a.section) - sectionOrder.current.indexOf(b.section));

  // An id the page has fixed: every card the list still has under it is an applied one, or it is gone from the list
  // and was applied before.
  const isDone = (id: string): boolean => {
    const current = suggestions.filter((item) => item.suggestion_id === id);
    if (current.length) return current.every((item) => Boolean(applied[fixKey(item)]));
    return Object.values(applied).some((entry) => entry.item.suggestion_id === id);
  };

  const bulkFor = (title: string) => bulkSuggestions.find(
    (offer) => offer.suggestion_id !== "apply_all_fixes" && sectionTitle(offer.section) === title,
  );
  const allOffer = bulkSuggestions.find((offer) => offer.suggestion_id === "apply_all_fixes");
  const offerIsOpen = (offer: BuilderScoreBulkSuggestion | undefined): offer is BuilderScoreBulkSuggestion =>
    Boolean(offer) && !doneBulk[bulkKey(offer!)] && (offer!.fix_ids ?? []).some((id) => !isDone(id));

  const renderOffer = (offer: BuilderScoreBulkSuggestion, label: string) => (
    <div key={offer.suggestion_id} className="rounded-lg border border-[#d6e4fb] bg-[#f4f8ff] p-3">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-gray-900">{label}</p>
        <PointsChip points={positive(offer.penalty_pts)} />
        <button
          type="button"
          aria-label={`Apply all: ${label}`}
          onClick={() => void applyBulk(offer)}
          disabled={busy !== null}
          className={fixButtonClass}
        >
          {busy === offer.suggestion_id ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
          {busy === offer.suggestion_id ? "Applying..." : "Apply all"}
        </button>
      </div>
      {problems[offer.suggestion_id] && <p role="alert" className="mt-2 text-[12px] leading-snug text-amber-800">{problems[offer.suggestion_id]}</p>}
    </div>
  );

  return (
    <div className="mt-3 flex flex-col gap-2">
      {offerIsOpen(allOffer) && renderOffer(allOffer, `Apply all ${(allOffer.fix_ids ?? []).filter((id) => !isDone(id)).length} automatic fixes`)}
      {allOffer && doneBulk[bulkKey(allOffer)] && problems[allOffer.suggestion_id] && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-800">{problems[allOffer.suggestion_id]}</p>
      )}

      {groups.map(({ section, pending, done }) => {
        const isOpen = expanded[section] ?? sectionOrder.current.indexOf(section) === 0;
        const sectionOffer = bulkFor(section);
        return (
          <section key={section} className="border-b border-[#eef1f6] pb-1 last:border-b-0">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setExpanded((current) => ({ ...current, [section]: !isOpen }))}
              className="flex w-full items-center gap-2 rounded-md py-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2557A7]"
            >
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-gray-900">{section}</span>
              {pending.length > 0
                ? <PendingBadge count={pending.length} />
                : <CheckCircle2 size={20} className="shrink-0 text-emerald-600" aria-label="All suggestions addressed" />}
              {isOpen
                ? <ChevronUp size={16} className="shrink-0 text-[#1d4fa8]" aria-hidden="true" />
                : <ChevronRight size={16} className="shrink-0 text-gray-800" aria-hidden="true" />}
            </button>
            {isOpen ? (
              <div className="flex flex-col gap-3 pb-2">
                {offerIsOpen(sectionOffer) && pending.length > 1 && renderOffer(sectionOffer, `Apply all ${section} fixes`)}

                {done.map(({ item, points }) => {
                  const route = getScoreSectionAction(item.section ?? "", fixTitle(item));
                  return (
                    <div key={`done-${fixKey(item)}`} className="overflow-hidden rounded-lg border border-[#cdeedb] bg-white">
                      <div className="flex items-center justify-between gap-3 bg-[#dff7e6] px-4 py-2.5 text-[13px] font-semibold text-[#17803d]">
                        <span className="min-w-0">Fix applied — your resume content has been updated.</span>
                        {onFixNow && route ? (
                          <button type="button" onClick={() => onFixNow(route.editorSection, route.entryIndex)} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-[#1d4fa8] transition hover:underline">
                            <Pencil size={12} />Edit
                          </button>
                        ) : null}
                      </div>
                      <div className="px-4 py-3">
                        <p className="text-[13px] font-semibold leading-snug text-gray-900">{fixTitle(item)}</p>
                        <BeforeAfter item={item} />
                        <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-emerald-700">
                          Fixed via Auto Fix
                          <PointsChip points={points} applied />
                        </p>
                      </div>
                    </div>
                  );
                })}

                {pending.map((item) => {
                  const id = item.suggestion_id;
                  const isAuto = item.fix_type === "auto";
                  const isManual = item.fix_type === "manual";
                  const route = getScoreSectionAction(item.section ?? "", fixTitle(item));
                  const isBusy = busy === id;
                  return (
                    <div key={id} id={`ats-fix-${id}`} className="rounded-xl border border-[#e3e9f2] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                      <p className="text-[13px] font-medium leading-snug text-gray-900">{fixTitle(item)}</p>
                      <BeforeAfter item={item} />
                      <div className="mt-3 flex items-center justify-end gap-2">
                        <span className="mr-auto"><PointsChip points={positive(item.penalty_pts)} /></span>
                        {isAuto ? (
                          <button type="button" aria-label={`Apply fix: ${fixTitle(item)}`} onClick={() => void applyOne(item)} disabled={busy !== null} className={fixButtonClass}>
                            {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />}
                            {isBusy ? "Applying..." : "Apply fix"}
                          </button>
                        ) : isManual && onFixNow && route ? (
                          <button type="button" aria-label={`Manually fix: ${fixTitle(item)}`} onClick={() => onFixNow(route.editorSection, route.entryIndex)} className={fixButtonClass}>
                            <Pencil size={13} />Fix
                          </button>
                        ) : (
                          <span className="text-[12px] font-medium text-[#64748B]">Review only</span>
                        )}
                      </div>
                      {problems[id] && <p role="alert" className="mt-2 text-[12px] leading-snug text-amber-800">{problems[id]}</p>}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
