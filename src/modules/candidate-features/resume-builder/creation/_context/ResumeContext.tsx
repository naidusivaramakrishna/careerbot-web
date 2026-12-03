"use client";
import React, { createContext, useContext, useState, ReactNode, useEffect, useMemo, useRef } from "react";
import { withCustomFieldIds } from "../_utils/customFieldIds";
import { getResumeById } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { httpClient } from "@/modules/foundation/http/doors/http";
import { isResumeRegion, type ResumeRegion } from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import { withResumeTypeScale } from "../_utils/typography";
import { getEnhancedResume, applyFix, deleteFix, addSkillToEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { regionForOpenedResume } from "@/modules/candidate-features/resume-core/doors/regionSync";
import { fillMetricBlank, fillMetricBlanks } from "../_utils/metricBlank";
import { claimSectionOrderSeed, peekEffectiveSectionOrder, peekHiddenSections, peekRemovedSections, saveSectionOrder, sectionDataFingerprint, setSectionRemoved } from "../_lib/sectionOrderStorage";
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";
import { safeSetItem } from "../_utils/safeStorage";
import type { ATSScore, ATSSectionScore, ATSSectionDeduction, AtsDisplay, EnhancedSuggestion, EnhanceResumeResponse } from "@/modules/candidate-features/resume-core/doors/apiTypes";
import { mapParserOutputToBuilderData } from "@/modules/candidate-features/resume-core/doors/resumeMappers";
import { normalizeEducationForBuilder } from "@/modules/candidate-features/profile/doors/educationPersistence";
import { toast } from "sonner";
import { countryCodes } from "../_utils/sectionsConfig";
import { isPositionalEntryCard, isRejudgedBulletCard, isCardSettledByResume, sectionsResolvedBySave } from "../_utils/suggestionSection";
import { isRenumberedIssue, isSameIssue, newlyOfferedSuggestions } from "../_utils/suggestionIdentity";
import { resolutionFromLedger } from "../_utils/fixResolution";
import { getEnhancedCurrentScore } from "../_utils/enhancedScore";

/** Accept both the documented `message` field and the AI service's
 * `after_example` wording. Older enhancer records contain the latter only. */
function normalizeEnhancedSuggestions(value: unknown): EnhancedSuggestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): EnhancedSuggestion[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === "string" ? raw.id : "";
    const section = typeof raw.section === "string" ? raw.section : "";
    const message = [raw.message, raw.after_example, raw.suggestion, raw.description]
      .find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0)
      ?.trim();
    if (!id || !section || !message) return [];
    const rawFixType = typeof raw.fix_type === "string" ? raw.fix_type.trim().toLowerCase() : "";
    const fix_type = ["auto", "auto_fix", "autofix", "automatic"].includes(rawFixType)
      ? "auto"
      : rawFixType === "info"
        ? "info"
        : "manual";
    const ui_action = typeof raw.ui_action === "string" ? raw.ui_action : undefined;
    // What the fix changed (kept so a completed card can show before -> after)
    const detail = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
    const beforeExample = detail(raw.before_example);
    const afterExample = detail(raw.after_example);
    const reason = detail(raw.reason);
    return [{
      id,
      section,
      message,
      fix_type,
      ...(ui_action ? { ui_action } : {}),
      ...(beforeExample ? { before_example: beforeExample } : {}),
      ...(afterExample ? { after_example: afterExample } : {}),
      ...(reason ? { reason } : {}),
    }];
  });
}

/**
 * Cards for the fixes the scan applied for the user (mode "auto"). The server's applied-fix list says
 * which ones, and carries the suggestion each came from, so the editor shows them as completed cards with
 * Undo even though this browser never saw them pending.
 */
export function autoFixedCardsFromLedger(ledger: unknown): EnhancedSuggestion[] {
  if (!Array.isArray(ledger)) return [];
  return ledger.flatMap((item): EnhancedSuggestion[] => {
    const entry = item && typeof item === "object" ? item as Record<string, unknown> : null;
    if (!entry || entry.auto !== true || !entry.suggestion || typeof entry.suggestion !== "object") return [];
    const [card] = normalizeEnhancedSuggestions([entry.suggestion]);
    return card ? [{ ...card, status: "fixed" as const, undoAvailable: entry.undo_available !== false }] : [];
  });
}

/** Adds the cards `previous` does not hold yet, ahead of it (they were applied first). */
function withAutoFixedCards(previous: EnhancedSuggestion[], cards: EnhancedSuggestion[]): EnhancedSuggestion[] {
  const missing = cards.filter(card => !previous.some(existing => existing.id === card.id));
  return missing.length > 0 ? [...missing, ...previous] : previous;
}

/**
 * The ATS service exposes its active findings in more than one valid shape.
 * A full rescan commonly puts manual recommendations in
 * `ats_display.action_items`, while apply responses can use
 * `sections[].deductions`. Convert both to the suggestion-card contract used
 * by Score Breakdown so no active manual work is lost during a refresh.
 */
function suggestionsFromAtsDisplay(value: unknown): EnhancedSuggestion[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const display = value as Record<string, unknown>;
  const candidates: unknown[] = [];

  const actionItems = display.action_items;
  if (actionItems && typeof actionItems === "object" && !Array.isArray(actionItems)) {
    for (const [section, items] of Object.entries(actionItems as Record<string, unknown>)) {
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (!item || typeof item !== "object" || Array.isArray(item)) continue;
        const raw = item as Record<string, unknown>;
        candidates.push({
          ...raw,
          section: typeof raw.section === "string" && raw.section.trim() ? raw.section : section,
        });
      }
    }
  }

  if (Array.isArray(display.sections)) {
    for (const sectionValue of display.sections) {
      if (!sectionValue || typeof sectionValue !== "object" || Array.isArray(sectionValue)) continue;
      const section = sectionValue as Record<string, unknown>;
      const sectionName = typeof section.name === "string"
        ? section.name
        : typeof section.section === "string"
          ? section.section
          : "";
      if (!sectionName || !Array.isArray(section.deductions)) continue;
      for (const deduction of section.deductions) {
        if (!deduction || typeof deduction !== "object" || Array.isArray(deduction)) continue;
        const raw = deduction as Record<string, unknown>;
        candidates.push({
          ...raw,
          section: typeof raw.section === "string" && raw.section.trim() ? raw.section : sectionName,
        });
      }
    }
  }

  return normalizeEnhancedSuggestions(candidates);
}

/**
 * Legacy fallback: older ATS payloads only expose findings as
 * `section_breakdown[section].deductions`. Used only when no newer source
 * (suggestions list or ats_display) produced any card.
 */
function suggestionsFromSectionBreakdown(score: unknown): EnhancedSuggestion[] {
  if (!score || typeof score !== "object" || Array.isArray(score)) return [];
  const breakdown = (score as { section_breakdown?: unknown }).section_breakdown;
  if (!breakdown || typeof breakdown !== "object" || Array.isArray(breakdown)) return [];
  const candidates: unknown[] = [];
  for (const [section, value] of Object.entries(breakdown as Record<string, unknown>)) {
    const deductions = (value as { deductions?: unknown } | null)?.deductions;
    if (!Array.isArray(deductions)) continue;
    for (const deduction of deductions) {
      if (!deduction || typeof deduction !== "object" || Array.isArray(deduction)) continue;
      const raw = deduction as Record<string, unknown>;
      candidates.push({
        ...raw,
        section: typeof raw.section === "string" && raw.section.trim() ? raw.section : section,
      });
    }
  }
  return normalizeEnhancedSuggestions(candidates);
}

/** Merge all returned finding sources, retaining each server ID once. */
function mergeEnhancedSuggestions(...sources: unknown[]): EnhancedSuggestion[] {
  const merged: EnhancedSuggestion[] = [];
  const seenIds = new Set<string>();
  for (const source of sources) {
    const normalized = Array.isArray(source)
      ? normalizeEnhancedSuggestions(source)
      : suggestionsFromAtsDisplay(source);
    for (const suggestion of normalized) {
      if (seenIds.has(suggestion.id)) continue;
      seenIds.add(suggestion.id);
      merged.push(suggestion);
    }
  }
  return merged;
}

function hasAtsDisplaySuggestions(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const display = value as Record<string, unknown>;
  if (display.action_items && typeof display.action_items === "object" && !Array.isArray(display.action_items)) {
    if (Object.values(display.action_items as Record<string, unknown>).some(Array.isArray)) return true;
  }
  return Array.isArray(display.sections) && display.sections.some((section) =>
    !!section && typeof section === "object" && !Array.isArray(section)
      && Array.isArray((section as Record<string, unknown>).deductions),
  );
}
/**
 * The card an Undo of `suggestionId` reverts: a FIXED card of that id (a reused id can also have a pending card, see
 * isSameIssue). `clicked` is the card whose Undo the user pressed: when given, only a fixed card of the same issue
 * matches, so a second finished fix under the same id stays green.
 */
function isUndoneCard(suggestion: EnhancedSuggestion, suggestionId: string, clicked?: EnhancedSuggestion): boolean {
  return suggestion.id === suggestionId && suggestion.status === "fixed" && (!clicked || isSameIssue(suggestion, clicked));
}

/**
 * The clicked card when the list still shows it as a fixed card of the id. A sync during the request can reword the
 * card the user clicked: then the Undo falls back to the id's fixed card (undefined = every fixed card of the id) only
 * when the id has exactly one. With two or more, which one the server undid is unknown, so the clicked card is kept as
 * the target, it matches none of them, and none is touched (the next scan settles the list).
 */
export function undoTargetIn(
  previous: EnhancedSuggestion[],
  suggestionId: string,
  clicked?: EnhancedSuggestion,
): EnhancedSuggestion | undefined {
  if (!clicked || previous.some(suggestion => isUndoneCard(suggestion, suggestionId, clicked))) return clicked;
  return previous.filter(suggestion => isUndoneCard(suggestion, suggestionId)).length === 1 ? undefined : clicked;
}

/**
 * An Undo whose reply carries no suggestion list: the undone (fixed) card is open again. When the page already shows a
 * pending card under the same id, the undone card is dropped rather than shown as a second pending card of that id:
 * the server now uses the id for that pending problem, so a Fix on a second card of the id would apply that problem,
 * not the undone one (the next scan offers the undone problem again under its own id).
 */
export function reopenUndoneCard(
  previous: EnhancedSuggestion[],
  suggestionId: string,
  clicked?: EnhancedSuggestion,
): EnhancedSuggestion[] {
  const pendingAlready = previous.some(suggestion => suggestion.id === suggestionId && suggestion.status !== "fixed");
  const target = undoTargetIn(previous, suggestionId, clicked);
  return previous.flatMap(suggestion => {
    if (!isUndoneCard(suggestion, suggestionId, target)) return [suggestion];
    return pendingAlready ? [] : [{ ...suggestion, status: "pending" as const, undoAvailable: undefined }];
  });
}

/** Keep completed cards visible until the user explicitly undoes that fix.
 * A delayed/stale server response may still contain an old suggestion ID; it
 * must never turn a green card back into a pending card or make it disappear. */
export function reconcileServerSuggestions(
  previous: EnhancedSuggestion[],
  serverSuggestions: EnhancedSuggestion[],
  appliedFixes?: Map<string, boolean>,
  hasAppliedFixLedger = false,
  _preservePreviouslyFixed = false,
  // A locally-pending card missing from `serverSuggestions` is kept by
  // default (see the loop below) because most callers here are PARTIAL
  // responses (an apply/delete-fix reply often only echoes the one item
  // that was touched) -- an omission there is not evidence the card was
  // resolved. Only set this true for a genuinely full, authoritative
  // snapshot (the enhancer GET's own suggestions list on load, not an
  // apply_fix/delete_fix response): there, a pending card the server no
  // longer lists really has been resolved, and keeping it forever (even
  // across reloads, since pending cards are persisted to localStorage) is
  // the P2 bug this flag fixes.
  dropMissingPending = false,
  // Suggestion `section` values just saved by the editor (see
  // EnhancedScoreSyncOptions.resolvedSuggestionSections). A pending card in
  // one of these sections missing from `serverSuggestions` is evidence it
  // was resolved by that save -- even though this response is otherwise
  // PARTIAL (dropMissingPending is false) -- so it becomes a green fixed
  // card instead of staying pending or being dropped.
  resolvedSections: Set<string> = new Set(),
  // The suggestion an explicit delete_fix (Undo) snapshot just reopened. Only
  // this card may go from fixed back to pending when the server re-lists it;
  // any other re-listed card is a stale apply response and stays green.
  reopenedSuggestionId?: string,
  // True only for the initial load, when the server sent its applied-fix ledger.
  // A card this browser kept as fixed (localStorage) that the ledger does not list
  // and the server lists as pending (or, if Undo-able, no longer lists) was fixed
  // against a saved record that has since been replaced (a fresh scan of the
  // original file, a stale record recomputed): it is not fixed any more. Never set for apply/delete responses, where the
  // "stay green" rule protects a card from an older pending list racing the apply.
  reopenUnbackedFixed = false,
  // Proof from the saved resume that a card is done. Needed for the section-save rule below only for
  // cards whose id is a position or a model verdict (see isPositionalEntryCard: certificates, education,
  // projects, internships, experience): for those a missing card is not proof, so without this a missing
  // one stays pending.
  isSettledBySave?: (suggestion: EnhancedSuggestion) => boolean,
  // The `section` of the card an explicit Undo just reverted. The server restores that whole section to the state
  // it had before the fix, so a pending card of the SAME section that the restored list no longer offers belongs to
  // the undone fix (adding a certificate offered its issuer and year cards; undoing it must take them away). The
  // other sections keep the partial-response rule: an omission there proves nothing.
  undoneSection?: string,
): EnhancedSuggestion[] {
  // A suggestion the server list itself already marks "fixed" (see
  // resolveRemovedSkillDeductions) must stay fixed here too -- forcing every
  // entry to "pending" unconditionally discarded that status the moment this
  // same suggestion went through `retained` on a LATER sync (e.g. fixing a
  // second, unrelated skill), reverting an already-fixed card back to
  // pending and also preventing a newly-fixed one from ever showing fixed at
  // all, since both paths route through this map either way. A real backend
  // response never sets `status` (it isn't part of the API contract), so
  // this only ever applies to our own deliberately-marked entries.
  const serverById = new Map(
    serverSuggestions.map(suggestion => [
      suggestion.id,
      { ...suggestion, status: suggestion.status === "fixed" ? "fixed" as const : "pending" as const },
    ]),
  );
  // Server cards a card already on the page has been matched with. A server card whose id the page
  // shows but for a DIFFERENT issue (see isSameIssue) is not matched: it is a new card, added below.
  const matchedServerIds = new Set<string>();
  // Section names differ in case/punctuation between the editor map, the ATS
  // breakdown keys and suggestion payloads ("Summary" vs "summary"); compare
  // the same normalised token ScoreTab uses to group cards.
  const sectionToken = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const resolvedSectionTokens = new Set([...resolvedSections].map(sectionToken));
  const undoneSectionToken = undoneSection ? sectionToken(undoneSection) : "";

  // Preserve the original display order. The previous implementation emitted
  // every pending card first and appended fixed cards last, which made a
  // successfully fixed Summary card appear to disappear below the viewport.
  const retained = previous.flatMap(suggestion => {
    const appliedUndoAvailable = appliedFixes?.get(suggestion.id);
    // The ledger names an id, and the scan can offer that id for a different problem (see isSameIssue), so a
    // pending card is applied only when its own problem is no longer offered. A pending card whose very
    // problem the server still offers is still open: the ledger entry belongs to an earlier fix that
    // used the id. (The backend now keeps that earlier fix in its ledger.)
    const serverCard = serverById.get(suggestion.id);
    const stillOffered = suggestion.status !== "fixed" && !!serverCard && isSameIssue(suggestion, serverCard);
    if (appliedUndoAvailable !== undefined && !stillOffered) {
      // The server's own pending card for this id is this fix again (not a new card) only when it is the
      // same issue; a different problem under the id must stay visible as a pending card.
      if (serverCard && isSameIssue(suggestion, serverCard)) matchedServerIds.add(suggestion.id);
      return [{
        ...suggestion,
        status: "fixed" as const,
        undoAvailable: appliedUndoAvailable,
      }];
    }
    const fresh = serverCard;
    // The scan reuses an id for another problem (see isSameIssue). A card the user already fixed is a
    // finished record of that earlier fix: keep it as it is. It must not take on the new problem's text,
    // and the new problem must not inherit its "fixed" status or its Undo. Not for the card an Undo just
    // reopened (the server re-lists it as it was), nor on load, where an unbacked green card is stale.
    if (
      fresh && suggestion.status === "fixed" && !isSameIssue(suggestion, fresh)
      && suggestion.id !== reopenedSuggestionId && !reopenUnbackedFixed
    ) {
      return [suggestion];
    }
    // A suggestion returned by the server is active again. This is the
    // essential Undo transition; local/session state must not keep it green.
    if (fresh) {
      matchedServerIds.add(suggestion.id);
      // Applying one recommendation can return an older pending list for
      // unrelated sections. Keep locally server-confirmed cards fixed during
      // that apply reconciliation; only an explicit Undo may reopen them.
      if (suggestion.status === "fixed" && fresh.status !== "fixed" && suggestion.id !== reopenedSuggestionId) {
        if (reopenUnbackedFixed) return [fresh];
        return [{ ...fresh, status: "fixed" as const, undoAvailable: suggestion.undoAvailable }];
      }
      return [fresh];
    }
    // Apply responses may contain an applied-fixes ledger but only a PARTIAL
    // suggestions list (often just the item that was applied). An omitted
    // pending card is therefore not evidence that it was fixed. Keeping it
    // prevents one Summary auto fix from hiding the remaining manual fixes
    // and incorrectly changing the section progress to 100%.
    //
    // dropMissingPending flips this for a full, authoritative snapshot (see
    // the parameter's own comment): there, an omission genuinely means the
    // server has resolved it, and keeping it would leave a resolved card
    // stuck pending forever -- including across reloads, since pending
    // cards round-trip through localStorage.
    if (suggestion.status === "pending") {
      if (dropMissingPending) return [];
      // A card of the undone fix's section that the restored list no longer offers: it came with the fix. (A card the
      // page made up locally for a deleted section is never in a server list, so it stays.)
      if (
        undoneSectionToken
        && sectionToken(suggestion.section) === undoneSectionToken
        && !suggestion.id.startsWith("section-deleted-")
      ) return [];
      // The scan still offers this very problem, under another id (a position that shifted when an earlier
      // entry was deleted). It is not applied and not missing: the new id's card (added below) is it.
      if (serverSuggestions.some((offered) => isRenumberedIssue(suggestion, offered))) return [];
      // The editor just saved this suggestion's own section (see
      // resolvedSections above) and the fresh breakdown no longer lists it --
      // that omission is real evidence within this one section, even though
      // the response is otherwise partial. Show it fixed rather than
      // dropping it (an unrelated section's still-partial suggestions list
      // must not be treated as authoritative) or leaving it stuck pending.
      if (resolvedSectionTokens.has(sectionToken(suggestion.section))) {
        // A certificate / education / project / internship / experience card is named by its position in
        // the list (or by one scan's verdict), and the next scan renumbers or re-judges them, so being
        // absent from this list does not mean the card was applied. Show it green only when the saved
        // resume proves it for the SAME entry; otherwise it stays as it was and only the card the user
        // acted on (the ledger / confirm path) turns green.
        if (isPositionalEntryCard(suggestion.id) && !isSettledBySave?.(suggestion)) {
          return [suggestion];
        }
        // A bullet-rewrite card is re-judged by every scan (see isRejudgedBulletCard): its absence is not
        // proof either, and a Save cannot apply a rewrite. It stays as it was ("Fix"), never "Fix applied" with
        // an After text that was never written and no Undo.
        if (isRejudgedBulletCard(suggestion.id) && !isSettledBySave?.(suggestion)) {
          return [suggestion];
        }
        // Not backed by an applied-fix ledger entry (this is a section save,
        // not an /enhance/apply call), so there is nothing for an Undo
        // button to call -- explicitly false, not left as whatever the
        // suggestion's previous value happened to be.
        return [{ ...suggestion, status: "fixed" as const, undoAvailable: false }];
      }
      return [suggestion];
    }
    // A fixed card can be removed only by an explicit authoritative ledger
    // response (for example, an Undo). Legacy responses keep it visible.
    if (hasAppliedFixLedger) return [];
    // On load, an Undo-able green card the ledger does not list and the server
    // no longer lists either is a stale browser copy. Section-save cards
    // (undoAvailable: false) and re-filled deleted sections are never in the
    // ledger, so they stay. A skill-removal card stays green while the server
    // still lists its deduction (resolveRemovedSkillDeductions); once it does
    // not, it is gone like any other card (its Undo data does not survive a reload).
    if (reopenUnbackedFixed && suggestion.undoAvailable !== false && !suggestion.id.startsWith("section-deleted-")) {
      return [];
    }
    return [{ ...suggestion, status: "fixed" as const }];
  });
  const newlyIntroduced = serverSuggestions
    .filter(suggestion => !matchedServerIds.has(suggestion.id))
    // A suggestion the server list itself already marks "fixed" (see
    // resolveRemovedSkillDeductions) must stay fixed even when it isn't in
    // `previous` yet -- e.g. right after a page reload, or once an earlier
    // bug had already dropped it from state entirely. Forcing "pending"
    // unconditionally here undid that status for exactly this case.
    .map(suggestion => suggestion.status === "fixed" ? suggestion : { ...suggestion, status: "pending" as const });
  return [...retained, ...newlyIntroduced];
}

// Array-of-items sections whose entries carry an optional backend `id`.
// syncEnhancedResumeData uses this list to avoid blindly overwriting a
// section with the server's copy -- see mergeSectionPreservingLocalIdLess.
//
// achievements and languages need the id-less check to be content-aware, not
// to be dropped from this list. The parser/AI service returns both as plain
// strings for most resumes (see their mapping branches in resumeMappers.ts),
// and that string branch never attaches an id -- so an already-saved entry
// looks exactly like a brand-new not-yet-saved local one. Keeping every
// id-less local entry re-appended all of the resume's own achievements onto
// themselves whenever any OTHER section was saved (duplicated in the live
// preview only; export reads straight from the backend and bypasses this
// reconciliation). Dropping the two sections from this list instead swaps
// that for the opposite bug: an achievement the user has typed but not saved
// yet is silently discarded by the next unrelated sync. So both stay listed
// and mergeSectionPreservingLocalIdLess compares content while ignoring
// backend identity -- see its note below.
const ID_KEYED_ARRAY_SECTIONS = [
  "education", "workExperience", "projects", "certifications", "achievements",
  "volunteering", "references", "internships", "awards", "hobbies",
  "interests", "languages", "publications", "patents",
] as const;

/**
 * Every skill/delete/apply broadcast used to spread the server's mapped
 * sections wholesale over local resumeData (`{...previous, ...mapped}`).
 * autosave only sends items that already have a backend id (a brand-new,
 * not-yet-saved entry is id-less and deliberately excluded -- see
 * triggerAutoSave in EditorTab.tsx), so a server response for an UNRELATED
 * mutation (e.g. deleting a Certification) never contains a project the
 * user just added in a different, still-open section. Overwriting that
 * section with the server's array silently discarded it.
 *
 * Keeps every server item (authoritative for anything with an id) and
 * re-appends any purely local id-less items the response doesn't know
 * about, instead of the section-owning caller having to scope every sync
 * to "just this one section" (the response shape varies too much across
 * call sites -- apply_fix, delete_fix, autosave, explicit save, GET -- to
 * do that reliably everywhere).
 */
/** Comparable form of one section entry, used only to recognise a local
 * entry that is a re-mapped copy of an entry the server just sent back.
 * Keys are sorted because the server copy is re-mapped on every sync and
 * need not preserve the local object's key order. Sections whose entries
 * carry a backend id never reach this test; it exists for achievements and
 * languages, which arrive as plain strings and so are mapped to id-less
 * objects whether or not they are already saved. Identity fields are omitted
 * because a server response can add an id to an otherwise identical entry. */
function contentKeyWithoutIdentity(item: unknown): string {
  if (!item || typeof item !== "object") return JSON.stringify(item ?? null);
  const record = item as Record<string, unknown>;
  return JSON.stringify(
    Object.keys(record)
      .filter((key) => key !== "id" && key !== "_id")
      .sort()
      .map((key) => [key, record[key]]),
  );
}

function isLikelyRewordedDuplicate(serverItem: unknown, localItem: unknown): boolean {
  if (!serverItem || !localItem || typeof serverItem !== "object" || typeof localItem !== "object") {
    return false;
  }

  const serverTitle = (serverItem as Record<string, unknown>).title;
  const localTitle = (localItem as Record<string, unknown>).title;
  if (typeof serverTitle !== "string" || typeof localTitle !== "string") return false;

  const words = (value: string) => new Set((value.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []));
  const serverWords = words(serverTitle);
  const localWords = words(localTitle);
  if (serverWords.size < 3 || localWords.size < 3) return false;

  return [...serverWords].every((word) => localWords.has(word))
    || [...localWords].every((word) => serverWords.has(word));
}

/**
 * Who an entry is, for telling a COPY of it from a different entry: its exact name (a project's / achievement's /
 * certificate's title or name), or for a job-like entry its organisation + role + start date. "" when it has
 * neither, so nothing is ever matched on a guess. Compared exactly (case, spacing and markup aside): a title that
 * merely contains or extends another ("... Mobile App") is a different entry.
 *
 * Content alone cannot say it: after an apply the server's copy of a project is re-formatted (description
 * markup, key order, a company added), so it never equals the editor's copy field for field. That copy was then
 * taken for a new, unsaved entry and added next to the server's, and every project appeared twice.
 */
function entryIdentity(item: unknown): string {
  if (!item || typeof item !== "object") return "";
  const record = item as Record<string, unknown>;
  const text = (value: unknown) =>
    (typeof value === "string" ? value : "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  const first = (...keys: string[]) => keys.map((key) => text(record[key])).find(Boolean) ?? "";
  const name = first("title", "name");
  if (name) return `name:${name}`;
  const organisation = first("company", "organization", "school", "institution");
  const role = first("role", "degree");
  return organisation && role ? `org:${organisation}|${role}|${text(record.startDate)}` : "";
}

export function mergeSectionPreservingLocalIdLess<T extends { id?: unknown; _id?: unknown }>(
  serverItems: unknown,
  localItems: unknown,
  dropRewordedCopies = false,
): unknown {
  if (!Array.isArray(serverItems)) return serverItems;
  if (!Array.isArray(localItems)) return serverItems;
  const serverContent = new Set((serverItems as unknown[]).map(contentKeyWithoutIdentity));
  // Entries the server already holds WITH an id. An id-less local entry that is the same entry (see
  // entryIdentity) is that entry's stale local copy, whatever else about its content differs -- but only while the
  // local list does not hold that server entry under its id already. When it does, the id-less entry of the same name
  // is a second, new entry (a renewed certificate, a second "Portfolio" project) and is kept.
  const localIds = new Set(
    (localItems as T[])
      .filter((item) => item && typeof item === "object")
      .flatMap((item) => [item.id, item._id])
      .filter(Boolean)
      .map(String),
  );
  const savedIdentities = new Set(
    (serverItems as T[])
      .filter((item) => item && typeof item === "object" && (item.id || item._id))
      .filter((item) => !localIds.has(String(item.id ?? "")) && !localIds.has(String(item._id ?? "")))
      .map(entryIdentity)
      .filter(Boolean),
  );
  // A local entry is dropped as the stale original of a reworded server entry
  // only on a fix/undo response (dropRewordedCopies), where the server has just
  // rewritten content. On any other sync a changed id-less entry is more likely
  // the user's own unsaved edit, and title matching would discard it. Even then
  // only an id-less server entry the local list does not already hold can be a
  // rewording (id-less sections such as achievements cannot be matched by id):
  // a saved entry with an id, or one the user still has unchanged, is not one --
  // matching against those dropped new input such as "Inventory Management
  // System Mobile App" next to a saved "Inventory Management System". When
  // unsure, keep the possible duplicate.
  const localContent = new Set((localItems as unknown[]).map(contentKeyWithoutIdentity));
  const rewordedServerItems = dropRewordedCopies
    ? (serverItems as T[]).filter(
      (item) => item && typeof item === "object" && !item.id && !item._id
        && !localContent.has(contentKeyWithoutIdentity(item)),
    )
    : [];
  // An id-less entry identical (apart from the id) to an entry the editor holds under its id is that entry's leftover
  // copy, not a new entry: the "new entry of the same name" rule above keeps only one that differs.
  const localIdContent = new Set(
    (localItems as T[])
      .filter((item) => item && typeof item === "object" && (item.id || item._id))
      .map(contentKeyWithoutIdentity),
  );
  const localIdLess = (localItems as T[]).filter(
    (item) => item && typeof item === "object" && !item.id && !item._id
      && !serverContent.has(contentKeyWithoutIdentity(item))
      && !localIdContent.has(contentKeyWithoutIdentity(item))
      && !savedIdentities.has(entryIdentity(item))
      && !rewordedServerItems.some((serverItem) =>
        isLikelyRewordedDuplicate(serverItem, item)
        // On a fix response the same entry rewritten by the server (even a short title: "Quiz App").
        || (entryIdentity(item) !== "" && entryIdentity(item) === entryIdentity(serverItem))),
  );
  return localIdLess.length > 0 ? [...serverItems, ...localIdLess] : serverItems;
}

/**
 * Marks the card with this id fixed. `issue` is the card the user acted on: when given, only a card
 * that is the same issue (see isSameIssue) is marked, because after a re-scan the id can name another
 * problem, which is still open. Without it every card with the id is marked (callers whose ids are unique).
 */
function markSuggestionFixed(
  suggestions: EnhancedSuggestion[],
  suggestionId: string,
  issue?: EnhancedSuggestion,
): EnhancedSuggestion[] {
  return suggestions.map(suggestion =>
    suggestion.id === suggestionId && (!issue || isSameIssue(suggestion, issue))
      ? { ...suggestion, status: "fixed" as const, undoAvailable: true }
      : suggestion,
  );
}

function currentSkillNames(resumeData: ResumeData): Set<string> {
  const names = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === "string" && value.trim()) names.add(value.trim().toLowerCase());
  };
  (resumeData.skills ?? []).forEach(add);
  const cats = resumeData.categorizedSkills;
  if (cats) {
    (["programming_languages", "frameworks", "soft_skills", "project_management", "marketing_sales"] as const)
      .forEach(key => (cats[key] ?? []).forEach(add));
    (cats.custom_categories ?? []).forEach(custom => (custom.skills ?? []).forEach(add));
  }
  return names;
}

/** Deleting a skill (deleteSkillFromEnhancedResume) persists the removal but
 * the backend never re-runs AI scoring, so any subsequent score/suggestion
 * sync (including the fallback GET after that delete's own broadcast event)
 * still carries the "'X' is listed but not demonstrated" deduction for a
 * skill that no longer exists anywhere in the resume.
 *
 * This must REMAP the matching entry to status "fixed", not drop it from the
 * list: reconcileServerSuggestions treats "server list doesn't have this id"
 * plus an applied_fixes ledger as "explicitly cleared, remove the card
 * entirely" (line ~78, `if (hasAppliedFixLedger) return [];`) -- an earlier
 * version of this function filtered the deduction out instead, which made
 * the fixed HTML/Java cards vanish from the suggestions list completely
 * instead of showing green, since no /enhance/apply call for this suggestion
 * ever populated a ledger entry for it. Marking it "fixed" here makes it
 * flow through reconcileServerSuggestions' `fresh` branch (line 72) with the
 * right status already attached. */
/** Reads current skill names directly out of a raw resume-shaped API payload
 * (technical_skills array and/or the categorized `skills` dict, including
 * nested custom-category groups). Returns null when the payload carries no
 * skills field at all, so the caller can fall back to resumeDataRef. Reading
 * the payload itself -- rather than the resumeData React state/ref -- avoids
 * a same-tick staleness race: syncEnhancedResumeData(latest) schedules a
 * resumeData update but React does not commit/re-render before the very next
 * line calls syncEnhancedScore(latest), so resumeDataRef.current there still
 * reflects the resume from BEFORE the just-fetched skill deletion. */
function extractSkillNamesFromResumePayload(payload: unknown): Set<string> | null {
  if (!payload || typeof payload !== "object") return null;
  const names = new Set<string>();
  let found = false;
  const addFrom = (value: unknown) => {
    if (!Array.isArray(value)) return;
    for (const item of value) {
      if (typeof item === "string" && item.trim()) {
        names.add(item.trim().toLowerCase());
        found = true;
      } else if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const name = rec.skill ?? rec.name ?? rec.full_name;
        if (typeof name === "string" && name.trim()) {
          names.add(name.trim().toLowerCase());
          found = true;
        }
      }
    }
  };
  const rec = payload as Record<string, unknown>;
  addFrom(rec.technical_skills);
  const skillsDict = rec.skills;
  if (skillsDict && typeof skillsDict === "object" && !Array.isArray(skillsDict)) {
    for (const value of Object.values(skillsDict as Record<string, unknown>)) {
      addFrom(value);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        Object.values(value as Record<string, unknown>).forEach(addFrom);
      }
    }
  }
  return found ? names : null;
}

const LISTED_NOT_DEMONSTRATED = /^['"]([^'"]+)['"]\s+is listed but not demonstrated/i;

/**
 * Key of the local Undo data of a skill card resolved by deleting the skill: the id AND the skill. A scan can reuse an
 * id for a second "'Y' is listed but not demonstrated" card; keyed by id alone, deleting Y overwrote X's data and an
 * Undo of the X card put Y back.
 */
export function skillUndoKey(suggestionId: string, skillName: string): string {
  return `${suggestionId}\u0000${skillName.trim().toLowerCase()}`;
}

/** The skillUndoKey of a "'X' is listed but not demonstrated" card, or null for any other card. */
export function skillUndoKeyForCard(suggestionId: string, message: string): string | null {
  const match = message.match(LISTED_NOT_DEMONSTRATED);
  return match ? skillUndoKey(suggestionId, match[1]) : null;
}

function resolveRemovedSkillDeductions(
  suggestions: EnhancedSuggestion[],
  currentSkills: Set<string>,
  hasUndoInfo: (suggestionId: string, skillName: string) => boolean,
): EnhancedSuggestion[] {
  return suggestions.map(suggestion => {
    const match = suggestion.message.match(LISTED_NOT_DEMONSTRATED);
    if (!match || currentSkills.has(match[1].trim().toLowerCase())) return suggestion;
    // Undo only actually works when skillUndoInfoRef has this suggestion's
    // {skillName, category, removedDeductions} -- captured solely at the
    // moment Skills.tsx calls resolveSkillRemovedSuggestions. A skill
    // deleted in an earlier session (before this ref existed, or wiped by a
    // page reload) has no recovery data at all: showing Undo anyway made
    // the button lie -- it always fell through to the unrelated deleteFix
    // path, 404'd with "not found in applied history", and permanently
    // disabled itself. Only offer Undo when it can genuinely succeed.
    return { ...suggestion, status: "fixed" as const, undoAvailable: hasUndoInfo(suggestion.id, match[1]) };
  });
}

/**
 * A confirmed apply must stay fixed even if an older suggestions list repeats its ID.
 *
 * It is the card the user acted on that becomes fixed. The re-scan behind a manual fix can hand the same
 * id to another problem (see isSameIssue); that one is still open, so it stays pending next to the
 * fixed card, which keeps the text of what was fixed.
 */
export function reconcileConfirmedFix(
  previous: EnhancedSuggestion[],
  serverSuggestions: EnhancedSuggestion[] | null,
  suggestionId: string,
  hasExplicitSuggestionList: boolean,
  // The card the user acted on, as it was when they did. Preferred over looking it up in `previous`: by now
  // an earlier response may already have put a fixed card and a new problem under the same id.
  acted?: EnhancedSuggestion,
): EnhancedSuggestion[] {
  // The pending card (an id can also belong to a card fixed earlier, now shown next to a new problem).
  const original = acted
    ?? previous.find(suggestion => suggestion.id === suggestionId && suggestion.status !== "fixed")
    ?? previous.find(suggestion => suggestion.id === suggestionId);
  const reconciled = hasExplicitSuggestionList && serverSuggestions
    ? reconcileServerSuggestions(previous, serverSuggestions, undefined, false, true)
    : previous;
  const fixed = markSuggestionFixed(reconciled, suggestionId, original);
  if (!original) return fixed;
  if (fixed.some(suggestion =>
    suggestion.id === suggestionId && suggestion.status === "fixed" && isSameIssue(suggestion, original),
  )) return fixed;

  const insertionIndex = Math.min(Math.max(0, previous.findIndex(suggestion => isSameIssue(suggestion, original))), fixed.length);
  return [
    ...fixed.slice(0, insertionIndex),
    { ...original, status: "fixed" as const, undoAvailable: true },
    ...fixed.slice(insertionIndex),
  ];
}

function loadFixedSuggestions(resumeId?: string): EnhancedSuggestion[] {
  if (!resumeId || typeof window === "undefined") return [];
  try {
    const stored = JSON.parse(localStorage.getItem(`${FIXED_SUGGESTIONS_STORAGE_PREFIX}${resumeId}`) ?? "[]") as unknown;
    return Array.isArray(stored)
      ? stored.filter((item): item is EnhancedSuggestion =>
        !!item && typeof item === "object"
        && typeof (item as EnhancedSuggestion).id === "string"
        && typeof (item as EnhancedSuggestion).section === "string"
        && typeof (item as EnhancedSuggestion).message === "string"
        && ((item as EnhancedSuggestion).status === "fixed" || (item as EnhancedSuggestion).status === "pending"),
      )
      : [];
  } catch {
    return [];
  }
}
import { getSectionOrder } from "../../templates/_utils/sectionOrder";
import { getSkillsEditorDomain, resolveAccountEmail } from "../../templates/_utils/activeTemplateDomain";
import { domainSkillKeyForSlug, slugifySkillCategory } from "@/modules/candidate-features/resume-core/doors/domainSkills";
import logger from "@/modules/foundation/logger/doors/logger";
import { FIXED_SUGGESTIONS_STORAGE_PREFIX } from "../_utils/fixedSuggestionsStorage";

// Extract country code from a combined phone string like "+911234567890"
function splitPhone(phone: string): { countryCode: string; phoneNumber: string } {
  if (!phone || !phone.startsWith("+")) return { countryCode: "+91", phoneNumber: phone };
  // Sort by code length descending so longer codes match first (e.g., "+1-647" before "+1")
  const sorted = [...countryCodes].sort((a, b) => b.code.length - a.code.length);
  for (const cc of sorted) {
    if (phone.startsWith(cc.code)) {
      return { countryCode: cc.code, phoneNumber: phone.slice(cc.code.length) };
    }
  }
  return { countryCode: "+91", phoneNumber: phone };
}

export interface CustomCategory {
  id: string;
  name: string;
  skills: string[];
}

export interface CategorizedSkills {
  programming_languages: string[];
  frameworks: string[];
  soft_skills: string[];
  project_management: string[];
  marketing_sales: string[];
  custom_categories?: CustomCategory[];
  hidden_predefined_categories?: string[];
  // Maps "CategoryKey:SkillName" → backend skill ID for delete calls
  skill_id_map?: Record<string, string>;
  // Allow domain-specific skill categories (e.g., clinical_skills, penetration_testing, etc.)
  [key: string]: string[] | CustomCategory[] | Record<string, string> | undefined;
}

interface EnhancedScoreSyncOptions {
  /**
   * Section(s) just saved by the editor. A pending card in one of these
   * sections can become fixed only when the canonical returned breakdown no
   * longer contains its deduction. This keeps a resolved Summary card visible
   * instead of dropping it during the ordinary save response reconciliation.
   */
  resolvedSuggestionSections?: string[];
  /**
   * True when `score` is a full, authoritative enhancer snapshot (a GET),
   * not a partial apply/delete-fix response. See reconcileServerSuggestions'
   * dropMissingPending parameter -- only in that case is an omitted pending
   * card real evidence it was resolved.
   */
  isFullSnapshot?: boolean;
}

type BackendSkillItem = { id?: string; name?: string };
type BackendSkills = Record<string, BackendSkillItem[]>;

// Keys the loader's flat `skills` list already covers (or that are not skills).
const FLAT_SKILLS_EXCLUDED_KEYS = new Set([
  'programming_languages', 'frameworks', 'soft_skills', 'project_management', 'marketing_sales',
  'custom_categories', 'hidden_predefined_categories', 'skill_id_map',
]);

const EMPTY_CATEGORIZED_SKILLS: CategorizedSkills = {
  programming_languages: [],
  frameworks: [],
  soft_skills: [],
  project_management: [],
  marketing_sales: [],
};

/**
 * Flattens the backend's `customSkills` transport bucket without mutating it.
 * A null-prototype accumulator keeps user category names such as `constructor`
 * and `__proto__` safe. Flat and nested versions of the same category merge.
 */
export function expandNestedSkillBuckets(backendSkills: unknown): Record<string, unknown> {
  if (!backendSkills || typeof backendSkills !== "object" || Array.isArray(backendSkills)) return {};
  const source = backendSkills as Record<string, unknown>;
  const expanded = Object.create(null) as Record<string, unknown>;
  const append = (key: string, value: unknown) => {
    if (!Array.isArray(value)) {
      expanded[key] = value;
      return;
    }
    const existing = expanded[key];
    expanded[key] = Array.isArray(existing) ? [...existing, ...value] : [...value];
  };

  for (const [key, value] of Object.entries(source)) {
    if (key !== "customSkills" || !value || typeof value !== "object" || Array.isArray(value)) {
      append(key, value);
      continue;
    }
    for (const [category, skills] of Object.entries(value as Record<string, unknown>)) {
      append(category, skills);
    }
  }
  return expanded;
}
/**
 * @param domain Active skills domain (getSkillsEditorDomain). Its predefined
 *   categories are stored by the API under custom_skills[slug(label)]; they are
 *   mapped back to their editor key here so they round-trip. Slugs that are not
 *   a category of this domain stay custom categories, so nothing gets hidden.
 */
export function mapBackendSkillsToCategorized(backendSkills: unknown, domain?: string | null): CategorizedSkills {
  if (!backendSkills || typeof backendSkills !== 'object' || Array.isArray(backendSkills)) {
    return { ...EMPTY_CATEGORIZED_SKILLS };
  }
  const s = expandNestedSkillBuckets(backendSkills) as BackendSkills;
  const extractNames = (arr?: BackendSkillItem[]) =>
    (arr || []).map(i => i.name ?? '').filter(Boolean);

  const idMap: Record<string, string> = {};
  const buildIdMap = (key: string, arr?: BackendSkillItem[]) => {
    (arr || []).forEach(i => { if (i.id && i.name) idMap[`${key}:${i.name}`] = i.id; });
  };

  buildIdMap('programming_languages', s.programmingLanguages);
  buildIdMap('frameworks', s.frameworks);
  buildIdMap('soft_skills', s.softSkills);
  buildIdMap('project_management', s.projectManagement);
  buildIdMap('marketing_sales', s.marketingSales);

  // For custom/unknown category keys, populate skill_id_map using both the raw
  // camelCase key AND a display-name form so Skills.tsx lookup always finds the ID.
  const PREDEFINED = new Set([
    'programmingLanguages', 'frameworks', 'softSkills', 'projectManagement', 'marketingSales',
    'deletedCategories', 'deleted_categories', 'hiddenCategories', 'hidden_categories',
  ]);
  const customCategories: CustomCategory[] = [];
  const fixedCategoryKeys: Record<string, string> = {
    programmingLanguages: "programming_languages",
    programming_languages: "programming_languages",
    frameworks: "frameworks",
    softSkills: "soft_skills",
    soft_skills: "soft_skills",
    projectManagement: "project_management",
    project_management: "project_management",
    marketingSales: "marketing_sales",
    marketing_sales: "marketing_sales",
  };
  const deletedCategoryValues: unknown[] = [
    s.deletedCategories as unknown,
    s.deleted_categories as unknown,
    s.hiddenCategories as unknown,
    s.hidden_categories as unknown,
  ].flatMap(value => Array.isArray(value) ? value : []);
  const hiddenPredefinedCategories = Array.from(new Set(
    deletedCategoryValues
      .filter((value): value is string => typeof value === "string")
      .map(value => fixedCategoryKeys[value])
      .filter((value): value is string => Boolean(value)),
  ));

  // Storage uses slugs for custom categories. Preserve common professional
  // acronyms instead of title-casing them into misleading labels such as
  // "Ci Cd" or "Ai Ml" in the preview and exported resume.
  const categoryDisplayNameOverrides: Record<string, string> = {
    ci_cd: "CI/CD",
    ai_ml: "AI/ML",
  };
  // Convert camelCase or snake_case key to "Human Readable Name"
  const toDisplayName = (key: string) => {
    // Old records may contain a slug, an already-spaced title ("Ci Cd"), or
    // the original label ("CI/CD"). Normalize only for the lookup.
    const normalizedKey = key.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    return categoryDisplayNameOverrides[normalizedKey] ?? key
      .replace(/_/g, ' ')
      .replace(/([A-Z])/g, ' $1')
      .replace(/\s+/g, ' ')
      .replace(/^./, c => c.toUpperCase())
      .trim();
  };

  const domainCategories: Record<string, string[]> = {};

  const addCustomCategory = (key: string, items: BackendSkillItem[]) => {
    const domainKey = domainSkillKeyForSlug(key, domain);
    if (domainKey) {
      buildIdMap(domainKey, items);
      // Each bucket's own ids too: two slugs fold into one category, and a delete must reach each copy by its id
      // (skillBucketIdKey).
      buildIdMap(`${domainKey}@${slugifySkillCategory(key)}`, items);
      domainCategories[domainKey] = [...(domainCategories[domainKey] || []), ...extractNames(items)];
      return;
    }
    const displayName = toDisplayName(key);
    buildIdMap(key, items);
    buildIdMap(displayName, items);
    customCategories.push({
      id: `custom_backend_${key}`,
      name: displayName,
      skills: extractNames(items),
    });
  };

  Object.entries(s).forEach(([camelKey, items]) => {
    if (PREDEFINED.has(camelKey)) return;
    // Nested container: customSkills: { "dev_ops_tools": [{id, name}] }
    if (!Array.isArray(items) && typeof items === 'object' && items !== null) {
      Object.entries(items as Record<string, BackendSkillItem[]>).forEach(([subKey, subItems]) => {
        if (Array.isArray(subItems)) addCustomCategory(subKey, subItems);
      });
      return;
    }
    if (!Array.isArray(items)) return;
    addCustomCategory(camelKey, items as BackendSkillItem[]);
  });

  return {
    programming_languages: extractNames(s.programmingLanguages),
    frameworks: extractNames(s.frameworks),
    soft_skills: extractNames(s.softSkills),
    project_management: extractNames(s.projectManagement),
    marketing_sales: extractNames(s.marketingSales),
    ...domainCategories,
    ...(customCategories.length > 0 && { custom_categories: customCategories }),
    ...(hiddenPredefinedCategories.length > 0 && { hidden_predefined_categories: hiddenPredefinedCategories }),
    skill_id_map: idMap,
  };
}

export interface CustomField {
  id: string;
  fieldName: string;
  fieldType: "text" | "textarea" | "date" | "url" | "list";
  value: string | string[];
  /**
   * Made on load from an older section that keeps its values on its first item (resumeApi.ts). The downloads can
   * leave such a field out, but not one point of it, so it keeps one checkbox. Not saved: once saved it is a field.
   */
  fromItems?: true;
}

export interface CustomSection {
  id: string;
  sectionName: string;
  fields: CustomField[];
  source?: "core_competencies";
}

// Resume data structure
export interface ResumeData {
  resume_id?: string;
  /** Export rules for this resume. Undefined on older resumes, which export as India. */
  region?: ResumeRegion;
  personalInfo: {
    fullname: string;
    email: string;
    countryCode: string;
    phone: string;
    location: string;
    linkedinUrl: string;
    githubUrl: string;
    portfolioUrl: string;
    dateOfBirth?: string;
    nationality?: string;
    category?: string;
    languages?: string;
    titlePrefix?: string;
    qualifications?: string;
    notice_period_days?: string;
    work_mode?: "onsite" | "remote" | "hybrid";
    // Government Standard — India-specific
    fathersName?: string;
    maritalStatus?: string;
    gender?: string;
    permanentAddress?: string;
    // Healthcare
    specialisation?: string;
    medicalRegNo?: string;
    // Legal
    barEnrollmentNo?: string;
    yearOfEnrollment?: string;
    courtsOfPractise?: string;
    // Marine
    rank?: string;
    cocNumber?: string;
    stcwCertificates?: string;
    vesselTypes?: string;
    // Research Scholar
    orcidId?: string;
    googleScholarUrl?: string;
    hIndex?: string;
  };
  professionalSummary: {
    summary: string;
    targetRole: string;
  };
  education: {
    id?: string;
    school: string;
    degree: string;
    startDate: string;
    endDate: string;
    scoreType?: "CGPA" | "Marks" | "GPA" | "Percentage" | "Classification";
    scoreValue?: string;
  }[];
  workExperience: {
    id?: string;
    company: string;
    role: string;
    // Project the job was about (parser project_title); optional, not shown by every template.
    projectTitle?: string;
    startDate: string;
    endDate: string;
    currentlyWorking: boolean;
    description: string;
    location: string;
    technologies: string[];
  }[];
  projects: {
    id?: string;
    title: string;
    company?: string;
    description: string;
    technologies: string[];
    startDate: string;
    endDate: string;
    link: string;
  }[];
  skills: string[];
  categorizedSkills?: CategorizedSkills;
  /** The skill categories in the order the user arranged them (see skillCategoryOrder.ts). */
  skillCategoryOrder?: string[];
  certifications: {
    id?: string;
    name: string;
    issuer: string;
    issueDate: string;
    expiryDate?: string;
    credentialId?: string;
  }[];
  licenses: {
    id?: string;
    name: string;
    issuedBy: string;
    year: string;
    expiryDate?: string;
    credentialId?: string;
  }[];
  certificatesAndClearances: {
    id?: string;
    name: string;
    issuedBy: string;
    year: string;
    expiryDate?: string;
    credentialId?: string;
  }[];
  barAdmissionsAndLicenses: {
    id?: string;
    name: string;
    issuedBy: string;
    year: string;
    expiryDate?: string;
    credentialId?: string;
  }[];
  serviceRecord: {
    id?: string;
    service: string;
    batch: string;
    serviceNumber: string;
    currentDesignation: string;
    currentPosting: string;
    totalServiceDuration: string;
    careerProgression: string;
    status: string;
  }[];
  vesselsOperated: {
    id?: string;
    vesselType: string;
    vesselSize: string;
    crewSize: string;
    tenure: string;
    positionHeld: string;
  }[];
  portsExperience: {
    id?: string;
    portName: string;
    region: string;
    countryCode: string;
    portCalls: string;
  }[];
  seaServiceRecord: {
    id?: string;
    rankProgression: string;
    totalSeaService: string;
    licenseType: string;
    currentRank: string;
    currentStatus: string;
    verificationDate: string;
  }[];
  maritimeCertifications: {
    id?: string;
    certificateType: string;
    issuingAuthority: string;
    issueDate: string;
    expiryDate: string;
    rankLevel: string;
    verificationNumber: string;
  }[];
  researchGrants: {
    id?: string;
    grantTitle: string;
    fundingAgency: string;
    amount: string;
    startYear: string;
    endYear: string;
    role: string;
    status: string;
  }[];
  editorialActivities: {
    id?: string;
    activityType: string;
    organizationJournal: string;
    startYear: string;
    endYear: string;
    reviewCount: string;
  }[];
  conferencePresentations: {
    id?: string;
    presentationType: string;
    title: string;
    conferenceName: string;
    location: string;
    year: string;
  }[];
  achievements: {
    id?: string;
    title: string;
    date: string;
    description: string;
  }[];
  volunteering: {
    id?: string;
    organization: string;
    role: string;
    startDate: string;
    endDate: string;
  }[];
  references: {
    id?: string;
    name: string;
    relation: string;
    contact: string;
  }[];
  internships: {
    id?: string;
    company: string;
    role: string;
    // Project the job was about (parser project_title); optional, not shown by every template.
    projectTitle?: string;
    startDate: string;
    endDate: string;
    currentlyWorking: boolean;
    description: string;
    location: string;
    technologies: string[];
  }[];
  awards: {
    id?: string;
    title: string;
    issuedBy: string;
    year: string;
  }[];
  hobbies: {
    id?: string;
    name: string;
    description: string;
    proficiencyLevel?: string;
    achievement?: string;
  }[];
  interests: {
    id?: string;
    name: string;
    description: string;
    category?: string;
  }[];
  languages: {
    id?: string;
    name: string;
    proficiency: string;
  }[];
  publications: {
    id?: string;
    title: string;
    authors: string;
    publicationName: string;
    date: string;
    url: string;
    doi?: string;
  }[];
  patents: {
    id?: string;
    title: string;
    patentNumber?: string;
    date?: string;
    description?: string;
    status?: string;
  }[];
  declaration?: string;
  declarationDate?: string;
  declarationPlace?: string;
  customSections?: CustomSection[];
  coreCompetenciesDismissed?: boolean;
  // Read-only: roles the parser found listed under Skills (role_based_skills); shown as "Target roles".
  targetRoles?: string[];
  templateDomain?: string; // Domain from template (healthcare, legal, government, etc.)
}

// Style settings
export interface ResumeStyle {
  fontFamily: string;
  nameFontSize: string;
  headingFontSize: string;
  bodyFontSize: string;
  bold: boolean;
  italic: boolean;
  lineSpacing: string;
  headingColor: string;
  bodyColor: string;
  sectionHeaderBg?: string;
  accentColor?: string;
  /** The template's `degree_bold` setting: the Education degree is bold unless this is false (see catalogueDegreeBold). */
  degreeBold?: boolean;
  /** Style & Layout tab: sent to the preview and the export (see api/layoutOptions.ts) */
  fontSize?: string;
  pageMargin?: string;
  sectionSpacing?: string;
  alignment?: string;
}

export type EnhancedAtsScore = ATSScore | null;

interface ResumeContextType {
  resumeData: ResumeData;
  setResumeData: React.Dispatch<React.SetStateAction<ResumeData>>;
  selectedTemplate: string | number | null;
  setSelectedTemplate: (id: string | number | null) => void;
  resumeStyle: ResumeStyle;
  setResumeStyle: React.Dispatch<React.SetStateAction<ResumeStyle>>;
  lastUpdated: Date | null;
  resumeId: string | null;
  resumeSource: string | null;
  enhancedAtsScore: EnhancedAtsScore;
  enhancedSuggestions: EnhancedSuggestion[];
  /** Bumps only after a server-authoritative enhanced-resume mutation. */
  enhancedDataVersion: number;
  /** Moves only when reloadResumeFromServer replaced the data (a change the server made, e.g. an AI fix). */
  serverReloadVersion: number;
  /** Bumps after a debounced autosave or explicit Save actually lands on
   * the backend (builder + enhanced). Use this, not resumeData, to trigger
   * anything that re-fetches PERSISTED state (e.g. PreviewPanel's
   * server-rendered /download preview) -- resumeData changes on every
   * keystroke, long before the backend has the new value. */
  resumeSavedVersion: number;
  bumpResumeSavedVersion: () => void;
  /**
   * Reads the saved builder resume again and replaces the editor state with it. For a change the server made on
   * its own (an AI score fix). Leaves the template, style and section order alone. False when it could not.
   */
  reloadResumeFromServer: () => Promise<boolean>;
  sectionOrder: string[];
  setSectionOrder: React.Dispatch<React.SetStateAction<string[]>>;
  /** Main section names the editor's section list shows, in its order (null until the editor has mounted). */
  editorMainSections: string[] | null;
  setEditorMainSections: React.Dispatch<React.SetStateAction<string[] | null>>;
  previewCatalogueKey: string | null;
  setPreviewCatalogueKey: React.Dispatch<React.SetStateAction<string | null>>;
  createResume: () => Promise<void>;
  completionStatus: Record<string, boolean>;
  setCompletionStatus: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  getCompletionPercentage: () => number;
  isLoadingResume: boolean;
  /**
   * True once resumeData holds the resume (and source) the provider is showing now. False after a switch to another
   * resume until that resume has loaded, including when its load failed and resumeData still holds the previous one.
   * Anything that keeps a per-resume copy of the text (the preview's changed-text baseline) waits for it.
   */
  isResumeDataCurrent: boolean;
  /**
   * Which resume (and source) the provider holds now, and which opening of it: a save takes it when it is asked for and
   * compares it again when its turn comes and when it answers. A component's own copy (a prop, a ref of resumeData)
   * cannot tell: it stops following the provider when the component unmounts, and another resume loading unmounts the
   * editor. Opening another resume and coming back is a new opening.
   */
  openResume: () => string;
  addCustomSection: (section: CustomSection) => void;
  removeCustomSection: (id: string) => void;
  addCustomField: (sectionId: string, fieldName: string, fieldType: CustomField["fieldType"]) => void;
  updateCustomFieldValue: (sectionId: string, fieldId: string, value: string | string[]) => void;
  deleteCustomField: (sectionId: string, fieldId: string) => void;
  /** `blankValue`: the number for the suggestion's blank, or one number for each blank (in the order of the text) */
  applyAutoFix: (suggestionId: string, blankValue?: string | string[]) => Promise<{ beforeScore: number; afterScore: number; scoreConfirmed: boolean }>;
  applyManualFix: (suggestionId: string, value?: string, origin?: "autosave") => Promise<void>;
  resolveSkillRemovedSuggestions: (skillName: string, category?: string) => void;
  /** `card`: the card whose Undo was pressed (a reused id can name two finished fixes); without it, every fixed card of the id. */
  undoFix: (suggestionId: string, card?: EnhancedSuggestion) => Promise<void>;
  removeEnhancedScoreSection: (sectionName: string) => void;
  restoreEnhancedScoreSection: (sectionName: string) => void;
  syncEnhancedScore: (score: unknown, options?: EnhancedScoreSyncOptions) => void;
  /** True while the server is confirming a fix. The score shown is the last confirmed one until it answers. */
  scoreUpdating: boolean;
  /** Ids of the cards whose fix the server is still confirming (from the editor or a Fix click). */
  confirmingSuggestionIds: string[];
}

const ResumeContext = createContext<ResumeContextType | undefined>(undefined);


interface ResumeProviderProps {
  children: ReactNode;
  resumeId?: string;
  source?: string;
}

/**
 * A text the server returned, as the editor and the templates print it. A declaration can come as `{ text }`
 * (ResumeResponse.declaration; resumeMappers reads it the same way): React cannot render that object, so the text is
 * taken out of it. Anything else that is not text is no text.
 */
function loadedText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  const text = value && typeof value === "object" ? (value as { text?: unknown }).text : undefined;
  return typeof text === "string" ? text : "";
}

/** A list of names the server returned (the skill category order): only its names, or none when it is not a list. */
function loadedNames(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : undefined;
}

/**
 * The builder's editor state for a resume the server returned (the shape the loader and a reload both use).
 * Pure: it reads nothing but its arguments and the browser's stored template domain.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildBuilderResumeData(data: any, accountEmail: string | null | undefined, resumeId: string): ResumeData {
  // Split combined phone (e.g. "+911234567890") into countryCode and phone
  const { countryCode: parsedCode, phoneNumber: parsedPhone } = splitPhone(data.personalInfo?.phone || "");

  // Backend may return countryCode as ISO2 ("IN") or as a dialing code ("+91").
  // Only trust the stored value when it's already a dialing code; otherwise use
  // the dialing code extracted from the E.164 phone string by splitPhone.
  const storedCodeInitial = data.personalInfo?.countryCode || "";
  const resolvedCodeInitial = storedCodeInitial.startsWith("+") ? storedCodeInitial : (parsedCode || "+91");

  // Normalize MongoDB's _id to id for all section items
  const normalizeId = <T extends Record<string, unknown>>(items: T[]): T[] =>
    items.map(item => (!item.id && item._id) ? { ...item, id: item._id } : item);

  const loadedData: ResumeData = {
    resume_id: data.id,
    // The same rule as the initial load: the picked region wins, and this resume is corrected if it differs.
    region: regionForOpenedResume(data.id, "builder", data.region),
    personalInfo: {
      fullname: data.personalInfo?.fullname || data.personalInfo?.name || data.personalInfo?.full_name || "",
      email: data.personalInfo?.email || "",
      countryCode: resolvedCodeInitial,
      phone: parsedPhone || "",
      location: data.personalInfo?.location || "",
      linkedinUrl: data.personalInfo?.linkedinUrl || "",
      githubUrl: data.personalInfo?.githubUrl || "",
      portfolioUrl: (data.personalInfo as Record<string, string>)?.portfolioUrl || data.personalInfo?.portifolioUrl || "",
      notice_period_days: data.personalInfo?.notice_period_days || null,
      work_mode: data.personalInfo?.work_mode || null,
      dateOfBirth: data.personalInfo?.dateOfBirth || null,
      nationality: data.personalInfo?.nationality || null,
      category: data.personalInfo?.category || null,
      languages: data.personalInfo?.languages || null,
      titlePrefix: data.personalInfo?.titlePrefix || null,
      qualifications: data.personalInfo?.qualifications || null,
      // Domain-specific fields (government / healthcare / legal / marine /
      // research). The API returns them in personalInfo; dropping them here
      // blanked the Personal Info form after every reload.
      fathersName: data.personalInfo?.fathersName || null,
      gender: data.personalInfo?.gender || null,
      maritalStatus: data.personalInfo?.maritalStatus || null,
      permanentAddress: data.personalInfo?.permanentAddress || null,
      specialisation: data.personalInfo?.specialisation || null,
      medicalRegNo: data.personalInfo?.medicalRegNo || null,
      barEnrollmentNo: data.personalInfo?.barEnrollmentNo || null,
      yearOfEnrollment: data.personalInfo?.yearOfEnrollment || null,
      courtsOfPractise: data.personalInfo?.courtsOfPractise || null,
      rank: data.personalInfo?.rank || null,
      cocNumber: data.personalInfo?.cocNumber || null,
      vesselTypes: data.personalInfo?.vesselTypes || null,
      stcwCertificates: data.personalInfo?.stcwCertificates || null,
      orcidId: data.personalInfo?.orcidId || null,
      googleScholarUrl: data.personalInfo?.googleScholarUrl || null,
      hIndex: data.personalInfo?.hIndex || null,
    },
    professionalSummary: typeof data.professionalSummary === 'string'
      ? { summary: data.professionalSummary, targetRole: "" }
      : {
        summary: data.professionalSummary?.summary || "",
        targetRole: data.professionalSummary?.targetRole || (data.professionalSummary as Record<string, string>)?.target_role || "",
      },
    education: normalizeEducationForBuilder(
      normalizeId((data.education || []) as Record<string, unknown>[]),
    ) as ResumeData["education"],
    workExperience: normalizeId((data.workExperience || []) as Record<string, unknown>[]) as ResumeData["workExperience"],
    projects: normalizeId((data.projects || []) as Record<string, unknown>[]) as ResumeData["projects"],
    // patents is required on ResumeData and defaulted to [] for a new
    // resume, but was omitted here -- so LOADING a saved resume produced
    // patents: undefined, which the Patents editor then indexed into.
    patents: normalizeId((data.patents || []) as Record<string, unknown>[]) as ResumeData["patents"],
    ...(() => {
      let categorizedSkills: CategorizedSkills;
      if (data.skills && typeof data.skills === 'object' && !Array.isArray(data.skills)) {
        // New backend format: skills is an object with camelCase keys and {id,name} arrays
        categorizedSkills = mapBackendSkillsToCategorized(data.skills, getSkillsEditorDomain(accountEmail));
      } else {
        // Legacy format: categorizedSkills with snake_case string arrays
        categorizedSkills = (data.categorizedSkills as CategorizedSkills) || { ...EMPTY_CATEGORIZED_SKILLS };
      }
      const skills = [
        ...categorizedSkills.programming_languages,
        ...categorizedSkills.frameworks,
        ...categorizedSkills.soft_skills,
        ...(categorizedSkills.project_management || []),
        ...(categorizedSkills.marketing_sales || []),
        // Domain categories mapped back from custom_skills (see mapBackendSkillsToCategorized)
        ...Object.entries(categorizedSkills)
          .filter(([k, v]) => !FLAT_SKILLS_EXCLUDED_KEYS.has(k) && Array.isArray(v) && v.every(x => typeof x === 'string'))
          .flatMap(([, v]) => v as string[]),
        ...(categorizedSkills.custom_categories || []).flatMap(c => c.skills),
      ];
      return { skills, categorizedSkills };
    })(),
    certifications: (data.certifications || []).map((cert: Record<string, string | undefined>) => ({
      id: cert.id || cert._id,
      name: cert.name || "",
      issuer: cert.issuer || cert.issuedBy || cert.issued_by || "",
      issuedBy: cert.issuedBy || cert.issuer || cert.issued_by || "",
      issueDate: cert.issueDate || cert.year || "",
      year: cert.year || cert.issueDate || "",
      expiryDate: cert.expiryDate || cert.expiry_date || "",
      credentialId: cert.credentialId || cert.credential_id || "",
    })),
    licenses: normalizeId((data.licenses || []) as Record<string, unknown>[]) as ResumeData["licenses"],
    certificatesAndClearances: normalizeId((data.certificatesAndClearances || []) as Record<string, unknown>[]) as ResumeData["certificatesAndClearances"],
    barAdmissionsAndLicenses: normalizeId((data.barAdmissionsAndLicenses || []) as Record<string, unknown>[]) as ResumeData["barAdmissionsAndLicenses"],
    achievements: normalizeId((data.achievements || []) as Record<string, unknown>[]) as ResumeData["achievements"],
    volunteering: normalizeId((data.volunteering || []) as Record<string, unknown>[]) as ResumeData["volunteering"],
    references: normalizeId((data.references || []) as Record<string, unknown>[]) as ResumeData["references"],
    internships: normalizeId((data.internships || []) as Record<string, unknown>[]) as ResumeData["internships"],
    awards: normalizeId((data.awards || []) as Record<string, unknown>[]) as ResumeData["awards"],
    hobbies: normalizeId((data.hobbies || []) as Record<string, unknown>[]) as ResumeData["hobbies"],
    interests: normalizeId((data.interests || []) as Record<string, unknown>[]) as ResumeData["interests"],
    languages: normalizeId((data.languages || []) as Record<string, unknown>[]).map(l => ({
      ...l,
      name: (l.name as string) || (l.language as string) || "",
    })) as ResumeData["languages"],
    publications: normalizeId((data.publications || []) as Record<string, unknown>[]) as ResumeData["publications"],
    serviceRecord: normalizeId(((data.service_record || data.serviceRecord) || []) as Record<string, unknown>[]) as ResumeData["serviceRecord"],
    vesselsOperated: normalizeId(((data.vessels_operated || data.vesselsOperated) || []) as Record<string, unknown>[]) as ResumeData["vesselsOperated"],
    portsExperience: normalizeId(((data.ports_experience || data.portsExperience) || []) as Record<string, unknown>[]) as ResumeData["portsExperience"],
    seaServiceRecord: normalizeId(((data.sea_service_record || data.seaServiceRecord) || []) as Record<string, unknown>[]) as ResumeData["seaServiceRecord"],
    maritimeCertifications: normalizeId(((data.maritime_certifications || data.maritimeCertifications) || []) as Record<string, unknown>[]) as ResumeData["maritimeCertifications"],
    researchGrants: normalizeId(((data.research_grants || data.researchGrants) || []) as Record<string, unknown>[]) as ResumeData["researchGrants"],
    editorialActivities: normalizeId(((data.editorial_activities || data.editorialActivities) || []) as Record<string, unknown>[]) as ResumeData["editorialActivities"],
    conferencePresentations: normalizeId(((data.conference_presentations || data.conferencePresentations) || []) as Record<string, unknown>[]) as ResumeData["conferencePresentations"],
    declaration: loadedText((data as unknown as Record<string, unknown>).declaration),
    declarationDate: loadedText((data as unknown as Record<string, unknown>).declarationDate) || loadedText((data as unknown as Record<string, unknown>).declaration_date),
    declarationPlace: loadedText((data as unknown as Record<string, unknown>).declarationPlace) || loadedText((data as unknown as Record<string, unknown>).declaration_place),
    customSections: withCustomFieldIds(data.customSections),
    skillCategoryOrder: loadedNames((data as unknown as Record<string, unknown>).skillCategoryOrder)
      ?? loadedNames((data as unknown as Record<string, unknown>).skill_category_order),
    coreCompetenciesDismissed: data.coreCompetenciesDismissed === true
      || (data as Record<string, unknown>).core_competencies_dismissed === true,
    // Restore templateDomain from localStorage (set when template was applied)
    templateDomain: typeof window !== 'undefined' ? localStorage.getItem(`templateDomain_${resumeId}`) || undefined : undefined,
  };
  return loadedData;
}

export const ResumeProvider = ({ children, resumeId: resumeIdProp, source }: ResumeProviderProps) => {
  const [selectedTemplate, setSelectedTemplateState] = useState<string | number | null>(() => {
    if (typeof window !== 'undefined') {
      const userEmail = localStorage.getItem('userEmail');
      const key = userEmail ? `selected_template_${userEmail}` : 'selected_template';
      const saved = localStorage.getItem(key);
      return saved || "2";
    }
    return "2";
  });

  const [enhancedAtsScore, setEnhancedAtsScore] = useState<EnhancedAtsScore>(null);
  const [enhancedSuggestions, setEnhancedSuggestions] = useState<EnhancedSuggestion[]>(() =>
    loadFixedSuggestions(resumeIdProp),
  );
  useEffect(() => {
    if (!resumeIdProp || typeof window === "undefined") return;
    const storageKey = `${FIXED_SUGGESTIONS_STORAGE_PREFIX}${resumeIdProp}`;
    // Persist the complete known issue list, not only green cards. Some apply
    // responses omit unrelated pending suggestions, and a remount must not
    // lose those manual fixes before the backend sends a complete list again.
    const storedSuggestions = enhancedSuggestions.filter(suggestion =>
      suggestion.status === "pending" || suggestion.status === "fixed",
    );
    if (storedSuggestions.length === 0) {
      localStorage.removeItem(storageKey);
      return;
    }
    // A convenience copy: a full browser storage must not crash the page. It drops other resumes' copies to make
    // room (this resume's are kept), and if it still cannot save, the saved record on the server is read on reload.
    safeSetItem(storageKey, JSON.stringify(storedSuggestions), { keepFor: resumeIdProp });
  }, [enhancedSuggestions, resumeIdProp]);
  // Guards against out-of-order apply-fix responses: each call bumps this ref;
  // a response whose id no longer matches the latest is dropped, so a slower,
  // older fix can't stomp the resume state written by a newer one.
  const latestFixRequestRef = useRef(0);
  // Fixes the server is still confirming. A fix on a resume the user has edited since the scan needs a fresh scan,
  // which takes about 15 s, and the score on screen is the last confirmed one until it answers. Counting (not a
  // boolean) keeps the flag on while a second confirmation is still running after the first one returns.
  const [scoreUpdatesInFlight, setScoreUpdatesInFlight] = useState(0);
  // The cards whose confirmation is on its way, so a card the user fixed from the editor shows "Applying..." instead of
  // an idle Fix button for the whole wait (a re-scan can take over a minute on a busy machine).
  const [confirmingSuggestionIds, setConfirmingSuggestionIds] = useState<string[]>([]);
  const trackScoreUpdate = async <T,>(work: Promise<T>, suggestionId?: string): Promise<T> => {
    setScoreUpdatesInFlight(count => count + 1);
    if (suggestionId) setConfirmingSuggestionIds(ids => [...ids, suggestionId]);
    try {
      return await work;
    } finally {
      setScoreUpdatesInFlight(count => Math.max(0, count - 1));
      if (suggestionId) {
        setConfirmingSuggestionIds(ids => {
          const at = ids.indexOf(suggestionId);
          return at < 0 ? ids : [...ids.slice(0, at), ...ids.slice(at + 1)];
        });
      }
    }
  };
  // Background reloads are ordered so an older acknowledgement cannot overwrite a newer mutation snapshot.
  const latestEnhancedRefreshRef = useRef(0);

  const [resumeData, setResumeDataRaw] = useState<ResumeData>(() => {
    // ✅ If resumeId is provided, don't use localStorage (we'll load from backend)
    if (resumeIdProp && resumeIdProp !== 'null' && resumeIdProp !== 'undefined') {
      console.log("🔄 Resume ID provided, will load from backend:", resumeIdProp);
      return getEmptyResumeData(); // Return empty data, will be loaded from backend
    }

    // ✅ Only use localStorage for new resumes (no resumeId)
    if (typeof window !== 'undefined') {
      const savedData = localStorage.getItem('resumeData');
      if (savedData) {
        try {
          const parsed = JSON.parse(savedData);
          console.log("📥 Loaded resume data from localStorage");
          return parsed;
        } catch (error) {
          console.warn("⚠️ Failed to parse localStorage data");
        }
      }
    }

    return getEmptyResumeData();
  });

  const setResumeData = setResumeDataRaw;
  // Dereferenced fresh wherever it's read (unlike a plain closure variable),
  // so syncEnhancedScore -- a useCallback memoized on [enhancedAtsScore], not
  // resumeData -- always sees the latest skills even when called synchronously
  // after a resumeData update within the same event handler chain.
  const resumeDataRef = useRef(resumeData);
  resumeDataRef.current = resumeData;
  // Category key + skill name needed to re-add a skill on Undo, keyed by the
  // "not demonstrated" suggestion id it resolved plus its skill (skillUndoKey:
  // a reused id can name two skills). Populated only at the
  // moment of deletion (Skills.tsx), since that's the only place both are
  // known together -- the skill name alone (parseable from the suggestion
  // message) isn't enough to call addSkillToEnhancedResume, which requires
  // the category too. In-memory only: lost on reload, in which case undoFix
  // falls back to its existing "no undo record" handling for these ids.
  const skillUndoInfoRef = useRef<Record<string, {
    skillName: string;
    category: string;
    removedDeductions: { section: string; deduction: ATSSectionDeduction }[];
    // The card the delete resolved: a scan can reuse its id for another issue, and Undo on that card must not
    // restore this skill (isSameIssue decides, see undoFix).
    card: Pick<EnhancedSuggestion, "id" | "message" | "before_example">;
  }>>({});
  // Item editor components deliberately keep local drafts.  This revision lets
  // the active editor remount from the canonical server snapshot after an
  // apply/save/delete response, without remounting on normal typing.
  const [enhancedDataVersion, setEnhancedDataVersion] = useState(0);
  const [serverReloadVersion, setServerReloadVersion] = useState(0);

  // Bumped by EditorTab right after a debounced autosave or an explicit Save
  // actually lands on the backend (both builder and enhanced flows). The
  // server-rendered builder preview (PreviewPanel's /download?... fetch)
  // reads this instead of resumeData directly: resumeData changes on every
  // keystroke, but /download always renders the PERSISTED resume, not the
  // request body -- keying the fetch on resumeData made it request a
  // pre-edit snapshot 1s after every edit (autosave takes 3s), so the
  // preview stayed permanently one edit behind, and brand-new entries
  // (stripped from autosave payloads until they have a backend id) never
  // appeared until an explicit Save. Keying on this version instead means
  // the preview only re-fetches once the backend actually has new data.
  const [resumeSavedVersion, setResumeSavedVersion] = useState(0);
  const bumpResumeSavedVersion = React.useCallback(() => {
    setResumeSavedVersion((version) => version + 1);
  }, []);

  const reloadResumeFromServer = React.useCallback(async (): Promise<boolean> => {
    const id = resumeIdProp;
    // an enhanced resume is a different record with its own server-authoritative flow
    if (!id || id === 'null' || id === 'undefined' || source === 'enhanced') return false;
    try {
      const [fresh, accountEmail] = await Promise.all([getResumeById(id), resolveAccountEmail()]);
      if (!fresh) return false;
      // One provider is kept while the URL goes from one resume to the next: a slow reload of resume A must not put A's
      // data into the editor after the user has moved on to B.
      if (currentResumeIdRef.current !== id) return false;
      setResumeData(buildBuilderResumeData(fresh, accountEmail, id));
      // The server changed the resume: the form-backed editors (Personal Info's form, an open section modal) rebuild
      // from it when this moves, or their next Save would send the values from before the fix and undo it.
      setEnhancedDataVersion(version => version + 1);
      // An editor still open (behind the Score tab) is keyed on this, so it remounts from the fixed data (useModalMountVersion).
      setServerReloadVersion(version => version + 1);
      // the preview image is rendered from the saved resume: ask for it again
      bumpResumeSavedVersion();
      return true;
    } catch {
      return false;
    }
  }, [resumeIdProp, source, bumpResumeSavedVersion]);

  // Helper function to return empty resume data
  function getEmptyResumeData(): ResumeData {
    return {
      personalInfo: {
        fullname: "",
        email: "",
        countryCode: "",
        phone: "",
        location: "",
        linkedinUrl: "",
        githubUrl: "",
        portfolioUrl: "",
        notice_period_days: undefined,
        work_mode: undefined,
        dateOfBirth: "",
        nationality: "",
        category: "",
        languages: "",
        titlePrefix: "",
        qualifications: ""
      },
      professionalSummary: {
        summary: "",
        targetRole: ""
      },
      education: [],
      workExperience: [],
      projects: [],
      skills: [],
      categorizedSkills: {
        programming_languages: [],
        frameworks: [],
        soft_skills: [],
        project_management: [],
        marketing_sales: [],
      },
      certifications: [],
      licenses: [],
      certificatesAndClearances: [],
      barAdmissionsAndLicenses: [],
      serviceRecord: [],
      vesselsOperated: [],
      portsExperience: [],
      seaServiceRecord: [],
      maritimeCertifications: [],
      researchGrants: [],
      editorialActivities: [],
      conferencePresentations: [],
      achievements: [],
      volunteering: [],
      references: [],
      internships: [],
      awards: [],
      hobbies: [],
      interests: [],
      languages: [],
      publications: [],
      patents: [],
      declaration: "",
      declarationDate: "",
      declarationPlace: "",
      customSections: [],
    };
  }

  // Reads user-saved font prefs from localStorage and applies them on top of current style.
  // Called after template/catalogue defaults so the user's choice always wins.
  const _reapplySavedFontPrefs = (setter: React.Dispatch<React.SetStateAction<ResumeStyle>>) => {
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      const key = userEmail ? `resumeStyle_${userEmail}` : 'resumeStyle';
      const stored = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
      if (!stored) return;
      const saved = JSON.parse(stored) as Partial<ResumeStyle>;
      const overrides: Partial<ResumeStyle> = {};
      if (saved.fontFamily) overrides.fontFamily = saved.fontFamily;
      if (saved.lineSpacing) overrides.lineSpacing = saved.lineSpacing;
      if (Object.keys(overrides).length > 0) {
        setter(prev => ({ ...prev, ...overrides }));
      }
    } catch { /* ignore */ }
  };

  const DEFAULT_RESUME_STYLE: ResumeStyle = {
    fontFamily: "arial",
    nameFontSize: "20px",
    headingFontSize: "14px",
    bodyFontSize: "10px",
    bold: false,
    italic: false,
    lineSpacing: "1.0",
    headingColor: "#1A1A1A",
    bodyColor: "#4b5563",
  };

  const [resumeStyle, setResumeStyle] = useState<ResumeStyle>(() => {
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      const key = userEmail ? `resumeStyle_${userEmail}` : 'resumeStyle';
      const stored = typeof window !== 'undefined' ? localStorage.getItem(key) : null;
      if (stored) return { ...DEFAULT_RESUME_STYLE, ...JSON.parse(stored) };
    } catch { /* ignore */ }
    return DEFAULT_RESUME_STYLE;
  });
  // Templates and catalogues still carry their own sizes; what the preview and the export print is the one type scale.
  const scaledResumeStyle = useMemo(() => withResumeTypeScale(resumeStyle), [resumeStyle]);

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [isLoadingResume, setIsLoadingResume] = useState(true);
  // One provider is kept while the URL goes from one resume to the next, and the load effect below sets the flag only
  // after the render. In that one render the id is the new resume's while resumeData is still the old one's: anything
  // that waits for the flag (the preview's changed-text baseline, which it keeps in the browser) took the old resume's
  // text as the new resume's. So the flag goes up in the same render the resume (or its source) changes.
  const [loadingOwner, setLoadingOwner] = useState(`${resumeIdProp}|${source}`);
  if (loadingOwner !== `${resumeIdProp}|${source}`) {
    setLoadingOwner(`${resumeIdProp}|${source}`);
    setIsLoadingResume(true);
  }
  // Which resume (and source) resumeData was last loaded for. The loading flag alone is not enough: a load that FAILS
  // drops the flag while resumeData still holds the previous resume, and the preview would then store that resume's
  // text as the new one's baseline.
  const [loadedDataOwner, setLoadedDataOwner] = useState<string | null>(null);
  const isResumeDataCurrent = loadedDataOwner === `${resumeIdProp}|${source}`;

  // ✅ NEW: Track if initial load is complete
  const [hasLoadedInitialData, setHasLoadedInitialData] = useState(false);

  const [completionStatus, setCompletionStatus] = useState<Record<string, boolean>>({
    "Personal Info": false,
    "Professional Summary": false,
    "Skills": false,
    "Education": false,
    "Work Experience": false,
    "Projects": false,
    "Certifications": false,
    "Licenses and Credentials": false,
    "Certificates and Clearances": false,
    "Bar Admissions and Licenses": false,
    "Achievements": false,
    "Volunteering": false,
    "Internships": false,
    "Awards": false,
    "Hobbies": false,
    "Interests": false,
    "Languages": false,
    "Publications": false,
    "References": false,
  });

  // ✅ Get career level from localStorage to set initial section order
  const getCareerLevelFromStorage = (): string | undefined => {
    try {
      if (typeof window === 'undefined') return undefined;
      const userEmail = localStorage.getItem('userEmail');
      const careerLevelKey = userEmail ? `careerLevelTemplates_${userEmail}` : 'careerLevelTemplates';
      const selectedTemplateKey = userEmail ? `selectedTemplateId_${userEmail}` : 'selectedTemplateId';

      const careerLevelStorage = localStorage.getItem(careerLevelKey);
      const appliedTemplateId = localStorage.getItem(selectedTemplateKey);

      console.warn("🔍 Getting career level - email:", userEmail, "templateId:", appliedTemplateId);
      console.warn("🔍 careerLevelStorage:", careerLevelStorage);

      if (careerLevelStorage && appliedTemplateId) {
        const careerLevels = JSON.parse(careerLevelStorage) as Array<{ id: string; name: string }>;
        const applied = careerLevels.find((t) => String(t.id) === String(appliedTemplateId));
        console.warn("🔍 Applied template found:", applied);
        if (applied?.name) {
          const templateName = applied.name.toLowerCase().trim();
          // Extract career level from template name like "Core Engineering - Fresher"
          let extractedLevel: string | undefined;

          // Canonical precedence: early career → fresher → architect → manager → lead → senior → mid
          if (templateName.includes('early') && templateName.includes('career')) {
            extractedLevel = 'early career';
          } else if (templateName.includes('fresher')) {
            extractedLevel = 'fresher';
          } else if (templateName.includes('architect')) {
            extractedLevel = 'architect';
          } else if (templateName.includes('manager')) {
            extractedLevel = 'manager';
          } else if (templateName.includes('lead')) {
            extractedLevel = 'lead';
          } else if (templateName.includes('senior')) {
            extractedLevel = 'senior-level';
          } else if (templateName.includes('mid')) {
            extractedLevel = 'mid-level';
          }

          console.warn("🔍 Extracted career level:", extractedLevel, "from template name:", applied.name);
          return extractedLevel;
        }
      }
    } catch (err) {
      console.warn("🔍 Error in getCareerLevelFromStorage:", err);
    }
    console.warn("🔍 No career level found, returning undefined");
    return undefined;
  };

  const [previewCatalogueKey, setPreviewCatalogueKey] = useState<string | null>(null);

  // Published by the editor's section list (not saved): the preview prints exactly these sections.
  const [editorMainSections, setEditorMainSections] = useState<string[] | null>(null);
  // The section order a resume starts with: its own saved order (AB#3248), or a template seed for a resume that has
  // none yet, else the career-level default. Pure: it reads and never writes.
  const initialSectionOrderFor = (id: string | undefined): string[] => {
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      const own = peekEffectiveSectionOrder(userEmail, id);
      if (own) return own;
    } catch (err) {
      console.warn("🎯 Error loading sectionOrder from localStorage:", err);
    }
    return getSectionOrder(getCareerLevelFromStorage());
  };
  const [sectionOrder, setSectionOrder] = useState<string[]>(() => initialSectionOrderFor(resumeIdProp));
  // creation/layout.tsx keeps ONE provider while the URL goes from one resume to the next, so everything below has
  // to follow the resume id the provider has NOW. The id is kept in a ref for timers and for responses that arrive
  // late, and the new resume's order is chosen during the render itself, so the previous resume's order is never
  // shown (not even for one frame) in the next resume.
  const currentResumeIdRef = useRef(resumeIdProp);
  currentResumeIdRef.current = resumeIdProp;
  // See openResume in ResumeContextType. Changed when the switch is committed (the same commit unmounts the editor), not
  // in a render React may still drop: until then the provider still holds, and shows, the resume open before.
  const opening = useRef({ owner: `${resumeIdProp}|${source}`, count: 0 });
  // (On the server, where no save is made, a layout effect would only log a warning)
  (typeof window === "undefined" ? React.useEffect : React.useLayoutEffect)(() => {
    if (opening.current.owner === `${resumeIdProp}|${source}`) return;
    opening.current = { owner: `${resumeIdProp}|${source}`, count: opening.current.count + 1 };
  }, [resumeIdProp, source]);
  const openResume = React.useCallback(() => `${opening.current.owner}#${opening.current.count}`, []);
  const [sectionOrderOwner, setSectionOrderOwner] = useState(resumeIdProp);
  if (sectionOrderOwner !== resumeIdProp) {
    setSectionOrderOwner(resumeIdProp);
    setSectionOrder(initialSectionOrderFor(resumeIdProp));
  }

  // Persist resumeStyle to localStorage so font/spacing survive page refresh
  useEffect(() => {
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      const key = userEmail ? `resumeStyle_${userEmail}` : 'resumeStyle';
      localStorage.setItem(key, JSON.stringify(resumeStyle));
    } catch { /* ignore */ }
  }, [resumeStyle]);

  // ✅ Update section order when career level changes or template is switched
  useEffect(() => {
    // If this resume has a saved order (e.g. after deleting a section), respect it
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      const own = peekEffectiveSectionOrder(userEmail, resumeIdProp);
      if (own) {
        setSectionOrder(own);
        return;
      }
    } catch { /* ignore */ }
    // No saved order — compute from career level (first visit or after clearing storage)
    const careerLevel = getCareerLevelFromStorage();
    const newOrder = getSectionOrder(careerLevel);
    setSectionOrder(newOrder);
  }, [resumeIdProp, selectedTemplate]); // Re-check when resumeId or selectedTemplate changes

  // ✅ Monitor localStorage changes for template switches (from other components)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let lastCheckTime = 0;
    const handleStorageChange = () => {
      const now = Date.now();
      if (now - lastCheckTime < 1000) return; // Only check once per second
      lastCheckTime = now;

      try {
        // This resume's saved order, if it has one. The id is read from the ref on every tick: this effect is set up
        // once, so a captured resumeIdProp would stay the FIRST resume's id and re-apply its order to the next one.
        const userEmail = localStorage.getItem('userEmail');
        const own = peekEffectiveSectionOrder(userEmail, currentResumeIdRef.current);

        if (own) {
          console.warn("📋 Storage check - loaded sectionOrder from localStorage:", own);
          setSectionOrder(own);
          return;
        }
      } catch (err) {
        console.warn("📋 Error loading sectionOrder from localStorage:", err);
      }

      // Fallback: compute from career level
      const careerLevel = getCareerLevelFromStorage();
      const newOrder = getSectionOrder(careerLevel);
      console.warn("📋 Storage check - careerLevel:", careerLevel, "newOrder:", newOrder);
      setSectionOrder(newOrder);
    };

    const interval = setInterval(handleStorageChange, 500);
    return () => clearInterval(interval);
  }, []);

  // ✅ FIXED: Only save to localStorage AFTER initial load is complete
  useEffect(() => {
    if (typeof window !== 'undefined' && hasLoadedInitialData && resumeData) {
      try {
        localStorage.setItem('resumeData', JSON.stringify(resumeData));
      } catch (error) {
        // Failed to save resume data to localStorage
      }
    }
  }, [resumeData, hasLoadedInitialData]);

  // ✅ NEW: Save data before page unload (backup save)
  useEffect(() => {
    if (typeof window !== 'undefined' && hasLoadedInitialData) {
      const handleBeforeUnload = () => {
        try {
          localStorage.setItem('resumeData', JSON.stringify(resumeData));
          // // console.log("💾 Resume data backup saved before unload");
        } catch (error) {
          // // console.error("❌ Failed to backup save resume data:", error);
        }
      };

      window.addEventListener('beforeunload', handleBeforeUnload);
      return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }
  }, [resumeData, hasLoadedInitialData]);

  // Template persistence
  useEffect(() => {
    if (selectedTemplate !== null) {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      const key = userEmail ? `selected_template_${userEmail}` : 'selected_template';
      safeSetItem(key, String(selectedTemplate));
    }
  }, [selectedTemplate]);

  const setSelectedTemplate = async (id: string | number | null) => {
    setSelectedTemplateState(id);
    const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
    const key = userEmail ? `selected_template_${userEmail}` : 'selected_template';
    if (id !== null) {
      safeSetItem(key, String(id));
    } else {
      localStorage.removeItem(key);
    }
  };

  // ✅ Parallelize template initialization and resume loading for better performance
  useEffect(() => {
    // Set when this effect is replaced (another resume or source) or the provider unmounts. A load that finishes after
    // that must not write anything: it would put the previous resume's data and order into the one on screen.
    let cancelled = false;
    const initializeBuilder = async () => {
      // ✅ Use resumeId from prop (URL param) instead of localStorage
      const resumeId = resumeIdProp;

      if (!resumeId || resumeId === 'null' || resumeId === 'undefined') {
        setLoadedDataOwner(`${resumeIdProp}|${source}`);
        setIsLoadingResume(false);
        setHasLoadedInitialData(true);
        return;
      }

      try {
        setIsLoadingResume(true);

        // ✅ Check for cached resume data first (for instant loading after creation)
        const cachedRaw = typeof window !== 'undefined' ? localStorage.getItem("cached_resume_data") : null;
        let data;

        if (cachedRaw) {
          try {
            const cached = JSON.parse(cachedRaw);
            // Only use cache if it belongs to this exact resumeId
            if (cached?.resumeId === resumeId) {
              data = cached.data;
              localStorage.removeItem("cached_resume_data");
            } else {
              // Stale cache for a different resume — discard and fetch fresh
              localStorage.removeItem("cached_resume_data");
            }
          } catch {
            localStorage.removeItem("cached_resume_data");
          }
        }

        // ✅ Parallelize API calls: fetch template and resume data simultaneously
        // The account email scopes the applied career-level template, i.e. the
        // domain the skills are mapped for (same source as PreviewPanel).
        const [defaultTemplateData, resumeData, accountEmail] = await Promise.all([
          (async () => {
            try {
              const { getDefaultTemplate } = await import("@/modules/candidate-features/resume-core/doors/resumeApi");
              return await getDefaultTemplate();
            } catch (error) {
              console.warn("Failed to fetch default template, will use fallback", error);
              return null;
            }
          })(),
          (async () => {
            // For enhanced resumes, always fetch from API — cached data is flat
            // (no enhanced_data / ats_score) and would break the score tab on first load.
            if (data && source !== "enhanced") return data;
            if (source === "enhanced") {
              return await getEnhancedResume(resumeId);
            } else {
              return await getResumeById(resumeId);
            }
          })(),
          resolveAccountEmail(),
        ]);

        // The user moved to another resume while this one was loading: leave the screen to the newer load.
        if (cancelled) return;

        // Process resume data
        let processedData;
        // The persisted enhanced-resume endpoint returns `enhanced_data`, while
        // the ATS apply/enhance flow returns the same resume under
        // `enhancer_state.resume`. Both are valid enhanced-resume snapshots.
        // Treating the latter as an ordinary builder response leaves all mapped
        // fields undefined and produces an empty editor/preview.
        const enhancedResponse = resumeData as unknown as Record<string, unknown> | undefined;
        const enhancerState = enhancedResponse?.enhancer_state as Record<string, unknown> | undefined;
        const enhancedPayload = (
          enhancedResponse?.enhanced_data
          ?? enhancerState?.resume
          ?? enhancedResponse?.enhanced_resume
        ) as Record<string, unknown> | undefined;
        if (source === "enhanced" && enhancedPayload) {
          // The server's top-level enhanced_data is the canonical resume. Do
          // not overlay the old enhanced_sections transport wrapper here: a
          // legacy wrapper can retain a project that was already deleted from
          // the database and make it reappear only in the browser.
          const enhancedDataWithFallback = {
            ...enhancedPayload,
            enhancer_state: enhancerState,
          };
          const mapped = mapParserOutputToBuilderData(enhancedDataWithFallback);
          processedData = {
            ...mapped,
            id: resumeData.id ?? resumeId,
            region: isResumeRegion((resumeData as { region?: unknown }).region) ? (resumeData as { region: ResumeRegion }).region : undefined,
            personalInfo: {
              ...mapped.personalInfo,
              fullname: mapped.personalInfo?.fullname || resumeData.display_name || "",
            },
          };
          // A completed ATS rescan can be cached before the enhanced-resume
          // read model catches up. Use only a cache payload tied to this exact
          // enhanced resume so findings cannot leak between resumes.
          const cachedAtsAnalysis = (() => {
            try {
              const raw = localStorage.getItem("atsAnalysisData");
              if (!raw) return undefined;
              const cached = JSON.parse(raw) as Record<string, unknown>;
              return cached.enhanced_resume_id === resumeIdProp ? cached : undefined;
            } catch { return undefined; }
          })();
          const cachedEnhancerState = cachedAtsAnalysis?.enhancer_state as Record<string, unknown> | undefined;
          const resolvedAtsScore = resumeData.ats_score
            ?? enhancerState?.ats_breakdown
            ?? cachedAtsAnalysis?.ats_score
            ?? cachedEnhancerState?.ats_breakdown
            ?? null;
          const loadedAtsDisplay =
            (resumeData.ats_display as { score?: number; sections?: unknown[] } | undefined) ??
            (enhancerState as { ats_display?: { score?: number; sections?: unknown[] } } | undefined)?.ats_display ??
            (cachedAtsAnalysis?.ats_display as { score?: number; sections?: unknown[] } | undefined) ??
            (cachedEnhancerState?.ats_display as { score?: number; sections?: unknown[] } | undefined);
          let normalizedLoadedScore = loadedAtsDisplay
            ? buildScoreFromAtsDisplay(loadedAtsDisplay, resolvedAtsScore)
            : resolvedAtsScore;
          // Backfill the missing-section deduction for records deleted before
          // reversible section scoring was introduced. Their persisted row is
          // already 0%, but older code stored deductions: [], which left no
          // explanation and no Fix Now action after reload.
          if (normalizedLoadedScore?.section_breakdown) {
            const sectionDataByToken: Record<string, unknown> = {
              projects: mapped.projects,
              certifications: mapped.certifications,
              internships: mapped.internships,
              workexperience: mapped.workExperience,
              experience: mapped.workExperience,
              achievements: mapped.achievements,
              awards: mapped.awards,
              volunteering: mapped.volunteering,
              education: mapped.education,
              languages: mapped.languages,
            };
            const missingMessages: Record<string, string> = {
              projects: "Add at least one project that demonstrates relevant skills and measurable results.",
              certifications: "Add at least one certification relevant to your role.",
              internships: "Add at least one internship or practical experience entry.",
              workexperience: "Add at least one relevant work experience entry.",
              experience: "Add at least one relevant work experience entry.",
              achievements: "Add at least one relevant achievement.",
              awards: "Add at least one relevant award.",
              volunteering: "Add at least one volunteering experience.",
              education: "Add at least one education entry.",
              languages: "Add at least one language and proficiency level.",
            };
            const restoredBreakdown = Object.fromEntries(
              Object.entries(normalizedLoadedScore.section_breakdown as Record<string, ATSSectionScore>).map(([name, section]) => {
                const token = name.toLowerCase().replace(/[^a-z0-9]/g, "");
                const data = sectionDataByToken[token];
                const percentage = section.percentage ?? 0;
                if (percentage > 0 || !Array.isArray(data) || data.length > 0 || section.deductions?.length) {
                  return [name, section];
                }
                const message = missingMessages[token] ?? `Add content to the ${name} section.`;
                return [name, {
                  ...section,
                  deductions: [{
                    id: `section-deleted-${token}`,
                    penalty: Number(section.weight ?? 0),
                    message,
                    after_example: message,
                  }],
                }];
              }),
            );
            normalizedLoadedScore = {
              ...normalizedLoadedScore,
              section_breakdown: restoredBreakdown,
            };
          }
          if (normalizedLoadedScore) {
            // A score snapshot is one atomic value: headline and section rows
            // must come from the same ats_display calculation. Previously only
            // the headline was refreshed, leaving stale 0% section bars.
            setEnhancedAtsScore(normalizedLoadedScore);
          }
          // The enhancer's suggestion list is authoritative: unlike section
          // deductions it carries whether a fix is `auto` or `manual`.
          // Derive cards from deductions only for legacy responses that do
          // not include a suggestions list at all.
          const currentServerSuggestions = mergeEnhancedSuggestions(
            resumeData.suggestions,
            (enhancerState as { suggestions?: EnhancedSuggestion[] } | undefined)?.suggestions,
            normalizedLoadedScore?.suggestions,
            cachedAtsAnalysis?.suggestions,
            (cachedAtsAnalysis?.ats_breakdown as { suggestions?: EnhancedSuggestion[] } | undefined)?.suggestions,
            cachedEnhancerState?.suggestions,
            (cachedEnhancerState?.ats_breakdown as { suggestions?: EnhancedSuggestion[] } | undefined)?.suggestions,
            loadedAtsDisplay,
          );
          const serverSuggestions = currentServerSuggestions.length > 0
            ? currentServerSuggestions
            : suggestionsFromSectionBreakdown(resolvedAtsScore);
          // The stored score/suggestion snapshot is never rescored after a
          // skill delete (see resolveRemovedSkillDeductions), so a fresh
          // load can still surface a "not demonstrated" card for a skill the
          // freshly-fetched resume (mapped) no longer has at all.
          const loadedSkillNames = currentSkillNames(mapped as unknown as ResumeData);
          const autoFixedCards = autoFixedCardsFromLedger((resumeData as { applied_fixes?: unknown } | undefined)?.applied_fixes);
          if (serverSuggestions.length > 0) {
            // This is the full enhancer GET on load -- the one case where a
            // previously-pending card (including one just re-seeded from
            // localStorage) that the server no longer lists really has been
            // resolved. See reconcileServerSuggestions' dropMissingPending
            // parameter.
            // The server's applied-fix ledger (when it sent one) says which cards are
            // really fixed; a green card the browser kept that it does not list is stale.
            const loadedLedger = (resumeData as { applied_fixes?: unknown } | undefined)?.applied_fixes;
            const hasLoadedLedger = Array.isArray(loadedLedger);
            const loadedApplied = new Map<string, boolean>();
            if (hasLoadedLedger) {
              for (const item of loadedLedger as unknown[]) {
                const fix = item && typeof item === "object" ? item as Record<string, unknown> : undefined;
                if (typeof fix?.suggestion_id === "string" && fix.suggestion_id) {
                  loadedApplied.set(fix.suggestion_id, fix.undo_available !== false);
                }
              }
            }
            setEnhancedSuggestions(previous => reconcileServerSuggestions(
              withAutoFixedCards(previous, autoFixedCards),
              resolveRemovedSkillDeductions(
                serverSuggestions,
                loadedSkillNames,
                (id, skill) => Boolean(skillUndoInfoRef.current[skillUndoKey(id, skill)]),
              ),
              hasLoadedLedger ? loadedApplied : undefined,
              false,
              false,
              true,
              new Set(),
              undefined,
              hasLoadedLedger,
            ));
          } else {
            // A score-only or partial refresh is not evidence that every
            // pending recommendation was resolved. Keep the known server-
            // issued cards so an auto fix cannot erase unrelated manual fixes.
            setEnhancedSuggestions(previous => withAutoFixedCards(previous, autoFixedCards));
          }
        } else {
          processedData = resumeData || data;
        }

        // ✅ Set default template (with fallback to clean_simple)
        const { TEMPLATE_DEFAULT_STYLES, STYLE_CATALOGUES } = await import("../_utils/templateStyles");
        // The check above ran before this await: the user may have moved to another resume while the module loaded,
        // and the template, styles, data and section order below are all writes into the provider.
        if (cancelled) return;
        try {
          // The enhanced record owns its initial template. Fall back to the
          // application default only for legacy records that predate it.
          const persistedTemplateId = (resumeData as { template_id?: unknown } | undefined)?.template_id;
          const templateId = String(
            (typeof persistedTemplateId === "string" && persistedTemplateId.trim())
              ? persistedTemplateId
              : (defaultTemplateData?.template_id || defaultTemplateData?.id || "clean_simple"),
          );
          await setSelectedTemplate(templateId);

          // Apply template defaults for styling
          const defaults = TEMPLATE_DEFAULT_STYLES[templateId];
          if (defaults) setResumeStyle(prev => ({ ...prev, ...defaults }));

          // Apply catalogue color/font overrides on top
          const selectedCatalogue = typeof window !== 'undefined' ? localStorage.getItem('selected_catalogue') : null;
          if (selectedCatalogue && STYLE_CATALOGUES[selectedCatalogue]) {
            setResumeStyle(prev => ({ ...prev, ...STYLE_CATALOGUES[selectedCatalogue].style }));
          }
          // Apply user-picked custom colour (from browse-templates colour picker).
          // Eclipse → sectionHeaderBg; all others → accentColor (section names use accentColor ?? headingColor,
          // so headingColor stays #000000 and role/degree titles remain black).
          if (typeof window !== 'undefined' && selectedCatalogue) {
            if (selectedCatalogue === 'eclipse') {
              const sectionBg = localStorage.getItem('selected_section_bg');
              // Clear accentColor so Eclipse-specific sectionHeaderBg doesn't coexist with a stale accent
              setResumeStyle(prev => ({ ...prev, sectionHeaderBg: sectionBg ?? undefined, accentColor: undefined }));
            } else {
              const accent = localStorage.getItem(`selected_color_${selectedCatalogue}`);
              // Clear sectionHeaderBg so a previous Eclipse session's value doesn't bleed into other catalogues
              setResumeStyle(prev => ({ ...prev, accentColor: accent ?? undefined, sectionHeaderBg: undefined }));
            }
          }
          // Re-apply user's saved font/spacing — must come last so template defaults don't overwrite them
          _reapplySavedFontPrefs(setResumeStyle);
        } catch {
          await setSelectedTemplate("clean_simple");
          const defaults = TEMPLATE_DEFAULT_STYLES["clean_simple"];
          if (defaults) setResumeStyle(prev => ({ ...prev, ...defaults }));

          // Apply catalogue if selected
          const selectedCatalogue = typeof window !== 'undefined' ? localStorage.getItem('selected_catalogue') : null;
          if (selectedCatalogue && STYLE_CATALOGUES[selectedCatalogue]) {
            setResumeStyle(prev => ({ ...prev, ...STYLE_CATALOGUES[selectedCatalogue].style }));
          }
          if (typeof window !== 'undefined' && selectedCatalogue) {
            if (selectedCatalogue === 'eclipse') {
              const sectionBg = localStorage.getItem('selected_section_bg');
              setResumeStyle(prev => ({ ...prev, sectionHeaderBg: sectionBg ?? undefined, accentColor: undefined }));
            } else {
              const accent = localStorage.getItem(`selected_color_${selectedCatalogue}`);
              setResumeStyle(prev => ({ ...prev, accentColor: accent ?? undefined, sectionHeaderBg: undefined }));
            }
          }
          // Re-apply user's saved font/spacing — must come last so template defaults don't overwrite them
          _reapplySavedFontPrefs(setResumeStyle);
        }

        // Replaced while the template was being set: do not put this resume's data over the newer one.
        if (cancelled) return;

        // Continue with resume data processing...
        data = processedData;

        // Split combined phone (e.g. "+911234567890") into countryCode and phone
        const { countryCode: parsedCode, phoneNumber: parsedPhone } = splitPhone(data.personalInfo?.phone || "");

        // Backend may return countryCode as ISO2 ("IN") or as a dialing code ("+91").
        // Only trust the stored value when it's already a dialing code; otherwise use
        // the dialing code extracted from the E.164 phone string by splitPhone.
        const storedCodeInitial = data.personalInfo?.countryCode || "";
        const resolvedCodeInitial = storedCodeInitial.startsWith("+") ? storedCodeInitial : (parsedCode || "+91");

        // Normalize MongoDB's _id to id for all section items
        const normalizeId = <T extends Record<string, unknown>>(items: T[]): T[] =>
          items.map(item => (!item.id && item._id) ? { ...item, id: item._id } : item);

        const loadedData: ResumeData = {
          resume_id: data.id,
          // One region for every resume: the picked region wins, and this resume is corrected if it differs.
          region: regionForOpenedResume(data.id, source === "enhanced" ? "enhanced" : "builder", data.region),
          personalInfo: {
            fullname: data.personalInfo?.fullname || data.personalInfo?.name || data.personalInfo?.full_name || "",
            email: data.personalInfo?.email || "",
            countryCode: resolvedCodeInitial,
            phone: parsedPhone || "",
            location: data.personalInfo?.location || "",
            linkedinUrl: data.personalInfo?.linkedinUrl || "",
            githubUrl: data.personalInfo?.githubUrl || "",
            portfolioUrl: (data.personalInfo as Record<string, string>)?.portfolioUrl || data.personalInfo?.portifolioUrl || "",
            notice_period_days: data.personalInfo?.notice_period_days || null,
            work_mode: data.personalInfo?.work_mode || null,
            dateOfBirth: data.personalInfo?.dateOfBirth || null,
            nationality: data.personalInfo?.nationality || null,
            category: data.personalInfo?.category || null,
            languages: data.personalInfo?.languages || null,
            titlePrefix: data.personalInfo?.titlePrefix || null,
            qualifications: data.personalInfo?.qualifications || null,
            // Domain-specific fields (government / healthcare / legal / marine /
            // research). The API returns them in personalInfo; dropping them here
            // blanked the Personal Info form after every reload.
            fathersName: data.personalInfo?.fathersName || null,
            gender: data.personalInfo?.gender || null,
            maritalStatus: data.personalInfo?.maritalStatus || null,
            permanentAddress: data.personalInfo?.permanentAddress || null,
            specialisation: data.personalInfo?.specialisation || null,
            medicalRegNo: data.personalInfo?.medicalRegNo || null,
            barEnrollmentNo: data.personalInfo?.barEnrollmentNo || null,
            yearOfEnrollment: data.personalInfo?.yearOfEnrollment || null,
            courtsOfPractise: data.personalInfo?.courtsOfPractise || null,
            rank: data.personalInfo?.rank || null,
            cocNumber: data.personalInfo?.cocNumber || null,
            vesselTypes: data.personalInfo?.vesselTypes || null,
            stcwCertificates: data.personalInfo?.stcwCertificates || null,
            orcidId: data.personalInfo?.orcidId || null,
            googleScholarUrl: data.personalInfo?.googleScholarUrl || null,
            hIndex: data.personalInfo?.hIndex || null,
          },
          professionalSummary: typeof data.professionalSummary === 'string'
            ? { summary: data.professionalSummary, targetRole: "" }
            : {
              summary: data.professionalSummary?.summary || "",
              targetRole: data.professionalSummary?.targetRole || (data.professionalSummary as Record<string, string>)?.target_role || "",
            },
          education: normalizeEducationForBuilder(
            normalizeId((data.education || []) as Record<string, unknown>[]),
          ) as ResumeData["education"],
          workExperience: normalizeId((data.workExperience || []) as Record<string, unknown>[]) as ResumeData["workExperience"],
          projects: normalizeId((data.projects || []) as Record<string, unknown>[]) as ResumeData["projects"],
          // patents is required on ResumeData and defaulted to [] for a new
          // resume, but was omitted here -- so LOADING a saved resume produced
          // patents: undefined, which the Patents editor then indexed into.
          patents: normalizeId((data.patents || []) as Record<string, unknown>[]) as ResumeData["patents"],
          ...(() => {
            let categorizedSkills: CategorizedSkills;
            if (data.skills && typeof data.skills === 'object' && !Array.isArray(data.skills)) {
              // New backend format: skills is an object with camelCase keys and {id,name} arrays
              categorizedSkills = mapBackendSkillsToCategorized(data.skills, getSkillsEditorDomain(accountEmail));
            } else {
              // Legacy format: categorizedSkills with snake_case string arrays
              categorizedSkills = (data.categorizedSkills as CategorizedSkills) || { ...EMPTY_CATEGORIZED_SKILLS };
            }
            const skills = [
              ...categorizedSkills.programming_languages,
              ...categorizedSkills.frameworks,
              ...categorizedSkills.soft_skills,
              ...(categorizedSkills.project_management || []),
              ...(categorizedSkills.marketing_sales || []),
              // Domain categories mapped back from custom_skills (see mapBackendSkillsToCategorized)
              ...Object.entries(categorizedSkills)
                .filter(([k, v]) => !FLAT_SKILLS_EXCLUDED_KEYS.has(k) && Array.isArray(v) && v.every(x => typeof x === 'string'))
                .flatMap(([, v]) => v as string[]),
              ...(categorizedSkills.custom_categories || []).flatMap(c => c.skills),
            ];
            return { skills, categorizedSkills };
          })(),
          certifications: (data.certifications || []).map((cert: Record<string, string | undefined>) => ({
            id: cert.id || cert._id,
            name: cert.name || "",
            issuer: cert.issuer || cert.issuedBy || cert.issued_by || "",
            issuedBy: cert.issuedBy || cert.issuer || cert.issued_by || "",
            issueDate: cert.issueDate || cert.year || "",
            year: cert.year || cert.issueDate || "",
            expiryDate: cert.expiryDate || cert.expiry_date || "",
            credentialId: cert.credentialId || cert.credential_id || "",
          })),
          licenses: normalizeId((data.licenses || []) as Record<string, unknown>[]) as ResumeData["licenses"],
          certificatesAndClearances: normalizeId((data.certificatesAndClearances || []) as Record<string, unknown>[]) as ResumeData["certificatesAndClearances"],
          barAdmissionsAndLicenses: normalizeId((data.barAdmissionsAndLicenses || []) as Record<string, unknown>[]) as ResumeData["barAdmissionsAndLicenses"],
          achievements: normalizeId((data.achievements || []) as Record<string, unknown>[]) as ResumeData["achievements"],
          volunteering: normalizeId((data.volunteering || []) as Record<string, unknown>[]) as ResumeData["volunteering"],
          references: normalizeId((data.references || []) as Record<string, unknown>[]) as ResumeData["references"],
          internships: normalizeId((data.internships || []) as Record<string, unknown>[]) as ResumeData["internships"],
          awards: normalizeId((data.awards || []) as Record<string, unknown>[]) as ResumeData["awards"],
          hobbies: normalizeId((data.hobbies || []) as Record<string, unknown>[]) as ResumeData["hobbies"],
          interests: normalizeId((data.interests || []) as Record<string, unknown>[]) as ResumeData["interests"],
          languages: normalizeId((data.languages || []) as Record<string, unknown>[]).map(l => ({
            ...l,
            name: (l.name as string) || (l.language as string) || "",
          })) as ResumeData["languages"],
          publications: normalizeId((data.publications || []) as Record<string, unknown>[]) as ResumeData["publications"],
          serviceRecord: normalizeId(((data.service_record || data.serviceRecord) || []) as Record<string, unknown>[]) as ResumeData["serviceRecord"],
          vesselsOperated: normalizeId(((data.vessels_operated || data.vesselsOperated) || []) as Record<string, unknown>[]) as ResumeData["vesselsOperated"],
          portsExperience: normalizeId(((data.ports_experience || data.portsExperience) || []) as Record<string, unknown>[]) as ResumeData["portsExperience"],
          seaServiceRecord: normalizeId(((data.sea_service_record || data.seaServiceRecord) || []) as Record<string, unknown>[]) as ResumeData["seaServiceRecord"],
          maritimeCertifications: normalizeId(((data.maritime_certifications || data.maritimeCertifications) || []) as Record<string, unknown>[]) as ResumeData["maritimeCertifications"],
          researchGrants: normalizeId(((data.research_grants || data.researchGrants) || []) as Record<string, unknown>[]) as ResumeData["researchGrants"],
          editorialActivities: normalizeId(((data.editorial_activities || data.editorialActivities) || []) as Record<string, unknown>[]) as ResumeData["editorialActivities"],
          conferencePresentations: normalizeId(((data.conference_presentations || data.conferencePresentations) || []) as Record<string, unknown>[]) as ResumeData["conferencePresentations"],
          declaration: loadedText((data as unknown as Record<string, unknown>).declaration),
          declarationDate: loadedText((data as unknown as Record<string, unknown>).declarationDate) || loadedText((data as unknown as Record<string, unknown>).declaration_date),
          declarationPlace: loadedText((data as unknown as Record<string, unknown>).declarationPlace) || loadedText((data as unknown as Record<string, unknown>).declaration_place),
          customSections: withCustomFieldIds(data.customSections),
          skillCategoryOrder: loadedNames((data as unknown as Record<string, unknown>).skillCategoryOrder)
            ?? loadedNames((data as unknown as Record<string, unknown>).skill_category_order),
          coreCompetenciesDismissed: data.coreCompetenciesDismissed === true
            || (data as Record<string, unknown>).core_competencies_dismissed === true,
          // Restore templateDomain from localStorage (set when template was applied)
          templateDomain: typeof window !== 'undefined' ? localStorage.getItem(`templateDomain_${resumeId}`) || undefined : undefined,
        };

        // ✅ Replace data completely (don't merge with previous state)
        // This ensures new resumes start fresh without old data
        setResumeData(loadedData);
        setLoadedDataOwner(`${resumeId}|${source}`);

        // Reconcile persisted content with the render order. Optional standard
        // sections can be removed from sectionOrder, but when data is later
        // added again the backend correctly contains that data. On reload the
        // old code restored only custom section names, leaving populated
        // Certifications/Awards/Languages/etc. invisible in every template.
        // Only these optional sections and custom sections are added back. Core
        // sections (Professional Summary, Skills, Work Experience, Education,
        // Projects) are not: a saved order without one keeps it out of the editor
        // list, the preview and the export, and "Add New Sections" offers it back.
        const populatedStandardSections: Array<[string, unknown]> = [
          ["Certifications", loadedData.certifications],
          ["Internships", loadedData.internships],
          ["Achievements", loadedData.achievements],
          ["Awards", loadedData.awards],
          ["Volunteering", loadedData.volunteering],
          ["Publications", loadedData.publications],
          ["Patents", loadedData.patents],
          ["References", loadedData.references],
          ["Hobbies", loadedData.hobbies],
          ["Interests", loadedData.interests],
          ["Languages", loadedData.languages],
        ];
        // AB#3248. A resume opened without an order of its own takes a pending template seed, once (the state
        // already shows it); this is the only place a seed is claimed.
        const orderOwnerEmail = typeof window !== "undefined" ? localStorage.getItem("userEmail") : null;
        // "A removed section stays removed even if the resume still has data in it": an optional section the user
        // removed from this resume's list by hand is not added back here while it holds the entries it had then (see
        // removedSectionsKey). Other entries (added later by a fix or another device) bring it back, and a template
        // order that merely leaves a populated section out still gets it back, so data is never hidden.
        const removedByUser = peekRemovedSections(orderOwnerEmail, resumeId);
        // A section the user hid ("Hide Section") stays hidden until "Unhide Section", whatever its entries become: an
        // AI fix or another device adding an entry must not print it again behind the user's back.
        const hiddenByUser = new Set(peekHiddenSections(orderOwnerEmail, resumeId));
        const restoredSectionNames = populatedStandardSections
          .filter(([name, value]) => {
            // Entries the parser left blank (an empty object, an entry with only an id) hold nothing: such a section is not
            // "populated", or an uploaded resume would list it empty and save a layout of its own right away.
            if (!Array.isArray(value) || !value.some(hasEntryContent)) return false;
            if (!(name in removedByUser)) return true;
            if (hiddenByUser.has(name)) return false;
            if (removedByUser[name] === sectionDataFingerprint(value)) return false;
            try {
              setSectionRemoved(orderOwnerEmail, resumeId, name, null);
            } catch { /* storage is optional */ }
            return true;
          })
          .map(([name]) => name);
        restoredSectionNames.push(
          ...(loadedData.customSections || []).map(section => section.sectionName),
        );
        try {
          claimSectionOrderSeed(orderOwnerEmail, resumeId);
        } catch { /* storage is optional */ }

        // The order is saved as the resume's own order ONLY when a populated section was added to it. Saving it on
        // every load froze the order of every resume the first time it was opened, so a template chosen later was
        // never applied to it.
        if (restoredSectionNames.length > 0) {
          setSectionOrder(prev => {
            const existing = new Set(prev);
            const toAdd = restoredSectionNames.filter(name => !existing.has(name));
            if (!toAdd.length) return prev;
            const restored = [...prev, ...toAdd];
            try {
              saveSectionOrder(orderOwnerEmail, resumeId, restored);
            } catch { /* storage is optional */ }
            return restored;
          });
        }

        // Restore completionStatus entries so custom sections count correctly.
        if (loadedData.customSections && loadedData.customSections.length > 0) {

          setCompletionStatus(prev => {
            const updated = { ...prev };
            loadedData.customSections!.forEach(cs => {
              if (!(cs.sectionName in updated)) {
                // Mark complete only if section has fields and all are filled
                const isComplete = cs.fields.length > 0 && cs.fields.every(field => {
                  if (field.fieldType === 'list') return (field.value as string[]).some(v => v.trim() !== '');
                  return String(field.value).trim() !== '';
                });
                updated[cs.sectionName] = isComplete;
              }
            });
            return updated;
          });
        }

        toast.success("Resume loaded successfully!");

      } catch (error) {
        if (cancelled) return;
        // // console.error("❌ Failed to load resume:", error);
        toast.error("Failed to load resume data");
      } finally {
        // A replaced load leaves the loading flags to the load that replaced it.
        if (!cancelled) {
          setIsLoadingResume(false);
          setHasLoadedInitialData(true); // ✅ Mark as loaded after backend attempt
        }
      }
    };

    initializeBuilder();
    return () => {
      cancelled = true;
    };
  }, [resumeIdProp, source]); // Re-run when resumeId or source changes

  useEffect(() => {
    setLastUpdated(new Date());
  }, [resumeData]);

  const getCompletionPercentage = (): number => {
    const totalSections = Object.keys(completionStatus).length;
    const completedSections = Object.values(completionStatus).filter(Boolean).length;
    return totalSections > 0 ? Math.round((completedSections / totalSections) * 100) : 0;
  };

  const addCustomSection = (section: CustomSection) => {
    setResumeData(prev => ({
      ...prev,
      customSections: [...(prev.customSections || []), section],
    }));
    // Add to completionStatus so it counts in the progress ring
    setCompletionStatus(prev => ({ ...prev, [section.sectionName]: false }));
  };

  const removeCustomSection = (id: string) => {
    const sectionToRemove = resumeData.customSections?.find(s => s.id === id);
    if (sectionToRemove) {
      setCompletionStatus(prev => {
        const next = { ...prev };
        delete next[sectionToRemove.sectionName];
        return next;
      });
    }
    setResumeData(prev => ({
      ...prev,
      customSections: (prev.customSections || []).filter(s => s.id !== id),
    }));
  };

  const addCustomField = (sectionId: string, fieldName: string, fieldType: CustomField["fieldType"]) => {
    const newField: CustomField = {
      id: `field_${Date.now()}`,
      fieldName,
      fieldType,
      value: fieldType === "list" ? [] : "",
    };
    setResumeData(prev => ({
      ...prev,
      customSections: (prev.customSections || []).map(s =>
        s.id === sectionId ? { ...s, fields: [...s.fields, newField] } : s
      ),
    }));
  };

  const updateCustomFieldValue = (sectionId: string, fieldId: string, value: string | string[]) => {
    setResumeData(prev => ({
      ...prev,
      customSections: (prev.customSections || []).map(s =>
        s.id === sectionId
          ? { ...s, fields: s.fields.map(f => f.id === fieldId ? { ...f, value } : f) }
          : s
      ),
    }));
  };

  const deleteCustomField = (sectionId: string, fieldId: string) => {
    setResumeData(prev => ({
      ...prev,
      customSections: (prev.customSections || []).map(s =>
        s.id === sectionId ? { ...s, fields: s.fields.filter(f => f.id !== fieldId) } : s
      ),
    }));
  };

  // Converts a top-level ats_display block (returned by apply_fix when ats_breakdown is absent)
  // into an ATSScore object compatible with enhancedAtsScore state.
  const buildScoreFromAtsDisplay = (
    atsDisplay: { score?: number; sections?: unknown[] } | undefined,
    current: ATSScore | null,
  ): ATSScore | null => {
    if (!atsDisplay) return current;
    type AtsSection = {
      name?: string; section?: string;
      percentage?: number; score_pct?: number; score?: number;
      raw_score?: number; weighted_pts?: number;
      max_raw_score?: number; max_pts?: number; weight?: number;
      deductions?: Array<{ id: string; penalty_pts?: number; after_example?: string; before_example?: string; fix_type?: string }>;
    };
    const sections = (atsDisplay.sections ?? []) as AtsSection[];
    const sectionBreakdown: Record<string, ATSSectionScore> = {};
    for (const sec of sections) {
      const name = sec.name ?? sec.section;
      if (!name) continue;
      const maxPoints = sec.max_pts ?? sec.max_raw_score ?? sec.weight ?? 0;
      const weightedPoints = sec.weighted_pts ?? sec.raw_score ?? 0;
      const percentage = sec.percentage ?? sec.score_pct ?? sec.score ??
        (maxPoints > 0 ? (weightedPoints / maxPoints) * 100 : 0);
      sectionBreakdown[name] = {
        raw_score: weightedPoints,
        max_raw_score: maxPoints,
        percentage,
        weight: sec.weight ?? maxPoints,
        weighted_contribution: weightedPoints,
        deductions: (sec.deductions ?? []).map(d => ({
          id: d.id,
          penalty: d.penalty_pts ?? 0,
          after_example: d.after_example,
          before_example: d.before_example,
          fix_type: d.fix_type === "auto" ? "auto" : "manual",
        })),
      };
    }
    return {
      ...(current ?? {}),
      final_score: atsDisplay.score,
      Percentage: atsDisplay.score,
      section_breakdown: Object.keys(sectionBreakdown).length > 0 ? sectionBreakdown : current?.section_breakdown,
    };
  };

  /**
   * Use server suggestions when present so fix types and server IDs survive.
   * `ats_display.sections[].deductions` is a backwards-compatible fallback.
   * Returning null means the response did not provide enough information to
   * replace the current list, whereas [] means the server confirmed no cards.
   */
  const suggestionsFromFixResponse = (
    response: EnhanceResumeResponse,
  ): EnhancedSuggestion[] | null => {
    const nestedState = response.enhancer_state as unknown as {
      suggestions?: EnhancedSuggestion[];
      ats_display?: { sections?: unknown[] };
      ats_breakdown?: { suggestions?: EnhancedSuggestion[] };
    } | undefined;
    const topLevelBreakdown = response.ats_breakdown as unknown as
      | { suggestions?: EnhancedSuggestion[] }
      | undefined;
    // The AI service returns suggestions inside ats_breakdown.  Earlier UI
    // code only read the legacy top-level/nested `suggestions` fields, so an
    // Undo response refreshed the score but left the fixed card unchanged.
    const display = response.ats_display ?? nestedState?.ats_display;
    const serverSuggestions = mergeEnhancedSuggestions(
      response.suggestions,
      nestedState?.suggestions,
      topLevelBreakdown?.suggestions,
      nestedState?.ats_breakdown?.suggestions,
      display,
    );
    const hasSuggestionSource = [
      response.suggestions,
      nestedState?.suggestions,
      topLevelBreakdown?.suggestions,
      nestedState?.ats_breakdown?.suggestions,
    ].some(Array.isArray) || hasAtsDisplaySuggestions(display);
    return hasSuggestionSource ? serverSuggestions : null;
  };

  /**
   * A fix changes the resume (a manual one saves the user's text first), so the backend scans it again and the new
   * scan can word, number or reuse suggestions differently. Say so, or the cards seem to change by
   * themselves. The id replaces the previous notice instead of stacking when several cards are confirmed.
   */
  const notifyIfScanChanged = (shown: EnhancedSuggestion[], fresh: EnhancedSuggestion[] | null): void => {
    if (!fresh) return;
    const changed = newlyOfferedSuggestions(shown, fresh).length;
    if (changed === 0) return;
    toast.info(
      `Your resume changed, so ${changed === 1 ? "1 suggestion was" : `${changed} suggestions were`} refreshed.`,
      { id: "enhancer-scan-changed", duration: 6000 },
    );
  };

  const hasExplicitSuggestionsFromFixResponse = (response: EnhanceResumeResponse): boolean => {
    const nestedState = response.enhancer_state as unknown as {
      suggestions?: unknown;
      ats_display?: AtsDisplay;
      ats_breakdown?: { suggestions?: unknown };
    } | undefined;
    const topLevelBreakdown = response.ats_breakdown as unknown as
      | { suggestions?: unknown }
      | undefined;
    const display = response.ats_display ?? nestedState?.ats_display;
    return [
      response.suggestions,
      nestedState?.suggestions,
      topLevelBreakdown?.suggestions,
      nestedState?.ats_breakdown?.suggestions,
    ].some(Array.isArray) || hasAtsDisplaySuggestions(display);
  };

  /**
   * A save only changes the resume.  A suggestion is only completed when the
   * post-apply ATS snapshot confirms that its deduction/suggestion is gone.
   *
   * This prevents the exact Summary failure where the editor saved the text,
   * but the response still contained Summary at 0%, while the UI painted its
   * card green (and subsequently moved it out of view).  `null` deliberately
   * means "the server did not give enough ATS information"; in that case we
   * keep the existing orange card instead of guessing.
   */
  const suggestionResolutionFromFixResponse = (
    response: EnhanceResumeResponse,
    suggestionId: string,
    // The card the user acted on, as it was before the request: after a re-scan the ledger can leave
    // the id out although the fix was applied (see resolutionFromLedger).
    original?: EnhancedSuggestion,
  ): boolean | null => {
    const responseData = response as unknown as Record<string, unknown>;
    // The backend's persisted applied-fix ledger is the strongest completion
    // proof. It avoids inferring success from a partial score response and is
    // exactly the same data that makes the Undo button available after reload.
    const fromLedger = resolutionFromLedger(
      responseData.applied_fixes,
      (responseData.operation as { type?: unknown } | undefined)?.type,
      suggestionId,
      original,
      suggestionsFromFixResponse(response),
    );
    if (fromLedger !== undefined) return fromLedger;
    const nestedState = responseData.enhancer_state as Record<string, unknown> | undefined;
    const sources = [
      responseData.suggestions,
      nestedState?.suggestions,
      responseData.ats_breakdown,
      nestedState?.ats_breakdown,
    ];

    let suggestionListResolution: boolean | null = null;
    for (const source of sources) {
      const suggestions = source && typeof source === "object"
        ? (source as { suggestions?: unknown }).suggestions
        : source;
      if (!Array.isArray(suggestions)) continue;
      const matching = suggestions.find(item =>
        !!item && typeof item === "object" && (item as { id?: unknown }).id === suggestionId,
      ) as { status?: unknown } | undefined;
      if (!matching) {
        suggestionListResolution = true;
        continue;
      }
      const status = typeof matching.status === "string" ? matching.status.toLowerCase() : "";
      if (!["fixed", "resolved", "applied"].includes(status)) return false;
      suggestionListResolution = true;
    }

    const candidateScores = [
      responseData.ats_score,
      responseData.ats_breakdown,
      nestedState?.ats_score,
      nestedState?.ats_breakdown,
    ];
    for (const candidate of candidateScores) {
      if (!candidate || typeof candidate !== "object") continue;
      const breakdown = (candidate as ATSScore).section_breakdown;
      if (!breakdown || Object.keys(breakdown).length === 0) continue;
      const isStillDeducted = Object.values(breakdown).some(section =>
        (section.deductions ?? []).some(deduction => deduction.id === suggestionId),
      );
      // A canonical score snapshot takes precedence over a suggestions list:
      // the two must agree before a UI card becomes green.
      return !isStillDeducted;
    }
    return suggestionListResolution;
  };

  const scoreStateFromFixResponse = (
    response: EnhanceResumeResponse,
    current: ATSScore | null,
  ): ATSScore | null => {
    const nestedState = response.enhancer_state as unknown as {
      ats_display?: { score?: number; sections?: unknown[] };
      ats_breakdown?: ATSScore;
      ats_score?: ATSScore;
    } | undefined;
    const nestedDisplay = nestedState?.ats_display;
    const atsDisplay = (
      response.ats_display as { score?: number; sections?: unknown[] } | undefined
    ) ?? nestedDisplay;
    const breakdown = response.ats_score
      ?? response.ats_breakdown
      ?? nestedState?.ats_score
      ?? nestedState?.ats_breakdown;
    const hasCanonicalBreakdown = Boolean(
      breakdown?.section_breakdown && Object.keys(breakdown.section_breakdown).length > 0,
    );

    // `ats_score.section_breakdown` is the persisted post-apply snapshot.
    // It must win over ats_display.sections: display rows can be delayed and
    // were overwriting a fresh Summary bar with its prior 0% deduction.
    if (hasCanonicalBreakdown && breakdown) {
      const displayScore = atsDisplay?.score;
      return displayScore != null
        ? { ...breakdown, final_score: displayScore, Percentage: displayScore, current_score: displayScore }
        : breakdown;
    }
    if (atsDisplay?.sections?.length) {
      return buildScoreFromAtsDisplay(atsDisplay, breakdown ?? current);
    }
    if (breakdown) return breakdown;
    return atsDisplay ? buildScoreFromAtsDisplay(atsDisplay, current) : current;
  };

  const removeEnhancedScoreSection = (sectionName: string): void => {
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const requested = normalize(sectionName);
    const aliases = requested === "workexperience"
      ? new Set(["workexperience", "experience", "professionalexperience"])
      : requested === "certificates"
        ? new Set(["certificates", "certifications"])
        : new Set([requested]);

    setEnhancedAtsScore(previous => {
      if (!previous?.section_breakdown) return previous;
      const missingSectionMessages: Record<string, string> = {
        projects: "Add at least one project that demonstrates relevant skills and measurable results.",
        certifications: "Add at least one certification relevant to your role.",
        internships: "Add at least one internship or practical experience entry.",
        workexperience: "Add at least one relevant work experience entry.",
        achievements: "Add at least one relevant achievement.",
        awards: "Add at least one relevant award.",
        volunteering: "Add at least one volunteering experience.",
        education: "Add at least one education entry.",
        languages: "Add at least one language and proficiency level.",
      };
      let removedPoints = 0;
      const sectionBreakdown = Object.fromEntries(
        Object.entries(previous.section_breakdown).map(([name, section]) => {
          if (!aliases.has(normalize(name))) return [name, section];
          const scoreAliases = section as typeof section & { weighted_pts?: number };
          const earned = section.weighted_contribution ?? section.raw_score ?? scoreAliases.weighted_pts ?? 0;
          removedPoints += typeof earned === "number" ? Math.max(0, earned) : 0;
          const sectionToken = normalize(name);
          const message = missingSectionMessages[sectionToken] ?? `Add content to the ${name} section.`;
          return [name, {
            ...section,
            _pre_delete_percentage: section.percentage,
            _pre_delete_contribution: earned,
            _pre_delete_deductions: section.deductions ?? [],
            percentage: 0,
            raw_score: 0,
            weighted_contribution: 0,
            deductions: [{
              id: `section-deleted-${sectionToken}`,
              penalty: Number(section.weight ?? 0),
              message,
              after_example: message,
            }],
          }];
        }),
      );
      const oldScore = (previous as ATSScore & { current_score?: number }).current_score
        ?? previous.final_score ?? previous.Percentage ?? 0;
      const currentScore = Math.max(0, Number((oldScore - removedPoints).toFixed(2)));
      return {
        ...previous,
        final_score: currentScore,
        Percentage: currentScore,
        current_score: currentScore,
        section_breakdown: sectionBreakdown,
      };
    });
  };

  /** Refresh the builder from the canonical resume returned by the backend. */
  const syncEnhancedResumeData = React.useCallback((
    payload: unknown,
    options?: {
      // Sections the originating request sent in full (an explicit Save --
      // see updateEnhancedResume). The response already holds their new
      // items, now carrying server ids, so re-appending the local id-less
      // copies (mergeSectionPreservingLocalIdLess) would show each new entry
      // twice and the next Save would persist the copy as a duplicate.
      savedSections?: readonly string[];
      // The response of an apply-fix or undo: the server just rewrote content,
      // so a local id-less entry may be the stale original of a reworded one
      // (see mergeSectionPreservingLocalIdLess).
      fixResponse?: boolean;
    },
  ): boolean => {
    if (!payload || typeof payload !== "object") return false;
    const response = payload as Record<string, unknown>;
    const state = response.enhancer_state && typeof response.enhancer_state === "object"
      ? response.enhancer_state as Record<string, unknown>
      : undefined;
    const enhanced = response.enhanced_resume && typeof response.enhanced_resume === "object"
      ? response.enhanced_resume as Record<string, unknown>
      : undefined;
    // Persisted enhanced_data wins over enhancer_state.resume. The latter is
    // an execution snapshot and may be older after an item was deleted through
    // the section API; preferring it would put the deleted row back on screen.
    const enhancedResume = enhanced?.enhanced_data
      ?? enhanced?.resume
      ?? (enhanced && ["personalInfo", "personal_info", "contact", "education", "projects", "internships", "work_experience"].some(key => key in enhanced)
        ? enhanced
        : undefined);
    const resume = response.enhanced_data ?? enhancedResume ?? state?.resume ?? response.resume;
    if (!resume || typeof resume !== "object") return false;

    const mapped = mapParserOutputToBuilderData({
      ...(resume as Record<string, unknown>),
      ...(state ? { enhancer_state: state } : {}),
    });
    const { countryCode: parsedCode, phoneNumber: parsedPhone } = splitPhone(
      (mapped.personalInfo?.phone as string) || ""
    );
    const storedCode = (mapped.personalInfo?.countryCode as string) || "";
    const countryCode = storedCode.startsWith("+") ? storedCode : (parsedCode || "+91");
    const rawResume = resume as Record<string, unknown>;
    const asRecord = (value: unknown): Record<string, unknown> | undefined =>
      value && typeof value === "object" ? value as Record<string, unknown> : undefined;
    const personalSources = [
      asRecord(rawResume.personalInfo),
      asRecord(rawResume.contact),
      asRecord(rawResume.personal_info),
    ].filter((value): value is Record<string, unknown> => Boolean(value));
    const socialSource = asRecord(rawResume.social_links);
    const serverField = (aliases: string[], includeSocial = false): { found: boolean; value?: unknown } => {
      for (const source of [...personalSources, ...(includeSocial && socialSource ? [socialSource] : [])]) {
        for (const alias of aliases) {
          if (Object.prototype.hasOwnProperty.call(source, alias)) {
            return { found: true, value: source[alias] };
          }
        }
      }
      return { found: false };
    };
    const serverText = (value: unknown): string => {
      if (value && typeof value === "object") {
        const record = value as Record<string, unknown>;
        return String(record.url ?? record.value ?? "");
      }
      return String(value ?? "");
    };

    setResumeData(previous => {
      const mappedInfo: Partial<ResumeData["personalInfo"]> = mapped.personalInfo ?? {};
      // A delete-fix response is authoritative. In particular `location: null`
      // means the user has undone the location fix; do not use `|| previous`
      // because that silently restores the old value in the browser.
      const pickServerValue = (value: unknown, aliases: string[], previousValue: string, includeSocial = false): string => {
        const direct = serverField(aliases, includeSocial);
        return direct.found
          ? serverText(direct.value)
          : (serverText(value) || previousValue || "");
      };
      const directPhone = serverField(["phone", "phoneNumber", "phone_number"]);
      const serverPhone = directPhone.found;
      const phoneValue = serverPhone ? serverText(directPhone.value) : String(parsedPhone || mappedInfo.phone || "");

      // This response is authoritative only for the section(s) its operation
      // actually touched, but every mapped section gets spread below --
      // preserve any local id-less (not-yet-saved) entry in every OTHER
      // section instead of losing it to that overwrite. See
      // mergeSectionPreservingLocalIdLess and ID_KEYED_ARRAY_SECTIONS.
      const previousRecord = previous as unknown as Record<string, unknown>;
      const mappedRecord = mapped as unknown as Record<string, unknown>;
      const mergedArraySections: Record<string, unknown> = {};
      const savedSections = new Set(options?.savedSections ?? []);
      for (const key of ID_KEYED_ARRAY_SECTIONS) {
        if (key in mapped && !savedSections.has(key)) {
          mergedArraySections[key] = mergeSectionPreservingLocalIdLess(
            mappedRecord[key],
            previousRecord[key],
            options?.fixResponse === true,
          );
        }
      }

      return {
        ...previous,
        ...mapped,
        ...mergedArraySections,
        // The ids a load gives fields without one: the answer has none for them either
        ...(mapped.customSections ? { customSections: withCustomFieldIds(mapped.customSections) } : {}),
        resume_id: previous.resume_id,
        personalInfo: {
          ...previous.personalInfo,
          ...mappedInfo,
          fullname: pickServerValue(mappedInfo.fullname, ["fullname", "fullName", "full_name", "name"], previous.personalInfo.fullname),
          email: pickServerValue(mappedInfo.email, ["email"], previous.personalInfo.email),
          location: pickServerValue(mappedInfo.location, ["location", "city", "address"], previous.personalInfo.location),
          phone: serverPhone
            ? splitPhone(phoneValue).phoneNumber
            : (phoneValue || previous.personalInfo.phone || ""),
          countryCode,
          linkedinUrl: pickServerValue(mappedInfo.linkedinUrl, ["linkedin", "linkedinUrl", "linkedin_url"], previous.personalInfo.linkedinUrl, true),
          githubUrl: pickServerValue(mappedInfo.githubUrl, ["github", "githubUrl", "github_url"], previous.personalInfo.githubUrl, true),
          portfolioUrl: pickServerValue(mappedInfo.portfolioUrl, ["portfolio", "portfolioUrl", "portfolio_url"], previous.personalInfo.portfolioUrl, true),
        },
      };
    });
    setEnhancedDataVersion(version => version + 1);
    return true;
  }, [setResumeData]);

  const syncEnhancedScore = React.useCallback((
    score: unknown,
    options?: EnhancedScoreSyncOptions,
  ): void => {
    if (!score || typeof score !== "object") return;

    // Update/delete endpoints have historically returned several shapes:
    // { ats_display }, { enhancer_state: { ats_breakdown, suggestions } },
    // or the ATS breakdown itself. Normalize them here so every editor action
    // replaces the score and issue list from one authoritative server snapshot.
    const response = score as Record<string, unknown>;
    const nested = [response.enhancer_state, response.enhanced_resume, response.data]
      .find((value): value is Record<string, unknown> => !!value && typeof value === "object") ?? {};
    // Prefer skills read straight off this payload (see
    // extractSkillNamesFromResumePayload's docstring for why the ref lags).
    const payloadResumeLike = response.enhanced_data ?? nested.resume ?? nested.enhanced_data ?? response.resume;
    const payloadSkillNames = extractSkillNamesFromResumePayload(payloadResumeLike);
    const atsDisplay = (response.ats_display ?? nested.ats_display) as
      | { score?: number; sections?: unknown[] }
      | undefined;
    const topLevelBreakdown = response.ats_breakdown as
      | Record<string, unknown>
      | undefined;
    const nestedBreakdown = nested.ats_breakdown as
      | Record<string, unknown>
      | undefined;
    // Keep suggestion handling aligned with the actual AI apply/delete
    // contract: its canonical list lives in ats_breakdown.suggestions.
    const serverSuggestions = mergeEnhancedSuggestions(
      response.suggestions,
      nested.suggestions,
      topLevelBreakdown?.suggestions,
      nestedBreakdown?.suggestions,
      atsDisplay,
    );
    const hasSuggestionSource = [
      response.suggestions,
      nested.suggestions,
      topLevelBreakdown?.suggestions,
      nestedBreakdown?.suggestions,
    ].some(Array.isArray) || hasAtsDisplaySuggestions(atsDisplay);
    const appliedFixLedger = Array.isArray(response.applied_fixes) ? response.applied_fixes : null;
    const hasAppliedFixLedger = appliedFixLedger !== null;
    // GET can race with an apply mutation and return an older empty ledger.
    // An empty ledger therefore clears a locally fixed card only when this is
    // an explicit server mutation snapshot (not an ordinary refresh).
    const operation = response.operation as Record<string, unknown> | undefined;
    const clearsMissingAppliedFixes = hasAppliedFixLedger && (
      operation?.type === "apply_fix"
      || operation?.type === "delete_fix"
      || typeof response.deleted_suggestion_id === "string"
    );
    const undoneSuggestionId = operation?.type === "delete_fix"
      ? (typeof operation.suggestion_id === "string" ? operation.suggestion_id : undefined)
      : undefined;
    const appliedFixes = new Map<string, boolean>();
    if (appliedFixLedger) {
      for (const item of appliedFixLedger) {
        if (!item || typeof item !== "object") continue;
        const fix = item as Record<string, unknown>;
        const id = typeof fix.suggestion_id === "string" ? fix.suggestion_id : "";
        if (id) appliedFixes.set(id, fix.undo_available !== false);
      }
    }
    const candidateBreakdown = response.ats_score ?? response.ats_breakdown
      ?? nested.ats_breakdown ?? nested.ats_score
      ?? (response.section_breakdown ? response : undefined);
    const typedScore = candidateBreakdown && typeof candidateBreakdown === "object"
      ? candidateBreakdown as ATSScore
      : undefined;
    const hasCanonicalBreakdown = Boolean(
      typedScore?.section_breakdown && Object.keys(typedScore.section_breakdown).length > 0,
    );
    // See scoreStateFromFixResponse: never let delayed presentation rows
    // replace the persisted per-section scoring snapshot.
    const nextScore = hasCanonicalBreakdown && typedScore
      ? (atsDisplay?.score != null
        ? { ...typedScore, final_score: atsDisplay.score, Percentage: atsDisplay.score, current_score: atsDisplay.score }
        : typedScore)
      : atsDisplay
        ? buildScoreFromAtsDisplay(atsDisplay, typedScore ?? enhancedAtsScore)
        : typedScore;

    if (nextScore) setEnhancedAtsScore(nextScore);

    const liveSkillNames = payloadSkillNames ?? currentSkillNames(resumeDataRef.current);
    const hasSkillUndoInfo = (id: string, skill: string) => Boolean(skillUndoInfoRef.current[skillUndoKey(id, skill)]);

    if (hasSuggestionSource) {
      const normalizedServerSuggestions = resolveRemovedSkillDeductions(
        serverSuggestions,
        liveSkillNames,
        hasSkillUndoInfo,
      );
      // Expand the saved editor section key(s) (e.g. "Education") into the
      // suggestion.section values that key's OWN data resolves (see sectionsResolvedBySave: saving Projects,
      // Internships or Work Experience does not resolve the shared ContentQuality / Leadership / Skills cards).
      const resolvedSections = new Set(
        (options?.resolvedSuggestionSections ?? []).flatMap(sectionsResolvedBySave),
      );
      setEnhancedSuggestions(previous => reconcileServerSuggestions(
        previous,
        normalizedServerSuggestions,
        appliedFixes,
        clearsMissingAppliedFixes,
        false,
        options?.isFullSnapshot === true,
        resolvedSections,
        undoneSuggestionId,
        undefined,
        (card) => isCardSettledByResume(resumeDataRef.current, card),
        // Only a reply that carries the applied-fix ledger is the restored state: an older, echo-only reply names
        // just the touched card, and an omission there proves nothing about the section's other pending cards.
        undoneSuggestionId && hasAppliedFixLedger ? previous.find(card => card.id === undoneSuggestionId)?.section : undefined,
      ));
      return;
    }
  }, [enhancedAtsScore]);

  // Item editors are shared by the normal builder and the embedded ATS Scan
  // workspace. The enhanced delete API broadcasts its post-delete snapshot so
  // every item type (projects, certificates, education, skills, etc.) refreshes
  // from the same server-owned score and deductions rather than estimating a delta.
  useEffect(() => {
    const onEnhancedResumeSync = (event: Event) => {
      const refreshVersion = ++latestEnhancedRefreshRef.current;
      const detail = (event as CustomEvent<{
        enhancedId?: string;
        payload?: unknown;
        origin?: string;
        savedSections?: unknown;
      }>).detail;
      // Enhanced resumes are identified by the URL prop. The internal resumeId
      // state is only set after creating a normal builder resume, so it is null
      // on the ATS route and previously discarded every apply/undo broadcast.
      const activeEnhancedId = resumeIdProp ?? resumeId;
      if (detail?.enhancedId !== activeEnhancedId) return;
      const payload = detail.payload as Record<string, unknown> | undefined;
      const hasScoreSnapshot = !!payload && typeof payload === "object" && [
        payload.ats_display,
        payload.ats_breakdown,
        payload.ats_score,
        (payload.enhancer_state as Record<string, unknown> | undefined)?.ats_display,
        (payload.enhancer_state as Record<string, unknown> | undefined)?.ats_breakdown,
      ].some(Boolean);
      // Autosave's own broadcast must NOT replace resumeData: resumeData is a
      // dependency of the editor's autosave-triggering effect, so syncing it
      // here re-arms another autosave the instant this one lands -- forever,
      // for as long as a section modal stays open -- and each round also
      // overwrites anything typed in the 3s window before the PATCH resolved
      // with the pre-edit server snapshot. Score/suggestions still sync from
      // autosave responses (separate state, not an autosave-effect dependency).
      // "superseded" is the answer of a list save while a later one waits: replacing resumeData with it would drop
      // that later change from the screen, and the next save would then lose it.
      const isAutosaveOrigin = detail?.origin === "autosave" || detail?.origin === "superseded";
      const savedSections = Array.isArray(detail.savedSections)
        ? detail.savedSections.filter((key): key is string => typeof key === "string")
        : undefined;
      const hasResumeSnapshot = isAutosaveOrigin ? false : syncEnhancedResumeData(payload, { savedSections });

      if (hasScoreSnapshot) {
        syncEnhancedScore(payload);
        if (hasResumeSnapshot) return;
      }
      if (isAutosaveOrigin) return;

      // A few deployed delete handlers still return 204/no body. Reload only
      // in that legacy case; it restores the same score/suggestions snapshot
      // without guessing how many points the deleted item was worth.
      if (!activeEnhancedId) return;
      void getEnhancedResume(activeEnhancedId).then((latest) => {
        if (refreshVersion !== latestEnhancedRefreshRef.current) return;
        syncEnhancedResumeData(latest);
        // A full, authoritative GET -- a pending card missing from it really
        // has been resolved. See dropMissingPending.
        syncEnhancedScore(latest, { isFullSnapshot: true });
      }).catch((error) => {
        logger.warn("Unable to refresh enhanced ATS score after deletion", error);
      });
    };
    window.addEventListener("enhanced-resume-score-sync", onEnhancedResumeSync);
    return () => window.removeEventListener("enhanced-resume-score-sync", onEnhancedResumeSync);
  }, [resumeId, resumeIdProp, syncEnhancedScore, syncEnhancedResumeData]);

  const restoreEnhancedScoreSection = (sectionName: string): void => {
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const requested = normalize(sectionName);
    const aliases = requested === "workexperience"
      ? new Set(["workexperience", "experience", "professionalexperience"])
      : requested === "certificates"
        ? new Set(["certificates", "certifications"])
        : new Set([requested]);

    setEnhancedAtsScore(previous => {
      if (!previous?.section_breakdown) return previous;
      let restoredPoints = 0;
      let changed = false;
      const sectionBreakdown = Object.fromEntries(
        Object.entries(previous.section_breakdown).map(([name, section]) => {
          if (!aliases.has(normalize(name))) return [name, section];
          const extended = section as typeof section & {
            weighted_pts?: number;
            max_pts?: number;
            _pre_delete_percentage?: number;
            _pre_delete_contribution?: number;
            _pre_delete_deductions?: typeof section.deductions;
          };
          const current = section.weighted_contribution ?? section.raw_score ?? extended.weighted_pts ?? 0;
          if (Number(current) > 0 || Number(section.percentage ?? 0) > 0) return [name, section];
          const maxPoints = section.max_raw_score ?? extended.max_pts ?? section.weight ?? 0;
          const contribution = Number(extended._pre_delete_contribution ?? maxPoints);
          const percentage = Number(extended._pre_delete_percentage ?? (contribution > 0 ? 100 : 0));
          if (contribution <= 0) return [name, section];
          restoredPoints += contribution;
          changed = true;
          const restoredDeductions = percentage >= 100
            ? []
            : (extended._pre_delete_deductions ?? section.deductions ?? [])
                .filter(d => !d.id?.startsWith("section-deleted-"));
          const restored = { ...section } as Record<string, unknown>;
          delete restored._pre_delete_percentage;
          delete restored._pre_delete_contribution;
          delete restored._pre_delete_deductions;
          return [name, {
            ...restored,
            percentage,
            raw_score: contribution,
            weighted_contribution: contribution,
            weighted_pts: contribution,
            deductions: restoredDeductions,
          }];
        }),
      );
      if (!changed) return previous;
      const oldScore = (previous as ATSScore & { current_score?: number }).current_score
        ?? previous.final_score ?? previous.Percentage ?? 0;
      const currentScore = Math.min(100, Number((Number(oldScore) + restoredPoints).toFixed(2)));
      return {
        ...previous,
        final_score: currentScore,
        Percentage: currentScore,
        current_score: currentScore,
        section_breakdown: sectionBreakdown,
      };
    });
  };

  const applyAutoFix = async (suggestionId: string, blankValue?: string | string[]): Promise<{ beforeScore: number; afterScore: number; scoreConfirmed: boolean }> => {
    // One number goes as blank_value (as it always has); a list, one for each blank, as blank_values.
    const blankNumbers = Array.isArray(blankValue) ? blankValue : null;
    if (!resumeIdProp) throw new Error("Enhanced resume is not ready. Please refresh and try again.");
    const beforeScore = getEnhancedCurrentScore(enhancedAtsScore);
    // The pending card being applied, as it is now (the response can replace its text).
    const acted = enhancedSuggestions.find(item => item.id === suggestionId && item.status !== "fixed");
    const requestId = ++latestFixRequestRef.current;
    const response = await trackScoreUpdate(applyFix({
      enhancer_state: resumeIdProp,
      suggestion_id: suggestionId,
      fix_type: "auto",
      ...(blankNumbers ? (blankNumbers.length ? { blank_values: blankNumbers } : {}) : typeof blankValue === "string" && blankValue ? { blank_value: blankValue } : {}),
    }));
    // Drop a response superseded by a newer apply-fix click (out-of-order guard).
    if (requestId !== latestFixRequestRef.current) {
      return { beforeScore, afterScore: beforeScore, scoreConfirmed: false };
    }

    // A 200 response can still mean the AI service rejected the requested
    // change (for example, an unsupported auto-fix payload). Do not mutate
    // the preview, score, or *any* cards in that case. Previously an empty
    // suggestions array from that failure response hid every pending card.
    const applyResult = response as unknown as Record<string, unknown>;
    // Repeating an already-applied suggestion is intentionally idempotent:
    // backend returns `was_applied: false, already_applied: true` and the
    // existing server snapshot. That is a completed request, not an error.
    if ((applyResult.was_applied === false && applyResult.already_applied !== true) || applyResult.success === false) {
      const reason = [applyResult.correction_applied, applyResult.error, applyResult.detail]
        .find((value): value is string => typeof value === "string" && value.trim().length > 0)
        ?? "The server could not apply this automatic fix.";
      throw new Error(reason);
    }
    // Apply and Undo must consume the same canonical resume shape.  The old
    // auto-fix-only mapper read enhancer_state.resume and could retain stale
    // values when the API also supplied enhanced_data.
    syncEnhancedResumeData(response, { fixResponse: true });
    const nextScore = scoreStateFromFixResponse(response, enhancedAtsScore);
    setEnhancedAtsScore(prev => scoreStateFromFixResponse(response, prev));
    // Replace all cards only when the server explicitly sends its suggestion
    // collection. A partial ats_display is enough to refresh score rows, but
    // it is not enough evidence that unrelated suggestions are resolved.
    const hasExplicitSuggestionList = hasExplicitSuggestionsFromFixResponse(response);
    const freshSuggestions = suggestionsFromFixResponse(response);
    notifyIfScanChanged(enhancedSuggestions, hasExplicitSuggestionList ? freshSuggestions : null);
    const resolutionConfirmed = suggestionResolutionFromFixResponse(response, suggestionId, acted);
    setEnhancedSuggestions(previous => {
      if (resolutionConfirmed !== true) {
        // Retain the original card and its order until the server confirms it.
        // This is important when an older endpoint returns a new headline score
        // but stale/missing section deductions.
        return resolutionConfirmed === false && hasExplicitSuggestionList && freshSuggestions
          ? reconcileServerSuggestions(previous, freshSuggestions, undefined, false, true)
          : previous;
      }
      return reconcileConfirmedFix(
        previous,
        freshSuggestions,
        suggestionId,
        hasExplicitSuggestionList,
        acted,
      );
    });
    // The fixed card keeps the suggestion's own text: show it with the number the user typed, as the resume has it.
    if (blankNumbers?.length || (typeof blankValue === "string" && blankValue)) {
      const fill = (text: string) => (blankNumbers ? fillMetricBlanks(text, blankNumbers) : fillMetricBlank(text, blankValue as string));
      // Only the fixed card: after a re-scan another, still-open card can carry the same id, and so can an earlier
      // finished fix of another issue (isSameIssue), whose text must keep what it had.
      setEnhancedSuggestions(previous => previous.map(item =>
        item.id !== suggestionId || item.status !== "fixed" || (acted && !isSameIssue(item, acted)) ? item : {
          ...item,
          message: fill(item.message),
          ...(typeof item.after_example === "string" ? { after_example: fill(item.after_example) } : {}),
        }));
    }
    const responseData = response as unknown as Record<string, unknown>;
    const responseState = responseData.enhancer_state as Record<string, unknown> | undefined;
    const scoreConfirmed = Boolean(
      responseData.ats_display || responseData.ats_breakdown || responseData.ats_score
      || responseState?.ats_display || responseState?.ats_breakdown || responseState?.ats_score,
    );
    return {
      beforeScore,
      afterScore: getEnhancedCurrentScore(nextScore),
      scoreConfirmed,
    };
  };

  const applyManualFix = async (suggestionId: string, value?: string, origin?: "autosave"): Promise<void> => {
    // Missing-section suggestions are generated by our own delete/reload
    // reconciliation, not by the AI service. Sending their synthetic IDs to
    // /enhance/apply can only return 404/422. The section save/autosave has
    // already persisted and rescored the populated section, so completion here
    // is a local projection cleanup only.
    // The card being fixed is the open one; a fixed card can share its (reused) id.
    const suggestion = enhancedSuggestions.find(item => item.id === suggestionId && item.status !== "fixed")
      ?? enhancedSuggestions.find(item => item.id === suggestionId);
    const suggestionMessage = suggestion?.message.toLowerCase() ?? "";
    // Only locally-created deletion deductions have no backend suggestion id.
    // Real ATS presence/count suggestions must go through /enhance/apply so the
    // backend removes the deduction, recalculates the section, persists the
    // overall score, and returns one authoritative state. Previously all
    // presence suggestions returned here after a UI-only removal, so the card
    // disappeared while the score remained unchanged and returned on reload.
    if (suggestionId.startsWith("section-deleted-")) {
      if (!value?.trim()) throw new Error("Add section content before marking this suggestion as done.");
      if (suggestion?.section.toLowerCase() === "projects") {
        const requiredMatch = suggestionMessage.match(/add(?:ing)?\s+(\d+)\s+projects?/i);
        const requiredCount = requiredMatch ? Number(requiredMatch[1]) : 1;
        if ((resumeData.projects ?? []).length < requiredCount) {
          throw new Error(`Add ${requiredCount} projects before marking this suggestion as done.`);
        }
      }
      setEnhancedSuggestions(previous => markSuggestionFixed(previous, suggestionId));
      setEnhancedAtsScore(previous => {
        if (!previous?.section_breakdown) return previous;
        return {
          ...previous,
          section_breakdown: Object.fromEntries(
            Object.entries(previous.section_breakdown).map(([name, section]) => [
              name,
              {
                ...section,
                deductions: (section.deductions ?? []).filter(d => d.id !== suggestionId),
              },
            ]),
          ),
        };
      });
      return;
    }
    if (!resumeIdProp) return;
    // The pending card being confirmed, as it is now (the response can put another problem under its id).
    const acted = enhancedSuggestions.find(item => item.id === suggestionId && item.status !== "fixed");
    const requestId = ++latestFixRequestRef.current;
    const response = await trackScoreUpdate(applyFix({
      enhancer_state: resumeIdProp,
      suggestion_id: suggestionId,
      fix_type: "manual",
      ...(value === undefined ? {} : { value }),
    }), suggestionId);
    // Drop a response superseded by a newer apply-fix click (out-of-order guard).
    if (requestId !== latestFixRequestRef.current) return;
    const applyResult = response as unknown as Record<string, unknown>;
    // See applyAutoFix: an idempotent repeat must retain its fixed card and
    // canonical snapshot rather than showing a false failure.
    if ((applyResult.was_applied === false && applyResult.already_applied !== true) || applyResult.success === false) {
      const reason = [applyResult.correction_applied, applyResult.error, applyResult.detail]
        .find((item): item is string => typeof item === "string" && item.trim().length > 0)
        ?? "The server could not apply this fix.";
      throw new Error(reason);
    }
    // Manual and automatic fixes must refresh the same canonical resume.
    // Previously only automatic fixes did this, leaving Project/Education
    // editors to render stale local arrays after a successful manual save.
    // Skip it for a fix confirmed right after an autosave PATCH (see
    // EditorTab's confirmSavedManualFixes): the section modal that just
    // autosaved is still open, so replacing resumeData here would overwrite
    // whatever the user typed in the few seconds since that PATCH was sent --
    // the exact overwrite the "autosave" origin tag on the sync event already
    // prevents for the autosave response itself. Score/suggestions still
    // sync below; only the resumeData replacement is skipped.
    if (origin !== "autosave") syncEnhancedResumeData(response, { fixResponse: true });
    {
      setEnhancedAtsScore(prev => scoreStateFromFixResponse(response, prev));
      const freshSuggestions = suggestionsFromFixResponse(response);
      const hasExplicitSuggestionList = hasExplicitSuggestionsFromFixResponse(response);
      notifyIfScanChanged(enhancedSuggestions, hasExplicitSuggestionList ? freshSuggestions : null);
      const resolutionConfirmed = suggestionResolutionFromFixResponse(response, suggestionId, acted);
      setEnhancedSuggestions(previous => {
        if (resolutionConfirmed !== true) {
          return resolutionConfirmed === false && hasExplicitSuggestionList && freshSuggestions
            ? reconcileServerSuggestions(previous, freshSuggestions, undefined, false, true)
            : previous;
        }
        return reconcileConfirmedFix(
        previous,
        freshSuggestions,
        suggestionId,
        hasExplicitSuggestionList,
        acted,
      );
      });
    }
  };

  // Skill deletion (deleteSkillFromEnhancedResume) is a lightweight endpoint
  // that only returns the updated technical_skills array -- no ats_display/
  // ats_breakdown snapshot -- so the "enhanced-resume-score-sync" listener's
  // fallback GET refresh brings back resume data but not a freshly recomputed
  // score (the backend never re-runs the AI scorer on delete). A "'X' is
  // listed but not demonstrated" suggestion is trivially resolved once X no
  // longer exists in Skills at all, so resolve it locally here instead of
  // waiting on a rescore that never happens, mirroring the existing
  // "section-deleted-" local-resolution branch in applyManualFix above.
  const resolveSkillRemovedSuggestions = (skillName: string, category?: string): void => {
    const escaped = skillName.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!escaped) return;
    const pattern = new RegExp(`^['"]${escaped}['"]\\s+is listed but not demonstrated`, "i");
    const matchingCards = enhancedSuggestions
      .filter(s => s.status !== "fixed" && s.section.toLowerCase() === "skills" && pattern.test(s.message));
    const matchingIds = matchingCards.map(s => s.id);
    if (matchingIds.length === 0) return;
    // Only the open cards of this skill: a scan can reuse their id for another issue (see isSameIssue). Marked by id
    // alone, that card turned green too, and a fixed one got its turned-off Undo back (then counted by undoFix's guard).
    setEnhancedSuggestions(previous => previous.map(suggestion =>
      suggestion.status !== "fixed" && matchingCards.some(card => isSameIssue(suggestion, card))
        ? { ...suggestion, status: "fixed" as const, undoAvailable: true }
        : suggestion));
    setEnhancedAtsScore(previous => {
      if (!previous?.section_breakdown) return previous;
      // Capture exactly what's removed (section name + full deduction
      // object) so undoSkillRemoval can put it back verbatim on Undo,
      // instead of the suggestion permanently losing its home in
      // section_breakdown -- a later background sync has no way to
      // "rediscover" a deduction that no longer exists anywhere, so an
      // earlier version of this function made Undo's local "back to
      // pending" status get silently dropped by the next sync.
      const removedBySection: { section: string; deduction: ATSSectionDeduction }[] = [];
      const sectionBreakdown = Object.fromEntries(
        Object.entries(previous.section_breakdown).map(([name, section]) => {
          const kept: ATSSectionDeduction[] = [];
          for (const d of section.deductions ?? []) {
            if (matchingIds.includes(d.id)) removedBySection.push({ section: name, deduction: d });
            else kept.push(d);
          }
          return [name, { ...section, deductions: kept }];
        }),
      );
      if (category) {
        for (const id of matchingIds) {
          skillUndoInfoRef.current[skillUndoKey(id, skillName)] = {
            skillName,
            category,
            removedDeductions: removedBySection.filter(({ deduction }) => deduction.id === id),
            card: matchingCards.find(s => s.id === id)!,
          };
        }
      }
      return { ...previous, section_breakdown: sectionBreakdown };
    });
  };

  // Restores a deleted skill for a "'X' is listed but not demonstrated"
  // card resolved via Skills deletion. Not a real /enhance/apply fix, so it
  // can't go through deleteFix/state_history -- it just re-adds the skill
  // (the same endpoint the Skills editor's own "add" uses) and flips the
  // card back to pending. Maps the api category string back to the
  // frontend's categorizedSkills bucket the same way Skills.tsx's own
  // CATEGORY_KEY_MAP does, just inverted.
  const PREDEFINED_CATEGORY_REVERSE: Record<string, string> = {
    programmingLanguages: "programming_languages",
    frameworks: "frameworks",
    softSkills: "soft_skills",
    projectManagement: "project_management",
    marketingSales: "marketing_sales",
  };
  const undoSkillRemoval = async (
    suggestionId: string,
    skillName: string,
    category: string,
    removedDeductions: { section: string; deduction: ATSSectionDeduction }[],
    card?: EnhancedSuggestion,
  ): Promise<void> => {
    if (!resumeIdProp) return;
    const { id: newSkillId } = await addSkillToEnhancedResume(resumeIdProp, category, skillName);
    delete skillUndoInfoRef.current[skillUndoKey(suggestionId, skillName)];
    setResumeData(previous => {
      const cats = previous.categorizedSkills ?? {
        programming_languages: [], frameworks: [], soft_skills: [],
        project_management: [], marketing_sales: [],
      };
      const predefinedKey = PREDEFINED_CATEGORY_REVERSE[category];
      const skillIdMap = { ...(cats.skill_id_map ?? {}) };
      if (predefinedKey) {
        const existing = (cats as unknown as Record<string, string[]>)[predefinedKey] ?? [];
        if (existing.includes(skillName)) return previous;
        if (newSkillId) skillIdMap[`${predefinedKey}:${skillName}`] = newSkillId;
        return {
          ...previous,
          categorizedSkills: { ...cats, [predefinedKey]: [...existing, skillName], skill_id_map: skillIdMap },
          skills: Array.from(new Set([...(previous.skills ?? []), skillName])),
        };
      }
      const customCategories = cats.custom_categories ?? [];
      const targetIdx = customCategories.findIndex(c => c.name === category);
      if (newSkillId) skillIdMap[`${category}:${skillName}`] = newSkillId;
      // The custom category can be genuinely gone by now: if this was the
      // LAST skill in it, a background resync after the delete may have
      // rebuilt categorizedSkills from a backend response that no longer
      // has this category at all (mapBackendSkillsToCategorized only
      // creates a custom_categories entry for categories the backend
      // actually returns). Recreate it instead of silently no-op'ing --
      // that silent failure is exactly why the skill "didn't come back".
      if (targetIdx === -1) {
        const newCategory: CustomCategory = { id: `custom_backend_${category}`, name: category, skills: [skillName] };
        return {
          ...previous,
          categorizedSkills: { ...cats, custom_categories: [...customCategories, newCategory], skill_id_map: skillIdMap },
          skills: Array.from(new Set([...(previous.skills ?? []), skillName])),
        };
      }
      if (customCategories[targetIdx].skills.includes(skillName)) return previous;
      const updatedCustom = customCategories.map((c, i) =>
        i === targetIdx ? { ...c, skills: [...c.skills, skillName] } : c
      );
      return {
        ...previous,
        categorizedSkills: { ...cats, custom_categories: updatedCustom, skill_id_map: skillIdMap },
        skills: Array.from(new Set([...(previous.skills ?? []), skillName])),
      };
    });
    // The fixed card only: a pending card under the same (reused) id is a different, still open problem.
    setEnhancedSuggestions(previous => reopenUndoneCard(previous, suggestionId, card));
    // Put the deduction(s) back exactly where resolveSkillRemovedSuggestions
    // removed them from, so the card survives the next background sync
    // instead of vanishing (nothing in section_breakdown to reconcile
    // against otherwise -- see resolveSkillRemovedSuggestions' comment).
    if (removedDeductions.length > 0) {
      setEnhancedAtsScore(previous => {
        if (!previous?.section_breakdown) return previous;
        const sectionBreakdown = { ...previous.section_breakdown };
        for (const { section, deduction } of removedDeductions) {
          const target = sectionBreakdown[section];
          if (!target) continue;
          if ((target.deductions ?? []).some(d => d.id === deduction.id)) continue;
          sectionBreakdown[section] = { ...target, deductions: [...(target.deductions ?? []), deduction] };
        }
        return { ...previous, section_breakdown: sectionBreakdown };
      });
    }
    toast.success(`'${skillName}' restored to Skills.`);
  };

  const undoFix = async (suggestionId: string, card?: EnhancedSuggestion): Promise<void> => {
    // The clicked card's own skill data (skillUndoKey): a card that names a skill uses only that skill's entry. A card
    // whose text no longer names a skill (reworded) uses the id's only entry, and only when it is the same issue as the
    // card that entry resolved (a reused id can name another, server-fixed issue: its Undo goes to the server). With no
    // card, the last written, as before.
    const idKeys = Object.keys(skillUndoInfoRef.current).filter(key => key.startsWith(`${suggestionId}\u0000`));
    const cardKey = card ? skillUndoKeyForCard(suggestionId, card.message) : null;
    const sameIssueKeys = card ? idKeys.filter(key => isSameIssue(skillUndoInfoRef.current[key].card, card)) : [];
    const skillKey = cardKey
      ? (skillUndoInfoRef.current[cardKey] ? cardKey : null)
      : card ? (sameIssueKeys.length === 1 ? sameIssueKeys[0] : null) : idKeys.pop() ?? null;
    const skillUndoInfo = skillKey ? skillUndoInfoRef.current[skillKey] : undefined;
    if (skillUndoInfo) {
      await undoSkillRemoval(
        suggestionId,
        skillUndoInfo.skillName,
        skillUndoInfo.category,
        skillUndoInfo.removedDeductions,
        card,
      );
      return;
    }
    if (!resumeIdProp) return;
    // The request names the id only, and the server undoes the LAST fix applied under it. When a scan reused the id and
    // two finished fixes of it for different issues are shown (skill-delete cards are local and not in that history),
    // the server may revert the other one while the page reopens the clicked one, so nothing is sent. Thrown, so the
    // caller shows it instead of "Fix undone".
    const serverFixedOfId = enhancedSuggestions.filter(suggestion => {
      if (!isUndoneCard(suggestion, suggestionId) || suggestion.undoAvailable === false) return false;
      const ownSkillKey = skillUndoKeyForCard(suggestionId, suggestion.message);
      return !(ownSkillKey && idKeys.includes(ownSkillKey))
        && !idKeys.some(key => isSameIssue(skillUndoInfoRef.current[key].card, suggestion));
    });
    if (serverFixedOfId.some(other => !isSameIssue(other, serverFixedOfId[0]))) {
      throw new Error("Two finished fixes share this card's id, so Undo could revert the other one. Edit the section to change it.");
    }
    const requestId = ++latestFixRequestRef.current;
    let response: EnhanceResumeResponse;
    try {
      response = await deleteFix({
        enhancer_state: resumeIdProp,
        suggestion_id: suggestionId,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      // The screenshot's HTTP 404 is a definitive backend response: this card
      // exists in the client, but its suggestion ID has no applied-history
      // record. Do not show a misleading red "Failed" button forever or keep
      // retrying the identical request. The saved resume is left untouched.
      if (/not found in applied history/i.test(message)) {
        if (requestId !== latestFixRequestRef.current) return;
        // Only the fixed card that was undone: a pending card the scan offers under the same (reused) id is a new
        // problem, and it must not turn into "Fix applied".
        setEnhancedSuggestions(previous => {
          const target = undoTargetIn(previous, suggestionId, card);
          return previous.map(suggestion =>
            isUndoneCard(suggestion, suggestionId, target)
              ? { ...suggestion, undoAvailable: false }
              : suggestion,
          );
        });
        toast.info("This saved fix has no undo record on the server. Edit the section to change it.");
        return;
      }
      throw error;
    }
    if (requestId !== latestFixRequestRef.current) return;
    const responseData = response as unknown as Record<string, unknown>;
    // Older deployed delete-fix handlers return a valid 200 payload with
    // `deleted_suggestion_id`, but no `success` flag. Treat that documented
    // response as an Undo success instead of showing the card's red Failed
    // state. New handlers return both fields.
    const didUndo = response.success === true
      || responseData.deleted_suggestion_id === suggestionId;
    if (!didUndo) {
      const reason = [responseData.message, responseData.error, responseData.detail]
        .find((item): item is string => typeof item === "string" && item.trim().length > 0)
        ?? "The server could not undo this fix.";
      throw new Error(reason);
    }
    if (didUndo) {
      // Undo returns a complete server snapshot. Use the same canonical mapper
      // as apply/delete so an old enhancer_state cannot restore a deleted item.
      syncEnhancedResumeData(response, { fixResponse: true });
      setEnhancedAtsScore(prev => scoreStateFromFixResponse(response, prev));
      // Rebuild suggestions — the deleted fix's suggestion should reappear in the fresh list
      const freshSuggestions = suggestionsFromFixResponse(response);
      // Undo reverts the FIXED card of this id. A pending card under the same (reused) id is a different, still open
      // problem (see isSameIssue): it is neither removed with the undone card nor duplicated by it.
      setEnhancedSuggestions(previous => {
        if (!freshSuggestions) return reopenUndoneCard(previous, suggestionId, card);
        const target = undoTargetIn(previous, suggestionId, card);
        return reconcileServerSuggestions(
          previous.filter(suggestion => !isUndoneCard(suggestion, suggestionId, target)),
          freshSuggestions,
          undefined, false, false, false, undefined, undefined, undefined, undefined,
          Array.isArray(response.applied_fixes)
            ? (previous.find(suggestion => isUndoneCard(suggestion, suggestionId, target))
              ?? previous.find(suggestion => suggestion.id === suggestionId))?.section
            : undefined,
        );
      });
    }
  };

  const createResume = async () => {
    try {
      const result = await httpClient.post<{ id: string }>('/resumes/', resumeData);
      setResumeId(result.data.id);
    } catch {
      // createResume failure is silent — caller handles fallback
    }
  };

  return (
    <ResumeContext.Provider
      value={{
        resumeData,
        setResumeData,
        selectedTemplate,
        setSelectedTemplate,
        resumeStyle: scaledResumeStyle,
        setResumeStyle,
        lastUpdated,
        resumeId: resumeIdProp ?? null, // ✅ Use resume ID from URL param instead of state
        createResume,
        sectionOrder,
        setSectionOrder,
        editorMainSections,
        setEditorMainSections,
        previewCatalogueKey,
        setPreviewCatalogueKey,
        completionStatus,
        setCompletionStatus,
        getCompletionPercentage,
        isLoadingResume,
        isResumeDataCurrent,
        openResume,
        resumeSource: source ?? null,
        enhancedAtsScore,
        enhancedSuggestions,
        enhancedDataVersion,
        serverReloadVersion,
        resumeSavedVersion,
        bumpResumeSavedVersion,
        reloadResumeFromServer,
        addCustomSection,
        removeCustomSection,
        addCustomField,
        updateCustomFieldValue,
        deleteCustomField,
        applyAutoFix,
        applyManualFix,
        resolveSkillRemovedSuggestions,
        undoFix,
        removeEnhancedScoreSection,
        restoreEnhancedScoreSection,
        syncEnhancedScore,
        scoreUpdating: scoreUpdatesInFlight > 0,
        confirmingSuggestionIds,
      }}
    >
      {children}
    </ResumeContext.Provider>
  );
};


export const useResume = () => {
  const context = useContext(ResumeContext);
  if (!context) throw new Error("useResume must be used inside ResumeProvider");
  return context;
};
