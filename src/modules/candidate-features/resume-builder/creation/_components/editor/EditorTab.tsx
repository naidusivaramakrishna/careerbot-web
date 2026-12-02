"use client";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { getSectionDisplayName, resolveSectionTitleContext } from "../../_utils/sectionLevelRules";
import { getAppliedCareerTemplate, useAccountEmail } from "../../../templates/_utils/activeTemplateDomain";

// Module-level constant — single source of truth for all section → backend key mapping.
// Previously duplicated three times inside the component (component body, triggerAutoSave, handleSaveForm).
const SECTION_KEY_MAP: Record<string, string> = {
  "Personal Info": "personal_info",
  "Professional Summary": "professional_summary",
  "Service Record": "service_record",
  "Skills": "skills",
  "Education": "education",
  "Work Experience": "work_experience",
  "Vessels Operated": "vessels_operated",
  "Ports Experience": "ports_experience",
  "Sea Service Record": "sea_service_record",
  "Maritime Certifications": "maritime_certifications",
  "Research Grants": "research_grants",
  "Editorial Activities": "editorial_activities",
  "Conference Presentations": "conference_presentations",
  "Projects": "projects",
  "Certifications": "certifications",
  "Licenses and Credentials": "licenses",
  "Certificates and Clearances": "certificates_and_clearances",
  "Bar Admissions and Licenses": "bar_admissions_and_licenses",
  "Achievements": "achievements",
  "Volunteering": "volunteering",
  "Internships": "internships",
  "Awards": "awards",
  "Hobbies": "hobbies",
  "Interests": "interests",
  "Languages": "languages",
  "Publications": "publications",
  "Patents": "patents",
  "References": "references",
  "Declaration": "declaration",
} as const;

/**
 * Email is account-managed by the API. Personal-info edits must preserve it
 * client-side for the preview, but must never send it as a mutable field.
 */
function omitAccountManagedEmail(
  sectionName: string,
  data: Record<string, unknown> | unknown[],
  // An enhanced resume's email belongs to the file, not the account: keep one the
  // user entered (the parser found none) so the "email missing" fix can be saved.
  keepEnteredEmail = false
): Record<string, unknown> | unknown[] {
  if (sectionName !== "Personal Info" || Array.isArray(data)) return data;
  // Only a complete address is saved: autosave fires per keystroke, and a
  // half-typed "ab" left on the resume would be stored as its email.
  if (keepEnteredEmail && isValidEmailText(data.email)) return data;
  const { email: _accountEmail, ...editableFields } = data;
  return editableFields;
}
import { useSearchParams } from "next/navigation";
import { checkNoticePeriodInput, isValidEmailText } from "./sections/PersonalInfo";
import {
  DragDropContext,
  Droppable,
  Draggable,
  DropResult,
  DroppableProvided,
  DraggableProvided,
  DraggableStateSnapshot,
} from "@hello-pangea/dnd";
import SectionItem from "./SectionItem";
import PersonalDetailsList, { type ListedItem } from "./PersonalDetailsList";
import SkillCategoryList, { SKILL_CATEGORY_DRAG } from "./SkillCategoryList";
import SummaryAIWriter from "./SummaryAIWriter";
import { ADD_BUTTON } from "./BulletList";
import { useEntrySections } from "../../_hooks/useEntrySections";
import { isCustomPointDrag, useCustomSectionList } from "../../_hooks/useCustomSectionList";
import { resumeOwner, useSaveLine } from "../../_hooks/useSaveLine";
import { useSkillList } from "../../_hooks/useSkillList";
import { duplicatedSummary } from "../../_utils/duplicateSummary";
import { SUMMARY_MAX_LENGTH } from "../../_lib/summaryLimit";
import EmptySection from "./EmptySection";
import { emptySectionText } from "../../_utils/emptySections";
import { ENTRY_SECTIONS } from "../../_utils/entrySections";
import { setSummaryPreview } from "../../_lib/summaryPreviewStore";
import ConfirmDialog from "./ConfirmDialog";
import { setPersonalHidden, useHiddenPersonal } from "../../_lib/hiddenPersonalStorage";
import { personalDetails } from "../../_utils/personalFields";
import { setContentHidden, useHiddenContent } from "../../_lib/hiddenContentStorage";
import { sectionItems, type ContentItem } from "../../_utils/sectionContent";
import { focusFormField } from "../../_utils/focusFormField";
import CircularProgress from "./CircularProgress";
import CustomSectionEditor from "./CustomSectionEditor";
import { sectionIcons } from "../../_utils/sectionsConfig";
import { buildBuilderSectionPayload, domainRequiredPersonalInfoKeys, isSectionKnownEmpty, sectionHasAnyContent, sectionHasSavedData, SECTION_STATE_KEYS } from "../../_utils/sectionPayloadKeys";
import { findCustomSectionByName, normalizeCustomSectionName } from "../../_utils/customSectionIdentity";
import { prepareEducationForPersistence } from "@/modules/candidate-features/profile/doors/educationPersistence";
import { Plus, X, LayoutGrid, ChevronDown, ChevronUp, FilePlus2, CodeXml, Copy, Pencil, Sparkles, Trash2 } from "lucide-react";
import { useResume, CustomSection } from "../../_context/ResumeContext";
import { InlineEditorContext } from "./InlineEditorContext";
import { reloadAndOpenSection, useModalMountVersion } from "../../_hooks/useModalMountVersion";
import { useSavedResumeSnapshot } from "../../_hooks/useSavedResumeSnapshot";
import { updateResume, getAllResumes, autoSaveResume, transformCustomSectionsForBackend } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { autoSaveEnhancedResume, updateEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import { getAccountEmail, getActiveTemplateDomain } from "../../../templates/_utils/activeTemplateDomain";
import { findSoftSkillSuggestion, getSectionValue, isSameCardStillPending, suggestionsToConfirm, toSuggestionSectionKey } from "../../_utils/suggestionSection";
import { confirmFailureNotice, confirmManualFixes } from "../../_utils/confirmManualFixes";
import { SKILL_ADDED_EVENT, type SkillAddedDetail } from "../../_utils/skillAddedEvent";
import { toast } from "sonner";
import logger from "@/modules/foundation/logger/doors/logger";
import { peekAddedSections, peekHiddenOffTemplate, peekRemovedSections, peekSectionOrder, saveAddedSections, saveSectionOrder, setSectionRemoved } from "../../_lib/sectionOrderStorage";
import { saveSectionTitles, useSectionTitles, type SectionTitles } from "../../_lib/sectionTitleStorage";
import { cleanSectionTitle } from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import { sectionTitleOf } from "../../_utils/sectionTitles";

/**
 * Custom sections are a collection-level resource. Enhanced-resume autosave
 * merges array entries by id, so it cannot represent an omitted section as a
 * delete and its acknowledgement does not contain the assigned ids. Use the
 * full-replace endpoint for add/delete so the returned snapshot becomes the
 * next authoritative local collection.
 */
export async function persistEnhancedCustomSections(
  enhancedId: string,
  sections: CustomSection[],
  coreCompetenciesDismissed?: boolean,
  superseded?: () => boolean,
): Promise<CustomSection[] | undefined> {
  const request = {
    enhanced_sections: {
      customSections: transformCustomSectionsForBackend(sections || []),
      // The backend flattens enhanced_sections into enhanced_data, where
      // resumeMappers reads this flag so a deleted Core Competencies section
      // is not synthesized again on the next load.
      ...(coreCompetenciesDismissed === undefined ? {} : { coreCompetenciesDismissed }),
    },
  } as Parameters<typeof updateEnhancedResume>[1];
  const response = await (superseded
    ? updateEnhancedResume(enhancedId, request, { superseded })
    : updateEnhancedResume(enhancedId, request));
  // Same reader as explicit Save, so both paths sync ids from the same keys.
  return readSyncedCustomSections(response as unknown as Record<string, unknown>, true);
}

// The entry editors that take a server reload over themselves while their form has unsaved input (onDraftChange).
const RELOAD_AWARE_SECTIONS = new Set(["Education", "Work Experience", "Projects", "Internships", "Certifications"]);

interface SectionComponentProps {
  formData: Record<string, string>;
  errors: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onBlur: (key: string, value: string) => void;
  /** Entry editors report unsaved input in their form here (useReportFormDraft). */
  onDraftChange?: (hasDraft: boolean) => void;
}

/**
 * "resume-item-deleted" listener body, pulled out of its useEffect so it's
 * directly testable. A section's delete handler (e.g. Certifications.tsx)
 * dispatches this event before calling its DELETE endpoint; this cancels a
 * QUEUED debounced autosave for that section and, if one has already fired
 * and is awaiting a response, hands its promise back via `awaitInFlight` so
 * the caller can await it -- guaranteeing DELETE is always the last request
 * to reach the backend for that section.
 */
/** Fields that are optional across every section, by a case-insensitive substring match on the field key. */
function isRequiredField(key: string): boolean {
  const lowerKey = key.toLowerCase();
  const optionalFields = [
    // Personal Info
    "linkedin url",
    "portfolio url",
    "notice_period_days",
    "work_mode",

    // General
    "currentlyworking",
    "startdate",
    "enddate",
    "date",
    "year",
    "location",

    // Work/Internship/Projects
    "link",
    "technologies",
    "description",

    // Education
    "scoretype",
    "scorevalue",

    // Certifications
    "issuedby",
    "expirydate",
    "credentialid",

    // Hobbies/Interests/Achievements
    "achievement",
    "proficiencylevel",

    // Languages (proficiency is REQUIRED, not optional)

    // Publications
    "authors",
    "url",

    // References
    "relation",
    "contact",

    // Volunteering
    "role",
  ];
  return !optionalFields.some((optional) => lowerKey.includes(optional));
}

/**
 * Whether `key` must be filled to Save the open section. Location is required in
 * Personal Info of a resume built here (the form marks it "*"); a "location" field in
 * any other section stays optional. On an ENHANCED resume it is optional too: the ATS
 * scan suggests it ("Missing location"), and it must stay removable so a user can undo
 * that fix, and so Save is not refused while they fix another Contact card. A null
 * section is the blur check, which only sees Personal Info style form keys. Exported
 * (and pulled out of the component) so the rule is directly testable without rendering
 * EditorTab.
 */
export function isFieldRequiredForSection(key: string, openModalSection: string | null, enhanced = false): boolean {
  if (key === "location") return !enhanced && (openModalSection === null || openModalSection === "Personal Info");
  return isRequiredField(key);
}

/** The active template's domain (determines which domain-specific fields are required). */
export function getActiveDomain(): string {
  // Same lookup the Personal Info form uses to decide which domain fields to show,
  // so a field that is shown as required is the one Save and blur treat as required.
  return getActiveTemplateDomain(getAccountEmail()) || '';
}

/** Whether a Personal Info field is required by the given template domain. */
export function isDomainSpecificFieldRequired(key: string, domain: string): boolean {
  const lowerKey = key.toLowerCase();
  // The same list the section tick uses, so a field is required for Save, blur and the tick alike.
  return domainRequiredPersonalInfoKeys(domain).some((f) => lowerKey.includes(f.toLowerCase()));
}

/**
 * Whether a blank Personal Info / form field should show "This field is required".
 * The one rule both Save and the on-blur check use: they used to keep separate
 * optional-field lists, and the blur copy went stale (Notice Period, Work Type
 * and Location were flagged as required while Save accepted them blank).
 */
export function isFormFieldRequired(key: string, openModalSection: string | null = null, enhanced = false): boolean {
  return isFieldRequiredForSection(key, openModalSection, enhanced) || isDomainSpecificFieldRequired(key, getActiveDomain());
}

/** Why Personal Info's Save must not send this Notice Period (the API answers 422), or null when it may. */
export function noticePeriodSaveError(formData: Record<string, unknown>): string | null {
  const check = checkNoticePeriodInput(String(formData["notice_period_days"] ?? ""));
  return check.ok ? null : check.message;
}

/** The message to show under a form field when the user leaves it, or null when it is fine. */
export function blurValidationError(key: string, value: string, enhanced = false): string | null {
  // String(): a value loaded from the API can be a number (a Notice Period of 30), which has no trim().
  const trimmed = String(value ?? "").trim();

  if (!trimmed) return isFormFieldRequired(key, null, enhanced) ? "This field is required" : null;

  // URL prefix / domain checks for LinkedIn, GitHub, Portfolio
  const hasScheme = trimmed.startsWith("http://") || trimmed.startsWith("https://");
  if (key === "linkedinUrl") {
    if (!hasScheme) return "LinkedIn URL must start with http:// or https://";
    if (!trimmed.includes("linkedin.com")) return "LinkedIn URL must be a linkedin.com address";
  } else if (key === "githubUrl") {
    if (!hasScheme) return "GitHub URL must start with http:// or https://";
    if (!trimmed.includes("github.com")) return "GitHub URL must be a github.com address";
  } else if (key === "portfolioUrl") {
    if (!hasScheme) return "Portfolio URL must start with http:// or https://";
  } else if (key === "notice_period_days") {
    // Typing cannot enter a bad value, but one loaded with the resume (e.g. "30 days" from an import) can be here.
    const check = checkNoticePeriodInput(trimmed);
    if (!check.ok) return check.message;
  }
  return null;
}

/**
 * Professional Summary autosave gate: Summary is the required field here
 * (Target Role is optional, per the editor's own "*" marker). List-based
 * sections (Education, Projects, etc.) already skip autosaving an entry
 * until it has a backend id, which keeps an incomplete/new entry out of the
 * live preview until the user explicitly saves it -- Professional Summary
 * has no id concept to gate on the same way, so without this it would
 * autosave (and update the live preview) from a Target Role edit alone
 * while Summary was still empty, silently bypassing the "required" marker.
 * Confirmed via a real report of exactly this happening.
 */
export function shouldAutoSaveProfessionalSummary(summary: string): boolean {
  return summary.trim().length > 0;
}

const FOCUSABLE_FIELD = 'input, select, textarea, [contenteditable="true"]';

/**
 * Bring the first field that shows a validation error into view and focus it,
 * so a blocked Save doesn't leave the user hunting for the empty field.
 *
 * Every section marks an invalid field the same way -- `aria-invalid` or a
 * `border-red-500` on the field (or on the box wrapping it) -- so one lookup
 * covers them all. Runs on the next frame: the sections set their error state
 * in the same tick as the validate event, so the red state isn't in the DOM yet.
 */
export function focusFirstInvalidField(root: ParentNode = document): void {
  window.requestAnimationFrame(() => {
    const byAttribute = root.querySelector<HTMLElement>('[data-section-editor] [aria-invalid="true"]');
    const byBorder = root.querySelector<HTMLElement>("[data-section-editor] .border-red-500");
    // The earlier one on the page, whichever way it is marked.
    const invalid =
      byAttribute && byBorder
        ? byAttribute.compareDocumentPosition(byBorder) & Node.DOCUMENT_POSITION_PRECEDING
          ? byBorder
          : byAttribute
        : (byAttribute ?? byBorder);
    if (!invalid) return;
    const field = invalid.matches(FOCUSABLE_FIELD)
      ? invalid
      : invalid.querySelector<HTMLElement>(FOCUSABLE_FIELD);
    const target = field ?? invalid;
    target.scrollIntoView?.({ block: "center", behavior: "smooth" });
    field?.focus({ preventScroll: true });
  });
}

export function handleStaleSectionAutosaveEvent(
  event: Event,
  ctx: {
    openModalSection: string | null;
    skipNextAutoSaveForSectionRef: React.MutableRefObject<string | null>;
    autoSaveTimerRef: React.MutableRefObject<NodeJS.Timeout | null>;
    autoSaveInFlightRef: React.MutableRefObject<Promise<void> | null>;
  },
): void {
  const detail = (event as CustomEvent<{
    section?: unknown;
    suppressNext?: unknown;
    awaitInFlight?: { promise?: Promise<void> };
  }>).detail;
  const section = detail?.section;
  if (typeof section !== "string" || section !== ctx.openModalSection) return;
  if (detail?.suppressNext === true) {
    ctx.skipNextAutoSaveForSectionRef.current = section;
  }
  if (ctx.autoSaveTimerRef.current) {
    clearTimeout(ctx.autoSaveTimerRef.current);
    ctx.autoSaveTimerRef.current = null;
  }
  // The timer above only cancels a QUEUED autosave. If one has already fired
  // and its PATCH is in flight, hand its promise back so the caller (a
  // delete handler) can await it before issuing DELETE -- otherwise that
  // stale, pre-delete PATCH can still reach the backend after DELETE and
  // resurrect the item there.
  if (detail?.awaitInFlight && ctx.autoSaveInFlightRef.current) {
    detail.awaitInFlight.promise = ctx.autoSaveInFlightRef.current;
  }
}

/**
 * Explicit Save (handleSaveForm) sends the FULL section array through a
 * full-replace endpoint, while debounced autosave sends only id-carrying
 * items through an id-merge PATCH (see triggerAutoSave above). Those are two
 * independent writers with different merge semantics, and nothing previously
 * stopped a queued/in-flight autosave -- armed by the same edit the user is
 * now explicitly saving -- from landing after Save's full-replace. That
 * interleaving is what produced duplicated/reverted rows (e.g. education
 * entries) when a field was edited and Save was clicked before the 3s
 * autosave debounce elapsed. Mirrors the "resume-item-deleted" delete-race
 * guard above: cancel a queued autosave outright, and await one already in
 * flight so it is guaranteed to land BEFORE (never after) explicit Save's
 * own full-replace PATCH.
 */
export async function awaitPendingSectionAutosave(ctx: {
  autoSaveTimerRef: React.MutableRefObject<NodeJS.Timeout | null>;
  autoSaveInFlightRef: React.MutableRefObject<Promise<void> | null>;
}): Promise<void> {
  // Loop: settling the in-flight autosave updates resumeData, which can
  // re-arm the debounce timer while we wait. Return only when nothing is
  // queued or in flight. (canArmSectionAutosave covers a re-arm that lands
  // after this returns, while the explicit Save itself is in flight.)
  // A promise already awaited counts as settled even if a caller left it in
  // the ref (EditorTab's own autosave clears it in .finally; nothing else
  // must be able to spin this loop forever).
  let awaited: Promise<void> | null = null;
  for (;;) {
    if (ctx.autoSaveTimerRef.current) {
      clearTimeout(ctx.autoSaveTimerRef.current);
      ctx.autoSaveTimerRef.current = null;
    }
    const inFlight = ctx.autoSaveInFlightRef.current;
    if (!inFlight || inFlight === awaited) return;
    awaited = inFlight;
    await inFlight;
  }
}

/** A save of the editor's list whose turn came after another resume was opened: it is not sent. */
class AnotherResumeOpened extends Error {}

/**
 * Re-entrancy lock for explicit Save, taken synchronously on click (before
 * awaitPendingSectionAutosave's network wait), so a second click and Cancel
 * are refused/disabled from the first frame.
 */
export function beginExplicitSave(ctx: {
  explicitSaveInProgressRef: React.MutableRefObject<boolean>;
  setIsSaving: (saving: boolean) => void;
}): boolean {
  if (ctx.explicitSaveInProgressRef.current) return false;
  ctx.setIsSaving(true);
  // Taken last: nothing after it can throw before handleSaveForm's try, whose
  // finally (endExplicitSave) always releases it.
  ctx.explicitSaveInProgressRef.current = true;
  return true;
}

export function endExplicitSave(ctx: {
  explicitSaveInProgressRef: React.MutableRefObject<boolean>;
  setIsSaving: (saving: boolean) => void;
}): void {
  ctx.explicitSaveInProgressRef.current = false;
  ctx.setIsSaving(false);
}

/**
 * True when the API refused the Save's DATA (HTTP 422, a VALIDATION_ERROR
 * code, or validation_errors), as opposed to a transport or server failure.
 * updateResume rethrows the axios error; updateEnhancedResume (safePatch)
 * throws an Error with the response body in `__raw` and no status.
 */
export function isServerValidationRejection(error: unknown): boolean {
  const e = error as { status?: number; response?: { status?: number; data?: unknown }; __raw?: unknown } | null | undefined;
  if ((e?.response?.status ?? e?.status) === 422) return true;
  const apiError = ((e?.response?.data ?? e?.__raw) as {
    error?: { error_code?: unknown; validation_errors?: unknown[]; details?: { validation_errors?: unknown[] } };
  } | undefined)?.error;
  return /VALIDATION_ERROR$/.test(String(apiError?.error_code ?? ""))
    || (apiError?.validation_errors?.length ?? 0) > 0
    || (apiError?.details?.validation_errors?.length ?? 0) > 0;
}

/**
 * Explicit Save cancels a QUEUED autosave before it writes. If that Save then
 * does not complete because the REQUEST failed, re-arm the autosave it
 * cancelled, or the last edits would never be persisted. Not when validation
 * refused the data, on the client or on the server: that data must not be
 * written by any path.
 */
export function restoreCancelledAutosave(ctx: {
  cancelledQueuedAutosave: boolean;
  saveSucceeded: boolean;
  /** Client validation refused the data: re-sending it via autosave would write what Save blocked. */
  blockedByValidation: boolean;
  /** What the Save request threw, if anything; a server-side validation rejection counts as blocked too. */
  saveError?: unknown;
  section: string | null;
  triggerAutoSave: (section: string) => unknown;
}): boolean {
  if (!ctx.cancelledQueuedAutosave || ctx.saveSucceeded || ctx.blockedByValidation
    || isServerValidationRejection(ctx.saveError) || !ctx.section) return false;
  ctx.triggerAutoSave(ctx.section);
  return true;
}

/**
 * Builder (non-enhanced) resume: a Save into a section the user removed from this resume's list by hand (the Score
 * tab can open one) puts it back, as the enhanced path below does. Saving clears the removal record and appends the
 * section to the render order again. Without this the load keeps the section hidden: the record matches entries by id
 * only (sectionDataFingerprint), so editing an existing entry does not change it, and preview/export never show the
 * data just saved. A section the user never removed is left alone (the builder never touched the order on Save).
 * Returns whether the section was restored.
 */
export function restoreRemovedSectionAfterBuilderSave(ctx: {
  section: string | null;
  email: string | null;
  resumeId: string | null;
  setSectionOrder: (update: (previous: string[]) => string[]) => void;
}): boolean {
  const { section, email, resumeId, setSectionOrder } = ctx;
  if (!section || !resumeId) return false;
  if (!Object.prototype.hasOwnProperty.call(peekRemovedSections(email, resumeId), section)) return false;
  setSectionRemoved(email, resumeId, section, null);
  setSectionOrder(previous => {
    if (previous.includes(section)) return previous;
    const restored = [...previous, section];
    saveSectionOrder(email, resumeId, restored);
    return restored;
  });
  return true;
}

/**
 * Give items that have no id yet the id the backend assigned to the item at
 * the same index. Shared by the autosave write-back to state and to
 * resumeDataRef, so an explicit Save that awaited that autosave sends the ids.
 */
export function mergeBackendItemIds(
  currentItems: Array<Record<string, unknown>>,
  backendItems: unknown[],
): Array<Record<string, unknown>> {
  return currentItems.map((item, idx) => {
    if (item.id || item._id) return item;
    const backend = backendItems[idx] as Record<string, unknown> | undefined;
    const bid = backend?.id || backend?._id;
    return bid ? { ...item, id: bid } : item;
  });
}

/** Autosave must not arm while an explicit Save is writing the section. */
export function canArmSectionAutosave(
  explicitSaveInProgressRef: React.MutableRefObject<boolean>,
): boolean {
  return !explicitSaveInProgressRef.current;
}

/**
 * Explicit-Save payload for a custom section. Enhanced resumes go through
 * updateEnhancedResume, which (unlike updateResume) does not transform, so
 * send the backend shape exactly as persistEnhancedCustomSections does.
 */
export function buildCustomSectionsSavePayload(
  sections: CustomSection[] | undefined,
  isEnhancedResume: boolean,
): { customSections: unknown } {
  return {
    customSections: isEnhancedResume
      ? transformCustomSectionsForBackend(sections || [])
      : sections,
  };
}

/** Custom sections (with backend ids) returned by an explicit Save. */
export function readSyncedCustomSections(
  resp: Record<string, unknown> | undefined,
  isEnhancedResume: boolean,
): CustomSection[] | undefined {
  if (!resp) return undefined;
  if (!isEnhancedResume) return resp.customSections as CustomSection[] | undefined;
  const source = (resp.enhanced_resume as Record<string, unknown> | undefined) ?? resp;
  const enhanced = source.enhanced_data as Record<string, unknown> | undefined;
  return (enhanced?.customSections ?? enhanced?.custom_sections
    ?? source.customSections ?? resp.customSections) as CustomSection[] | undefined;
}


interface Props {
  sections: { name: string; ai: boolean }[];
  extraSections: { name: string; ai: boolean }[];
  activeSection: number | null;
  formData: Record<string, string>;
  errors: Record<string, string>;
  sectionComponents: Record<string, React.FC<SectionComponentProps>>;
  handleDeleteSection: (index: number) => void;
  handleAddSection: (section: { name: string; ai: boolean }) => void;
  handleChange: (key: string, value: string) => void;
  handleBlur: (key: string, value: string) => void;
  setActiveSection: (index: number | null) => void;
  handleDragEnd: (result: DropResult) => void;
  completionStatus: Record<string, boolean>;
  onSidebarToggle?: (isOpen: boolean) => void;
  clearErrors: (fields?: string[]) => void;
  setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  pendingOpenSection?: string | null;
  pendingEditEntryIndex?: number | null;
  onClearPendingSection?: () => void;
  /** Open sections as an accordion inside the list instead of a modal dialog. */
  inline?: boolean;
  /** Panel the AI suggestions modal is drawn over (inline mode); the whole page when omitted. */
  overlayHost?: HTMLElement | null;
  /** "Hide Section" of the row menu: stop printing a section and keep its content. */
  handleHideSection?: (index: number) => void;
  /** Whether a section can be hidden (a standard section other than Personal Info). */
  canHideSection?: (sectionName: string) => boolean;
  /** The hidden sections, each with its row number in the list shown (hidden rows included), in that order. */
  hiddenSections?: { name: string; ai: boolean; at: number }[];
  /** "Go to Templates" / "Go to Style & Layouts" of the row menu: open the Customize tab on that part. */
  onGoToCustomize?: (panel: "templates" | "style") => void;
}


const EditorTab: React.FC<Props> = ({
  sections,
  extraSections,
  activeSection,
  formData,
  errors,
  sectionComponents,
  handleDeleteSection,
  handleAddSection,
  handleChange,
  handleBlur,
  handleDragEnd,
  completionStatus = {},
  onSidebarToggle,
  clearErrors,
  setErrors,
  pendingOpenSection,
  pendingEditEntryIndex,
  onClearPendingSection,
  inline = false,
  overlayHost = null,
  handleHideSection,
  canHideSection,
  hiddenSections = [],
  onGoToCustomize,
}) => {
  const nonDeletableSections = [
    "Personal Info",
    "Professional Summary",
    "Skills",
    "Education",
    // careerbot-api prints the government template's declaration whatever the section list says
    "Declaration",
  ];

  const {
    setSectionOrder,
    sectionOrder,
    selectedTemplate,
    setSelectedTemplate,
    setCompletionStatus,
    resumeData,
    setResumeData,
    resumeId: contextResumeId,
    addCustomSection,
    removeCustomSection,
    resumeSource,
    enhancedDataVersion,
    serverReloadVersion,
    removeEnhancedScoreSection,
    syncEnhancedScore,
    enhancedSuggestions,
    applyManualFix,
    bumpResumeSavedVersion,
    resumeSavedVersion,
    isLoadingResume,
    openResume,
  } = useResume();
  // Saved content only: drafts typed into an open editor must not count a section as complete.
  const savedResumeData = useSavedResumeSnapshot(resumeData, isLoadingResume, resumeSavedVersion, enhancedDataVersion);

  const [openModalSection, setOpenModalSection] = useState<string | null>(null);
  // Section titles follow the applied career-level template, as the preview renders it. Recomputed when
  // the template or the section order changes (both are set when a template is applied).
  const accountEmail = useAccountEmail();
  const sectionTitleContext = useMemo(
    () => resolveSectionTitleContext(getAppliedCareerTemplate(accountEmail), resumeData.region),
    // selectedTemplate and sectionOrder are not read here: getAppliedCareerTemplate reads localStorage, so
    // these values only tell the memo when the applied template may have changed (they change on apply).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [accountEmail, selectedTemplate, sectionOrder, resumeData.region],
  );
  const listedSectionNames = useMemo(() => sections.map((section) => section.name), [sections]);

  // Names the user gave to sections ("Rename" in the row menu), per resume. The preview and the download print the same
  // names, so this list reads them from the shared record and follows a change made anywhere (see useSectionTitles).
  const titleOverrides = useSectionTitles(accountEmail, contextResumeId);
  /** The name a section is shown under outside its own row (Add New Sections, messages): the user's, else its own. */
  const shownName = (name: string | null) => (name ? sectionTitleOf(titleOverrides, name) ?? name : "");
  const renameSection = (name: string, value: string): string | null => {
    // The downloaded file prints the name as a heading: "<" and ">" are not kept there, so they are not taken here either.
    if (/[<>]/.test(value)) return "A section name cannot contain < or >.";
    // Kept as the download prints it (control characters dropped, white space collapsed: the server's section_titles
    // cleaning), so the preview shows that heading and the check below compares the names that are printed.
    const next = cleanSectionTitle(value);
    // The name a row of the list (listed or hidden) is shown under: the user's, else the one the template gives it
    const titleOf = (sectionName: string, from: SectionTitles) =>
      sectionTitleOf(from, sectionName) ?? getSectionDisplayName(sectionName, sectionTitleContext, listedSectionNames);
    // No prototype, as the stored record: a section named "__proto__" or "constructor" is an entry like any other
    const updated: SectionTitles = Object.assign(Object.create(null), titleOverrides);
    if (!next || next === getSectionDisplayName(name, sectionTitleContext, listedSectionNames)) {
      delete updated[name];
    } else {
      // Hidden sections and those under Add New Sections count too: no two sections may answer to one name. A hidden row
      // shows the same name as a listed one (rowTitle); Add New Sections shows the section's own name (shownName).
      // A hidden section the current template does not list has no row, but it is one again under a template that lists it
      const offTemplate = peekHiddenOffTemplate(typeof window !== "undefined" ? localStorage.getItem("userEmail") : null, contextResumeId)
        .map((hiddenName) => ({ name: hiddenName }));
      const clash = [...sections, ...hiddenSections, ...offTemplate].some((section) => section.name !== name && titleOf(section.name, updated).toLowerCase() === next.toLowerCase())
        || extraSections.some((section) => section.name !== name && (sectionTitleOf(updated, section.name) ?? section.name).toLowerCase() === next.toLowerCase());
      if (clash) return "Another section already uses this name.";
      updated[name] = next;
    }
    saveSectionTitles(accountEmail, contextResumeId, updated);
    return null;
  };

  // Keys the open section editor below; stable while the same section stays
  // open, fresh on every open. See useModalMountVersion.
  // A server reload (an AI fix) remounts it from the fixed data. serverReloadVersion is undefined in partial test mocks.
  // Not while its form holds unsaved input: that editor takes the fix over itself and keeps what was typed.
  const [openFormHasDraft, setOpenFormHasDraft] = useState(false);
  // The other entry editors: when the reload left their section as it was, they stay mounted and get back the entries
  // the server never had (reloadAndOpenSection); when it changed the section, they remount and the user is told.
  const liveResumeDataRef = useRef(resumeData);
  const seenReloadRef = useRef(serverReloadVersion ?? 0);
  const openListKey = openModalSection ? SECTION_STATE_KEYS[openModalSection] : undefined;
  const openListOf = (data: unknown) => (openListKey ? (data as Record<string, unknown>)[openListKey] : undefined);
  const reloadOfOpenList = openListKey && (serverReloadVersion ?? 0) !== seenReloadRef.current
    ? reloadAndOpenSection(openListOf(liveResumeDataRef.current), openListOf(resumeData))
    : null;
  const keepOnReload = openFormHasDraft || (Boolean(reloadOfOpenList?.keep) && !RELOAD_AWARE_SECTIONS.has(openModalSection ?? ""));
  const modalMountVersion = useModalMountVersion(openModalSection, enhancedDataVersion, serverReloadVersion ?? 0, keepOnReload);
  useEffect(() => {
    const reload = serverReloadVersion ?? 0;
    if (reload === seenReloadRef.current) return;
    seenReloadRef.current = reload;
    if (!reloadOfOpenList?.unsaved || openFormHasDraft || !openListKey) return;
    if (keepOnReload) {
      const before = openListOf(liveResumeDataRef.current);
      setResumeData((prev) => ({ ...prev, [openListKey]: before }) as typeof prev);
    } else {
      toast.warning(`${shownName(openModalSection)}: the AI fix changed this section, so the entries you had not saved here were cleared.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverReloadVersion]);
  // After the effect above: it reads the resume as it was before the reload.
  useEffect(() => { liveResumeDataRef.current = resumeData; });

  // Tracks the last enhancedDataVersion the autosave-triggering effect below
  // has already accounted for, so a resumeData change caused by a server
  // sync (ResumeProvider's syncEnhancedResumeData, which bumps this version)
  // is never mistaken for a fresh user edit. See that effect for why.
  const lastSyncedEnhancedVersionRef = useRef(enhancedDataVersion);

  // A name only identifies a custom section when it isn't also a reserved standard
  // section name. Standard names are a fixed, unambiguous set (SECTION_KEY_MAP);
  // custom section names are free text and can collide with them for resumes that
  // predate the backend's reserved-name validation. When both exist under the same
  // name, the standard section always wins so the UI never silently misroutes a
  // save/validate/render to the wrong entity.
  const isCustomSectionName = useCallback(
    (name: string | null): boolean => {
      if (!name || SECTION_KEY_MAP[name]) return false;
      return Boolean(findCustomSectionByName(resumeData.customSections, name));
    },
    [resumeData.customSections]
  );

  // The section "Fix" opened (Score tab, ATS report): what it asks to change can be a description, so that form keeps
  // its description box. Declared before the effect below, which must win when both run on mount.
  const [fixSection, setFixSection] = useState<string | null>(null);
  useEffect(() => { if (!openModalSection) setFixSection(null); }, [openModalSection]);

  useEffect(() => {
    if (!pendingOpenSection) return;
    setFixSection(pendingOpenSection);
    setOpenModalSection(pendingOpenSection);
    if (pendingEditEntryIndex !== null && pendingEditEntryIndex !== undefined) {
      const section = pendingOpenSection;
      const idx = pendingEditEntryIndex;
      // Dispatch after the section component mounts inside the modal and registers its listener
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent("resume-open-entry", {
          detail: { section, entryIndex: idx },
        }));
      }, 80);
    }
    onClearPendingSection?.();
  }, [pendingOpenSection, pendingEditEntryIndex, onClearPendingSection]);

  const [isAddingCustomSection, setIsAddingCustomSection] = useState(false);
  // "Add New Sections" card: open by default, collapsible
  const [addSectionsOpen, setAddSectionsOpen] = useState(false);
  const [newCustomSectionName, setNewCustomSectionName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  // A successful item DELETE is already persisted by its dedicated endpoint.
  // Skip the immediately following state-driven autosave so an older full
  // section snapshot cannot race the DELETE and restore that item.
  const skipNextAutoSaveForSectionRef = useRef<string | null>(null);
  // The debounced autosave PATCH currently in flight, if any. clearTimeout
  // only cancels a QUEUED autosave -- once the timer has fired and its PATCH
  // is awaiting a response, clearing the (already-consumed) timer ref is a
  // no-op, and that request still reaches the backend with a pre-delete
  // section snapshot. cancelStaleSectionAutosave hands this back to the
  // "resume-item-deleted" dispatcher (see its awaitInFlight handling below)
  // so a delete handler can await the in-flight request before issuing its
  // own DELETE -- guaranteeing DELETE is the request that lands last.
  const autoSaveInFlightRef = useRef<Promise<void> | null>(null);
  // Held by handleSaveForm from the click until it finishes; see beginExplicitSave.
  const explicitSaveInProgressRef = useRef(false);
  // Every list of the editor saves through one line; a form's Save takes its turn in it too (saveLine.hold)
  // Each save in it knows which resume it was asked for on, from the provider (see resumeOwner)
  const saveLine = useSaveLine(openResume);
  // The custom-section form Saves that wait for their turn in the line (see handleSaveForm)
  const customFormSavesWaiting = useRef(0);
  // The sections as the latest render has them: a delete that waited for its turn finds its row by name
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  // and removes it with the latest render's handler, whose sections are the ones that index counts in
  const handleDeleteSectionRef = useRef(handleDeleteSection);
  handleDeleteSectionRef.current = handleDeleteSection;
  const deleteSectionNamed = (name: string) => {
    const at = sectionsRef.current.findIndex((section) => section.name === name);
    if (at >= 0) handleDeleteSectionRef.current(at);
  };
  // A whole-section write (a section's delete, a new custom section) in its turn in the same line: after the saves asked
  // for before it, before the ones asked for after it, so an older request cannot land after it. Its result or error is
  // passed on.
  const inSaveLine = useCallback(async <T,>(task: (stillOpen: () => boolean) => Promise<T>): Promise<T> => {
    const turn = saveLine.hold();
    try {
      await turn.ready;
      return await task(turn.stillOpen);
    } finally {
      turn.release();
    }
  }, [saveLine]);
  // Always-current snapshot of resumeData for memoized callbacks (avoids stale closure)
  const resumeDataRef = useRef(resumeData);
  resumeDataRef.current = resumeData;
  // Keep the debounce callback current without recreating it on unrelated ATS
  // state updates. The saved resume remains the source of truth for each check.
  const enhancedSuggestionsRef = useRef(enhancedSuggestions);
  enhancedSuggestionsRef.current = enhancedSuggestions;
  const applyManualFixRef = useRef(applyManualFix);
  applyManualFixRef.current = applyManualFix;
  const pendingManualSuggestionRef = useRef<{ id: string; initialValue: string } | null>(null);
  useEffect(() => {
    const rememberManualTarget = (event: Event) => {
      const detail = (event as CustomEvent<{ suggestionId?: unknown; ownerSection?: unknown }>).detail;
      const suggestionId = detail?.suggestionId;
      const ownerSection = typeof detail?.ownerSection === "string" ? detail.ownerSection : undefined;
      const suggestion = typeof suggestionId === "string"
        ? enhancedSuggestionsRef.current.find((item) => item.id === suggestionId)
        : undefined;
      pendingManualSuggestionRef.current = suggestion
        ? {
            id: suggestion.id,
            initialValue: getSectionValue(resumeDataRef.current, suggestion.section, suggestion, ownerSection).trim(),
          }
        : null;
    };
    window.addEventListener("careerbot:ats-manual-fix-target", rememberManualTarget);
    return () => window.removeEventListener("careerbot:ats-manual-fix-target", rememberManualTarget);
  }, []);
  // Tracks custom section names whose backend UUID is still pending (blocks modal open)
  const pendingCustomSections = useRef<Set<string>>(new Set());
  const searchParams = useSearchParams();
  // ATS report embeds this editor without a `source=enhanced` URL parameter.
  // The provider is the authoritative source in that case.
  const isEnhancedResume = resumeSource === "enhanced" || searchParams.get("source") === "enhanced";
  // A soft skill added as a chip answers its "add at least 3 soft skills" card.
  // The chip goes through its own endpoint (no section Save), so nothing else
  // confirms its matching card. /enhance/apply requires the one newly-added
  // name to update the canonical soft_skills list and score; its server-side
  // value fixer de-duplicates that name before writing it.
  useEffect(() => {
    if (!isEnhancedResume) return;
    const onSkillAdded = (event: Event) => {
      const { skill, category } = (event as CustomEvent<Partial<SkillAddedDetail>>).detail ?? {};
      if (typeof skill !== "string" || typeof category !== "string" || !skill.trim()) return;
      const target = findSoftSkillSuggestion(enhancedSuggestionsRef.current, category);
      if (!target) return;
      // The skill itself is already saved by the Skills endpoint. The apply
      // endpoint still needs this one value to confirm and re-score the card.
      void applyManualFixRef.current(target.id, skill.trim(), "autosave").catch((error) => {
        logger.warn("Could not confirm soft-skill ATS suggestion", { error, suggestionId: target.id });
      });
    };
    window.addEventListener(SKILL_ADDED_EVENT, onSkillAdded);
    return () => window.removeEventListener(SKILL_ADDED_EVENT, onSkillAdded);
  }, [isEnhancedResume]);

  // ATS Scan edits an enhanced-resume record. Its ID is different from the
  // normal builder ID held in browser storage, so the provider ID must win.
  const getActiveResumeId = useCallback((): string | null => {
    const candidate = contextResumeId ?? localStorage.getItem("current_resume_id");
    return candidate && candidate !== "null" && candidate !== "undefined" ? candidate : null;
  }, [contextResumeId]);

  useEffect(() => {
    // Skip validation for enhanced resumes — their ID is an enhanced_resume_id,
    // not a builder resume ID, so getAllResumes() won't find it.
    if (isEnhancedResume) return;

    const validateResumeId = async () => {
      const storedId = localStorage.getItem("current_resume_id");

      if (!storedId || storedId === 'null' || storedId === 'undefined') {
        toast.error("Resume ID missing. Redirecting to dashboard...", {
          duration: 3000
        });
        return;
      }

      try {
        const resumes = await getAllResumes();
        const exists = resumes.some(r => r.id === storedId);

        if (!exists) {
          toast.warning("Resume ID mismatch. Using latest resume...");

          if (resumes.length > 0) {
            const newId = resumes[0].id;
            localStorage.setItem("current_resume_id", newId);
            toast.success(`Switched to resume: ${newId.substring(0, 8)}...`);
          } else {
            toast.error("No resumes found. Redirecting...");
          }
        }
      } catch {
        // Failed to validate resume ID
      }
    };

    validateResumeId();
  }, [isEnhancedResume]);


  // handleDragEnd (ResumeSide) reorders the list, updates sectionOrder and saves it to localStorage.
  // The lists of entries drag their entries and bullet points in the same context, under their own types.
  const dragListRef = useRef<(result: DropResult) => void>(() => undefined);
  const dragCustomRef = useRef<(result: DropResult) => void>(() => undefined);
  const dragSkillRef = useRef<(result: DropResult) => void>(() => undefined);
  const onDragEnd = (result: DropResult) => {
    if (result.type === SKILL_CATEGORY_DRAG) dragSkillRef.current(result);
    else if (result.type && result.type.startsWith("exp-")) dragListRef.current(result);
    else if (result.type && isCustomPointDrag(result.type)) dragCustomRef.current(result);
    else handleDragEnd(result);
  };


  // Inline builder mode is an accordion: opening one editor must never filter
  // the remaining section cards out of the page. The selected-section filter
  // is retained only for the legacy modal editor.
  const visibleSections = inline || activeSection === null
    ? sections
    : sections.filter((_, idx) => idx === activeSection);

  // Inline builder mode focuses the currently open section. Closing or
  // minimizing it clears openModalSection, which immediately restores the
  // complete section list. This is separate from the legacy active-section
  // filter, so it cannot remain stuck after Cancel.
  const focusOpenSection = inline && openModalSection !== null && sections.some((section) => section.name === openModalSection);
  const listedSections = focusOpenSection
    ? sections.filter((section) => section.name === openModalSection)
    : visibleSections;


  // Deliberately does NOT cancel a pending autosave: X / Cancel only close the
  // modal (they don't revert local edits), and that autosave is what persists
  // the last few seconds of typing. After a successful explicit Save there is
  // nothing pending: awaitPendingSectionAutosave cleared it and
  // canArmSectionAutosave kept it from re-arming while Save ran.
  const closeModal = () => {
    setOpenModalSection(null);
  };


  const handleToggleSection = (sectionName: string) => {
    // Block opening a custom section until its backend UUID has been assigned
    if (pendingCustomSections.current.has(sectionName)) {
      toast.info("Section is still saving — please wait a moment.");
      return;
    }

    // Recover a legacy ghost custom section: older serialization removed the
    // empty section object but left its name in sectionOrder/sidebar. Restore
    // an editable shell before opening so the modal can add its first field.
    if (
      !SECTION_KEY_MAP[sectionName]
      && !findCustomSectionByName(resumeDataRef.current.customSections, sectionName)
    ) {
      const recoveredSection: CustomSection = {
        id: `custom_${typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}_${Math.random().toString(36).slice(2)}`}`,
        sectionName: sectionName.trim(),
        fields: [],
      };
      const recoveredSections = [
        ...(resumeDataRef.current.customSections || []),
        recoveredSection,
      ];
      resumeDataRef.current = {
        ...resumeDataRef.current,
        customSections: recoveredSections,
      };
      addCustomSection(recoveredSection);
    }
    if (!selectedTemplate) {
      setSelectedTemplate(1);
      if (onSidebarToggle) {
        onSidebarToggle(false);
      }
    }

    // ✅ Clear errors for the previous section when opening a new one
    if (openModalSection && openModalSection !== sectionName) {
      const previousSectionFields = getSectionFields(openModalSection);
      clearErrors(previousSectionFields);
    }

    setOpenModalSection(
      openModalSection === sectionName ? null : sectionName
    );
  };


  const getSectionFields = (sectionName: string): string[] => {
    // ✅ Special handling for Personal Info: return expected field names
    // so validation works even if formData is initially empty
    if (sectionName === "Personal Info") {
      // Core fields required for all templates
      const coreFields = [
        "fullname",
        "email",
        "phone",
        "countryCode",
        "location",
        "linkedinUrl",
        "githubUrl",
        "portfolioUrl",
        "notice_period_days",
        "work_mode",
      ];

      // Template-specific fields grouped by domain
      const domainSpecificFields: Record<string, string[]> = {
        government_standard: [
          "dateOfBirth",
          "nationality",
          "category",
          "languages",
          "gender",
          "maritalStatus",
          "fathersName",
          "permanentAddress",
        ],
        healthcare: [
          "titlePrefix",
          "qualifications",
          "specialisation",
          "medicalRegNo",
        ],
        legal: [
          "qualifications",
          "barEnrollmentNo",
          "yearOfEnrollment",
          "courtsOfPractise",
        ],
        marine_merchant_navy: [
          "rank",
          "cocNumber",
          "vesselTypes",
          "stcwCertificates",
        ],
        research_scholar: [
          "qualifications",
          "orcidId",
          "googleScholarUrl",
          "hIndex",
        ],
      };

      // Get active domain
      const activeDomain = getActiveDomain();

      // Return core fields + domain-specific fields for the active domain
      const fieldsToReturn = [
        ...coreFields,
        ...(domainSpecificFields[activeDomain] || []),
      ];

      return fieldsToReturn.filter(field => {
        return Object.keys(formData).some(key => key.toLowerCase() === field.toLowerCase()) ||
               coreFields.includes(field);
      });
    }

    const fields: string[] = [];

    Object.keys(formData).forEach((key) => {
      const lowerKey = key.toLowerCase();
      const lowerSection = sectionName.toLowerCase().replace(/\s+/g, "");

      if (
        lowerKey.includes(lowerSection) ||
        (sectionName === "Personal Info" &&
          (lowerKey.includes("fullname") ||
            lowerKey.includes("email") ||
            lowerKey.includes("phone") ||
            lowerKey.includes("countrycode") ||
            lowerKey.includes("location") ||
            lowerKey.includes("linkedinurl") ||
            lowerKey.includes("githuburl") ||
            lowerKey.includes("portfoliourl") ||
            lowerKey.includes("notice_period_days") ||
            lowerKey.includes("work_mode") ||
            // Template-specific fields
            lowerKey.includes("dateofbirth") ||
            lowerKey.includes("nationality") ||
            lowerKey.includes("category") ||
            lowerKey.includes("languages") ||
            lowerKey.includes("titleprefix") ||
            lowerKey.includes("qualifications") ||
            lowerKey.includes("fathersname") ||
            lowerKey.includes("maritalstatus") ||
            lowerKey.includes("gender") ||
            lowerKey.includes("permanentaddress") ||
            lowerKey.includes("specialisation") ||
            lowerKey.includes("medicalregno") ||
            lowerKey.includes("barenrollmentno") ||
            lowerKey.includes("yearofenrollment") ||
            lowerKey.includes("courtsofpractise") ||
            lowerKey.includes("rank") ||
            lowerKey.includes("cocnumber") ||
            lowerKey.includes("vesseltypes") ||
            lowerKey.includes("stcwcertificates") ||
            lowerKey.includes("orcidid") ||
            lowerKey.includes("googlescholarurl") ||
            lowerKey.includes("hindex"))) ||
        (sectionName === "Professional Summary" &&
          lowerKey.includes("summary")) ||
        (sectionName === "Skills" && lowerKey.includes("skill")) ||
        (sectionName === "Education" && lowerKey.includes("education")) ||
        (sectionName === "Work Experience" &&
          lowerKey.includes("workexperience")) ||
        (sectionName === "Projects" && lowerKey.includes("project")) ||
        (sectionName === "Certifications" &&
          lowerKey.includes("certification")) ||
        (sectionName === "Licenses and Credentials" &&
          lowerKey.includes("license")) ||
        (sectionName === "Certificates and Clearances" &&
          lowerKey.includes("certificateandclearance")) ||
        (sectionName === "Bar Admissions and Licenses" &&
          lowerKey.includes("baradmissionandlicense")) ||
        (sectionName === "Achievements" &&
          lowerKey.includes("achievement")) ||
        (sectionName === "Volunteering" &&
          lowerKey.includes("volunteering")) ||
        (sectionName === "Internships" &&
          lowerKey.includes("internship")) ||
        (sectionName === "Awards" && lowerKey.includes("award")) ||
        (sectionName === "Hobbies" && lowerKey.includes("hobbie")) ||
        (sectionName === "Interests" && lowerKey.includes("interest")) ||
        (sectionName === "Languages" && lowerKey.includes("language")) ||
        (sectionName === "Publications" && lowerKey.includes("publication")) ||
        (sectionName === "References" &&
          lowerKey.includes("reference")) ||
        (sectionName === "Research Grants" && lowerKey.includes("researchgrant")) ||
        (sectionName === "Editorial Activities" && lowerKey.includes("editorialactivit")) ||
        (sectionName === "Conference Presentations" && lowerKey.includes("conferencepresentation"))
      ) {
        fields.push(key);
      }
    });


    return fields;
  };


  /**
   * A successful editor save is only the first half of a Manual Fix. Confirm
   * each objectively satisfied issue with the backend before changing its UI
   * state; the response then refreshes score, preview, progress and Undo.
   */
  const confirmInFlightRef = useRef<Set<string>>(new Set());
  const confirmSavedManualFixes = useCallback(async (sectionName: string, savedResume: typeof resumeData) => {
    if (!isEnhancedResume) return;
    const confirmable = suggestionsToConfirm(
      savedResume,
      enhancedSuggestionsRef.current,
      sectionName,
      pendingManualSuggestionRef.current,
    );
    const failures = await confirmManualFixes(confirmable, {
      // An earlier confirmation returns a fresh scan whose ids can be renumbered.
      // Only confirm a card that is still pending and still says the same thing.
      isStillPending: (suggestion) => isSameCardStillPending(enhancedSuggestionsRef.current, suggestion),
      // "autosave" origin: this runs right after this section's own save, while its
      // editor modal may still be open. Skip the resumeData replacement
      // applyManualFix would otherwise do -- it would overwrite anything typed in
      // the few seconds since that save was sent.
      apply: ({ suggestion, value }) => applyManualFixRef.current(suggestion.id, value, "autosave"),
      inFlight: confirmInFlightRef.current,
      keyOf: ({ suggestion, value }) => `${suggestion.id}\u0000${value}`,
      onConfirmed: ({ explicitlyTargeted }) => {
        if (explicitlyTargeted) pendingManualSuggestionRef.current = null;
      },
    });
    if (failures.length > 0) {
      // The data is saved; only the card was not confirmed. One notice for the whole save (the same id
      // replaces it on the next autosave instead of stacking).
      toast.warning(confirmFailureNotice(failures), { id: "enhancer-confirm-failed", duration: 8000 });
    }
  }, [isEnhancedResume]);

  const triggerAutoSave = useCallback(async (sectionName: string) => {
    if (!canArmSectionAutosave(explicitSaveInProgressRef)) return;
    // Skills uses individual add/delete endpoints on each chip action — no PATCH needed
    if (sectionName === "Skills") return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }


    autoSaveTimerRef.current = setTimeout(() => {
      // Wrapped (rather than making the setTimeout callback itself async) so
      // the resulting promise can be tracked in autoSaveInFlightRef for the
      // full duration of this autosave, including the network round-trip --
      // see the ref's own comment for why a delete handler needs to await it.
      const run = async () => {
      const resumeId = getActiveResumeId();

      if (!resumeId || !sectionName || resumeId === 'null' || resumeId === 'undefined') {
        // // console.log("⏸️ Skipping auto-save: No valid resume ID");
        return;
      }

      try {
        setIsAutoSaving(true);
        // // console.log("💾 Auto-saving:", sectionName);

        const live = resumeDataRef.current;
        let sectionData: Record<string, unknown> | unknown[];
        if (sectionName === "Declaration") {
          // Top-level flat fields — must not be nested under a backendKey
          const autoSaveDecl = {
            declaration: live.declaration ?? "",
            declarationDate: live.declarationDate ?? "",
            declarationPlace: live.declarationPlace ?? "",
          };
          const declSaveResponse = await autoSaveResume(resumeId, autoSaveDecl);
          if (declSaveResponse?.warnings?.length) {
            // @ts-expect-error TS2345 AB#3612: pre-existing type error, moved as-is
            declSaveResponse.warnings.forEach(w => toast.warning(w, { duration: 6000 }));
          }
          setLastSaved(new Date());
          bumpResumeSavedVersion();
          setIsAutoSaving(false);
          return;
        } else if (sectionName === "Professional Summary") {
          const summary = live.professionalSummary?.summary || "";
          const targetRole = live.professionalSummary?.targetRole || "";
          if (!shouldAutoSaveProfessionalSummary(summary)) {
            setIsAutoSaving(false);
            return;
          }
          sectionData = { summary, targetRole };
        } else if (sectionName === "Personal Info") {
          sectionData = {
            fullname: live.personalInfo?.fullname || "",
            email: live.personalInfo?.email || "",
            phone: live.personalInfo?.phone
              ? (live.personalInfo.phone.startsWith("+") ? live.personalInfo.phone : `${live.personalInfo.countryCode || "+91"}${live.personalInfo.phone}`)
              : "",
            location: live.personalInfo?.location || "",
            linkedinUrl: live.personalInfo?.linkedinUrl || "",
            githubUrl: live.personalInfo?.githubUrl || "",
            portfolioUrl: live.personalInfo?.portfolioUrl || "",
            work_mode: live.personalInfo?.work_mode || null,
            notice_period_days: live.personalInfo?.notice_period_days || null,
            dateOfBirth: live.personalInfo?.dateOfBirth || null,
            nationality: live.personalInfo?.nationality || null,
            category: live.personalInfo?.category || null,
            languages: live.personalInfo?.languages || null,
            titlePrefix: live.personalInfo?.titlePrefix || null,
            qualifications: live.personalInfo?.qualifications || null,
            fathersName: live.personalInfo?.fathersName || null,
            gender: live.personalInfo?.gender || null,
            maritalStatus: live.personalInfo?.maritalStatus || null,
            permanentAddress: live.personalInfo?.permanentAddress || null,
            specialisation: live.personalInfo?.specialisation || null,
            medicalRegNo: live.personalInfo?.medicalRegNo || null,
            barEnrollmentNo: live.personalInfo?.barEnrollmentNo || null,
            yearOfEnrollment: live.personalInfo?.yearOfEnrollment || null,
            courtsOfPractise: live.personalInfo?.courtsOfPractise || null,
            rank: live.personalInfo?.rank || null,
            cocNumber: live.personalInfo?.cocNumber || null,
            vesselTypes: live.personalInfo?.vesselTypes || null,
            stcwCertificates: live.personalInfo?.stcwCertificates || null,
            orcidId: live.personalInfo?.orcidId || null,
            hIndex: live.personalInfo?.hIndex || null,
            googleScholarUrl: live.personalInfo?.googleScholarUrl || null,
          };
        } else {
          const sectionMap = SECTION_STATE_KEYS as Record<string, keyof typeof live>;
          const key = sectionMap[sectionName];
          const data = key ? live[key] : undefined;
          // Both builder and enhanced: only send items with a backend ID so auto-save
          // never INSERTs new rows. New items are created only on explicit Save
          // (handleSaveForm → updateResume / updateEnhancedResume), which is also what
          // syncs the backend-assigned id back into resumeData for subsequent autosaves.
          //
          // Enhanced used to send the full, unfiltered array here on the assumption
          // that the backend does a full replace on PATCH — it doesn't:
          // autosave_enhanced (service.py) explicitly merges arrays by "id" and
          // appends anything without a matching id as a brand-new entry. Since
          // resumeData items from a fresh parse/enhance never carry the backend id
          // (the id is only assigned server-side, and autosave's 204 response has no
          // body to sync it back from), every autosave cycle re-sent the same
          // id-less items and the backend kept appending duplicates of them.
          sectionData = Array.isArray(data)
            ? (data as Array<Record<string, unknown>>).filter(item => item.id || item._id)
            : [];
        }

        // Imported Education rows can retain parser-only aliases on the server.
        // Since autosave merges by id, clear those aliases after folding their
        // values into the canonical builder fields or every reload compounds them.
        if (sectionName === "Education" && Array.isArray(sectionData)) {
          sectionData = prepareEducationForPersistence(sectionData as Array<Record<string, unknown>>);
        }
        sectionData = omitAccountManagedEmail(sectionName, sectionData, isEnhancedResume);

        // A brand-new item that hasn't been assigned a backend id yet gets filtered
        // out above, so a section with ONLY new items computes to []. Sending that []
        // here is indistinguishable on the backend from "the user cleared this
        // section" -- both ARRAY_MERGE_FIELDS (builder) and autosave_enhanced's
        // `if value == []: merged[key] = []` (enhanced) treat an explicit empty array
        // as an intentional full clear (that rule exists so the LAST item of a
        // section can be deleted at all). Applies to both flows equally — without
        // this guard, autosaving a section that consists of nothing but a
        // just-typed/just-parsed, not-yet-explicitly-saved entry wipes it entirely
        // once the debounce fires, even though nothing was ever explicitly deleted.
        // Deletions already go through their own endpoints
        // (deleteResumeSectionItem/deleteSectionItemFromEnhancedResume), never
        // through autosave, so skipping an empty payload here is always safe.
        if (Array.isArray(sectionData) && sectionData.length === 0) {
          setIsAutoSaving(false);
          return;
        }

        const backendKey = SECTION_KEY_MAP[sectionName] || sectionName.toLowerCase().replace(/\s+/g, "_");

        if (isEnhancedResume) {
          const snakeToCamelSectionMap: Record<string, string> = {
            personal_info: "personalInfo", professional_summary: "professionalSummary",
            service_record: "serviceRecord", vessels_operated: "vesselsOperated", ports_experience: "portsExperience", sea_service_record: "seaServiceRecord", maritime_certifications: "maritimeCertifications",
            skills: "skills", education: "education", work_experience: "workExperience",
            projects: "projects", certifications: "certifications", licenses: "licenses", certificates_and_clearances: "certificatesAndClearances", bar_admissions_and_licenses: "barAdmissionsAndLicenses", achievements: "achievements",
            volunteering: "volunteering", internships: "internships", awards: "awards",
            hobbies: "hobbies", interests: "interests", languages: "languages",
            publications: "publications", patents: "patents", references: "references",
            research_grants: "researchGrants", editorial_activities: "editorialActivities", conference_presentations: "conferencePresentations",
          };
          const camelKey = snakeToCamelSectionMap[backendKey] || backendKey;
          await autoSaveEnhancedResume(resumeId, { [camelKey]: sectionData });
          await confirmSavedManualFixes(sectionName, live);
        } else {
          const updatePayload = buildBuilderSectionPayload(backendKey, sectionData);
          const autoSaveResponse = await autoSaveResume(resumeId, updatePayload);

          if (autoSaveResponse?.warnings?.length) {
            autoSaveResponse.warnings.forEach(w => {
              const msg = typeof w === 'string' ? w : (w as Record<string, unknown>)?.message as string || "Saved with warnings";
              toast.warning(msg, { duration: 6000 });
            });
          }

          // Sync backend-assigned IDs back into resumeData. Without this, the next
          // auto-save re-sends the same entry without an id and the backend creates
          // another duplicate row instead of updating the one it just created.
          if (autoSaveResponse && Array.isArray(sectionData)) {
            const camelKeyMap: Record<string, string> = {
              education: "education", work_experience: "workExperience",
              projects: "projects", certifications: "certifications", licenses: "licenses", certificates_and_clearances: "certificatesAndClearances", bar_admissions_and_licenses: "barAdmissionsAndLicenses",
              internships: "internships", achievements: "achievements", service_record: "serviceRecord", vessels_operated: "vesselsOperated", ports_experience: "portsExperience", sea_service_record: "seaServiceRecord", maritime_certifications: "maritimeCertifications",
              awards: "awards", volunteering: "volunteering",
              publications: "publications", patents: "patents", references: "references",
              hobbies: "hobbies", interests: "interests", languages: "languages",
              research_grants: "researchGrants", editorial_activities: "editorialActivities", conference_presentations: "conferencePresentations",
            };
            const camelKey = camelKeyMap[backendKey];
            const resp = autoSaveResponse as unknown as Record<string, unknown>;
            const backendItems = camelKey ? resp[camelKey] : undefined;
            if (Array.isArray(backendItems)) {
              // Also update the live ref NOW: an explicit Save awaiting this
              // autosave reads resumeDataRef before React re-renders.
              const refItems = resumeDataRef.current[camelKey as keyof typeof resumeDataRef.current];
              if (Array.isArray(refItems)) {
                resumeDataRef.current = {
                  ...resumeDataRef.current,
                  [camelKey]: mergeBackendItemIds(refItems as Array<Record<string, unknown>>, backendItems),
                };
              }
              setResumeData(prev => {
                const currentItems = prev[camelKey as keyof typeof prev];
                if (!Array.isArray(currentItems)) return prev;
                return { ...prev, [camelKey]: mergeBackendItemIds(currentItems as Array<Record<string, unknown>>, backendItems) };
              });
            }
          }
        }

        setLastSaved(new Date());
        bumpResumeSavedVersion();
        // // console.log("✅ Auto-saved successfully");

      } catch {
        // Auto-save failed silently
      } finally {
        setIsAutoSaving(false);
      }
      };
      autoSaveInFlightRef.current = run().finally(() => {
        autoSaveInFlightRef.current = null;
      });
    }, 3000);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEnhancedResume, getActiveResumeId, confirmSavedManualFixes]);


  useEffect(() => {
    const cancelStaleSectionAutosave = (event: Event) =>
      handleStaleSectionAutosaveEvent(event, {
        openModalSection,
        skipNextAutoSaveForSectionRef,
        autoSaveTimerRef,
        autoSaveInFlightRef,
      });
    window.addEventListener("resume-item-deleted", cancelStaleSectionAutosave);
    return () => window.removeEventListener("resume-item-deleted", cancelStaleSectionAutosave);
  }, [openModalSection]);

  useEffect(() => {
    // Multi-entry sections update resumeData instead of formData. A successful
    // item delete has already been persisted by DELETE; do not replay the
    // pre-delete snapshot through its debounced PATCH.
    if (openModalSection) {
      if (skipNextAutoSaveForSectionRef.current === openModalSection) {
        skipNextAutoSaveForSectionRef.current = null;
        return;
      }
      // Defense in depth alongside the {origin:"autosave"} tag in
      // enhancerApi.ts/ResumeContext.tsx (which stops autosave's OWN
      // response from re-triggering this effect): enhancedDataVersion bumps
      // whenever ResumeProvider replaces resumeData from ANY server sync
      // (explicit Save, apply/delete fix, undo) -- see syncEnhancedResumeData.
      // If that's what changed resumeData this render, it is not a fresh
      // user edit, and re-arming autosave for it would both send a needless
      // PATCH and risk the same effect-loop for those paths while a section
      // modal happens to be open.
      if (lastSyncedEnhancedVersionRef.current !== enhancedDataVersion) {
        lastSyncedEnhancedVersionRef.current = enhancedDataVersion;
        return;
      }
      triggerAutoSave(openModalSection);
    }
  }, [formData, resumeData, openModalSection, triggerAutoSave, enhancedDataVersion]);

  // ✅ Update completion status for multi-entry sections when data changes (auto-save)
  useEffect(() => {
    if (!openModalSection) return;

    const multiEntrySections: Record<string, keyof typeof resumeData> = {
      "Education": "education",
      "Work Experience": "workExperience",
      "Projects": "projects",
      "Certifications": "certifications",
      "Licenses and Credentials": "licenses",
      "Certificates and Clearances": "certificatesAndClearances",
      "Bar Admissions and Licenses": "barAdmissionsAndLicenses",
      "Achievements": "achievements",
      "Awards": "awards",
      "Volunteering": "volunteering",
      "Publications": "publications",
      "Patents": "patents",
      "References": "references",
      "Hobbies": "hobbies",
      "Interests": "interests",
      "Languages": "languages",
      "Internships": "internships",
      "Service Record": "serviceRecord",
      "Vessels Operated": "vesselsOperated",
      "Ports Experience": "portsExperience",
      "Sea Service Record": "seaServiceRecord",
      "Maritime Certifications": "maritimeCertifications",
      "Research Grants": "researchGrants",
      "Editorial Activities": "editorialActivities",
      "Conference Presentations": "conferencePresentations",
    };

    const dataKey = multiEntrySections[openModalSection];
    if (dataKey) {
      // The same rule as the card's tick everywhere else (sectionHasSavedData): an entry with every field the
      // editor marks "*" filled. "Any entry exists" ticked a section whose only entry was still missing a required
      // field while its modal was open.
      const complete = sectionHasSavedData(resumeData as never, openModalSection, getActiveDomain(), { enhanced: isEnhancedResume });
      setCompletionStatus(prev => ({
        ...prev,
        [openModalSection]: complete,
      }));
    }
  }, [resumeData, openModalSection, setCompletionStatus, isEnhancedResume]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);



  // ✅ FIXED: Validate and return new errors, don't rely on stale state
  const validateSectionFields = (): { isValid: boolean; newErrors: Record<string, string> } => {
    if (!openModalSection) return { isValid: true, newErrors: {} };

    // Custom sections have no required fields — skip validation
    if (isCustomSectionName(openModalSection)) return { isValid: true, newErrors: {} };

    // Languages validates via resume-validate-section DOM event, not formData
    if (openModalSection === "Languages") return { isValid: true, newErrors: {} };

    // ProfessionalSummary writes directly to resumeData context, not formData
    if (openModalSection === "Professional Summary") {
      const summary = resumeData.professionalSummary?.summary?.trim() || "";
      const newErrors: Record<string, string> = {};
      if (!summary) newErrors["summary"] = "This field is required";
      return { isValid: !!summary, newErrors };
    }

    // Skills writes directly to resumeData.skills (a categorized object) via its own
    // picker UI, never through formData — sectionRequiredFields["Skills"] = ["skills"]
    // has no corresponding formData["skills"] input to check, so the generic
    // formData-based loop below always found it "empty" and blocked saving even after
    // skills were actually added. Skills has its own dedicated save path further down
    // in handleSaveForm, so just skip the formData check here.
    if (openModalSection === "Skills") {
      return { isValid: true, newErrors: {} };
    }

    const sectionFields = getSectionFields(openModalSection);
    const newErrors: Record<string, string> = {};
    let hasEmptyRequiredFields = false;

    sectionFields.forEach((key) => {
      const value = formData[key] || "";
      // Determine if this field is required
      let isRequired = isFieldRequiredForSection(key, openModalSection, isEnhancedResume);

      // For Personal Info, check if domain-specific fields are required for the current template
      if (openModalSection === "Personal Info" && !isRequired) {
        const activeDomain = getActiveDomain();
        isRequired = isDomainSpecificFieldRequired(key, activeDomain);
      }

      if (isRequired) {
        if (!value || value.trim() === "") {
          newErrors[key] = "This field is required";
          hasEmptyRequiredFields = true;
        }
      }
    });

    // A Notice Period loaded with the resume ("30 days") is refused by the API (422): block Save here and say why.
    const noticePeriodError = openModalSection === "Personal Info" ? noticePeriodSaveError(formData) : null;
    let hasInvalidNoticePeriod = false;
    if (noticePeriodError && !newErrors["notice_period_days"]) {
      newErrors["notice_period_days"] = noticePeriodError;
      hasInvalidNoticePeriod = true;
    }

    return {
      isValid: !hasEmptyRequiredFields && !hasInvalidNoticePeriod,
      newErrors
    };
  };


  const transformFormDataToBackend = (sectionName: string) => {
    // Live data, not this render's closure: explicit Save calls this after
    // awaiting an in-flight autosave whose backend ids were written to
    // resumeDataRef synchronously (see mergeBackendItemIds).
    const liveResumeData = resumeDataRef.current;
    // // console.log("🔄 Transforming section:", sectionName);

    // ✅ FIXED: Multi-entry sections read from resumeData context, not formData
    // These sections manage their own component state and only update context
    if (["Education", "Work Experience", "Service Record", "Vessels Operated", "Ports Experience", "Sea Service Record", "Maritime Certifications", "Research Grants", "Editorial Activities", "Conference Presentations", "Projects", "Certifications", "Licenses and Credentials", "Certificates and Clearances", "Bar Admissions and Licenses", "Internships", "Achievements", "Awards", "Volunteering", "Publications", "Patents", "References", "Hobbies", "Interests", "Languages"].includes(sectionName)) {
      const contextKey = sectionName
        .toLowerCase()
        .replace(/ /g, "_")
        .replace(/[àá]/, "a");

      const sectionMap: Record<string, keyof typeof resumeData> = {
        "education": "education",
        "work_experience": "workExperience",
        "service_record": "serviceRecord",
        "vessels_operated": "vesselsOperated",
        "ports_experience": "portsExperience",
        "sea_service_record": "seaServiceRecord",
        "maritime_certifications": "maritimeCertifications",
        "research_grants": "researchGrants",
        "editorial_activities": "editorialActivities",
        "conference_presentations": "conferencePresentations",
        "projects": "projects",
        "certifications": "certifications",
        "licenses": "licenses",
        "licenses_and_credentials": "licenses",
        "certificates_and_clearances": "certificatesAndClearances",
        "bar_admissions_and_licenses": "barAdmissionsAndLicenses",
        "internships": "internships",
        "achievements": "achievements",
        "awards": "awards",
        "volunteering": "volunteering",
        "publications": "publications",
        "patents": "patents",
        "references": "references",
        "hobbies": "hobbies",
        "interests": "interests",
        "languages": "languages",
      };

      const key = sectionMap[contextKey] || (sectionName.toLowerCase().replace(/ /g, "_") as keyof typeof resumeData);
      const data = liveResumeData?.[key];
      if (Array.isArray(data)) {
        return sectionName === "Education"
          ? prepareEducationForPersistence(data as Array<Record<string, unknown>>)
          : data;
      }
      return [];
    }

    if (sectionName === "Declaration") {
      return {
        declaration: liveResumeData.declaration ?? "",
        declarationDate: liveResumeData.declarationDate ?? "",
        declarationPlace: liveResumeData.declarationPlace ?? "",
      };
    }

    if (sectionName === "Professional Summary") {
      return {
        summary: liveResumeData.professionalSummary?.summary || "",
        targetRole: liveResumeData.professionalSummary?.targetRole || "",
      };
    }

    if (sectionName === "Skills") {
      // Backend expects CategorizedSkills with {name} objects per category
      const cats = liveResumeData.categorizedSkills;
      if (cats) {
        const toNameObjs = (arr: string[]) => (arr || []).map(s => ({ name: s }));
        const anyCats = cats as Record<string, string[]>;
        return {
          programming_languages: toNameObjs(anyCats.programming_languages),
          frameworks: toNameObjs(anyCats.frameworks),
          soft_skills: toNameObjs(anyCats.soft_skills),
          project_management: toNameObjs(anyCats.project_management),
          marketing_sales: toNameObjs(anyCats.marketing_sales),
        };
      }
      return {};
    }

    if (sectionName === "Personal Info") {
      const countryCode = formData["countryCode"] || "+91";
      const rawPhone = formData["phone"] || "";
      // Combine countryCode + phone for backend (expects phone starting with +)
      const phone = rawPhone ? (rawPhone.startsWith("+") ? rawPhone : `${countryCode}${rawPhone}`) : "";
      return {
        fullname: formData["fullname"] || "",
        email: formData["email"] || "",
        phone,
        location: formData["location"] || "",
        linkedinUrl: formData["linkedinUrl"] || "",
        githubUrl: formData["githubUrl"] || "",
        portfolioUrl: formData["portfolioUrl"] || "",
        notice_period_days: formData["notice_period_days"] || null,
        work_mode: formData["work_mode"] || null,
        // Common optional fields
        dateOfBirth: formData["dateOfBirth"] || null,
        nationality: formData["nationality"] || null,
        category: formData["category"] || null,
        languages: formData["languages"] || null,
        titlePrefix: formData["titlePrefix"] || null,
        qualifications: formData["qualifications"] || null,
        // Government Standard
        fathersName: formData["fathersName"] || null,
        gender: formData["gender"] || null,
        maritalStatus: formData["maritalStatus"] || null,
        permanentAddress: formData["permanentAddress"] || null,
        // Healthcare
        specialisation: formData["specialisation"] || null,
        medicalRegNo: formData["medicalRegNo"] || null,
        // Legal
        barEnrollmentNo: formData["barEnrollmentNo"] || null,
        yearOfEnrollment: formData["yearOfEnrollment"] || null,
        courtsOfPractise: formData["courtsOfPractise"] || null,
        // Marine
        rank: formData["rank"] || null,
        cocNumber: formData["cocNumber"] || null,
        vesselTypes: formData["vesselTypes"] || null,
        stcwCertificates: formData["stcwCertificates"] || null,
        // Research Scholar
        orcidId: formData["orcidId"] || null,
        hIndex: formData["hIndex"] || null,
        googleScholarUrl: formData["googleScholarUrl"] || null,
      };
    }

    return {};
  };
  const handleSaveForm = async () => {
  if (!openModalSection) return;

  if (!beginExplicitSave({ explicitSaveInProgressRef, setIsSaving })) return;
  const savedSection = openModalSection;
  // Whether this Save cancelled a queued autosave, and whether it completed --
  // see restoreCancelledAutosave in the finally below.
  const cancelledQueuedAutosave = autoSaveTimerRef.current !== null;
  let saveSucceeded = false;
  let blockedByValidation = false;
  let saveError: unknown;
  // Taken at the click, waited for just before the request: a list change asked for before this Save (a summary
  // Duplicate or Delete, an entry or skill change) is answered first, so it cannot land over this newer save; one asked
  // for after it waits. Released in the finally.
  const lineTurn = saveLine.hold();
  // A custom section's form writes into the resume data itself, and its Save sends all the custom sections as the
  // editor shows them: an earlier custom list save answered while it waits must not put the server's older copy in
  // their place (useCustomSectionList's formSaveWaits). Counted until the finally.
  const savesCustomSections = !SECTION_KEY_MAP[openModalSection]
    && Boolean(findCustomSectionByName(resumeDataRef.current.customSections, openModalSection));
  if (savesCustomSections) customFormSavesWaiting.current += 1;

  try {
    // Cancel/await any autosave still pending for this section before sending
    // Save's own full-replace payload -- see awaitPendingSectionAutosave.
    await awaitPendingSectionAutosave({ autoSaveTimerRef, autoSaveInFlightRef });

    // ✅ Step 1: Always clear previous validation errors before revalidating
    const sectionFields = getSectionFields(openModalSection);
    clearErrors(sectionFields);

    // ✅ Step 2a: For multi-entry sections, trigger component-level validation via DOM event.
    // The section component (WorkExperience, Education, etc.) runs validateRequired on all
    // editing entries synchronously and sets resultRef.valid = false if any required field is empty.
    const sectionValidationResult = { valid: true };
    window.dispatchEvent(
      new CustomEvent("resume-validate-section", {
        detail: { section: openModalSection, resultRef: sectionValidationResult },
      })
    );

    // ✅ Step 2b: Validate formData-based fields (Personal Info, Professional Summary)
    const { isValid, newErrors } = validateSectionFields();

    if (!isValid || !sectionValidationResult.valid) {
      // show errors and stop save
      Object.entries(newErrors).forEach(([key]) => {
        handleBlur(key, formData[key] || "");
      });
      // The toast names the reason when a refused Notice Period is the only problem; otherwise the usual message.
      const noticePeriodError = openModalSection === "Personal Info" ? noticePeriodSaveError(formData) : null;
      const onlyNoticePeriod = !!noticePeriodError && sectionValidationResult.valid
        && Object.keys(newErrors).length === 1 && newErrors["notice_period_days"] === noticePeriodError;
      toast.error(onlyNoticePeriod && noticePeriodError ? noticePeriodError : "Please fill in all required fields");
      focusFirstInvalidField();
      blockedByValidation = true;
      setIsSaving(false);
      return;
    }

    // ✅ Step 3: Fetch resumeId safely (with fallback)
    let resumeId = getActiveResumeId();
    if (!resumeId || resumeId === "null" || resumeId === "undefined") {
      if (isEnhancedResume) {
        toast.error("Enhanced resume ID is missing. Please refresh and try again.");
        setIsSaving(false);
        return;
      }
      // // console.warn("⚠️ No valid resume ID found, refetching...");
      const resumes = await getAllResumes();
      if (resumes.length > 0) {
        resumeId = resumes[0].id;
        localStorage.setItem("current_resume_id", resumeId);
        toast.info(`Using existing resume ${resumeId.substring(0, 8)}...`);
      } else {
        toast.error("No resumes found. Please create one before saving.");
        setIsSaving(false);
        return;
      }
    }

    // ✅ Step 4a: Skills are managed via individual skill endpoints — skip PATCH
    if (openModalSection === "Skills") {
      // Each add/remove already bumps this itself right when it lands (see
      // Skills.tsx) so the preview updates without waiting for this Save
      // click at all. Bumped again here too, defensively, so this button
      // always matches every other section's Save behavior.
      bumpResumeSavedVersion();
      saveSucceeded = true;
      toast.success("Skills saved successfully!");
      closeModal();
      setIsSaving(false);
      return;
    }

    await lineTurn.ready;
    // The resume this form belongs to is the one open at the click: if another one is open now, nothing is sent
    if (!lineTurn.stillOpen()) {
      toast.error("The section was not saved: another resume was opened.");
      return;
    }

    // ✅ Step 4: For custom sections, save customSections array directly
    const isCustomSection = isCustomSectionName(openModalSection);

    let updatePayload: Record<string, unknown>;

    if (isCustomSection) {
      // resumeDataRef.current, not resumeData directly: a custom section
      // created just before this Save click goes through its own async
      // create-then-swap-id flow (handleCreateCustomSection), and the
      // "New field name" -> "+ Add Field" interactions happen in between.
      // If any of those state updates landed after this render's resumeData
      // closure was captured but before the click handler ran, `resumeData.
      // customSections` here is stale -- sending it as the FULL replacement
      // array silently wipes out the section that was just created (it was
      // never in this stale snapshot to begin with), even though local UI
      // state shows it correctly. resumeDataRef.current is kept live on
      // every render (see the ref assignment above) specifically to avoid
      // this class of bug -- it's already used this same way elsewhere in
      // this file (triggerAutoSave); this save path was the one place still
      // reading the closure directly.
      updatePayload = buildCustomSectionsSavePayload(resumeDataRef.current.customSections, isEnhancedResume);
    } else if (openModalSection === "Declaration") {
      // declaration, declarationDate, declarationPlace are all top-level fields — don't nest under a key
      updatePayload = transformFormDataToBackend(openModalSection) as Record<string, unknown>;
    } else {
      const sectionData = omitAccountManagedEmail(
        openModalSection,
        transformFormDataToBackend(openModalSection) as Record<string, unknown> | unknown[],
        isEnhancedResume
      );

      const backendKey =
        SECTION_KEY_MAP[openModalSection] ||
        openModalSection.toLowerCase().replace(/\s+/g, "_");

      updatePayload = buildBuilderSectionPayload(backendKey, sectionData);
    }

    // // console.log("📤 Sending payload:", updatePayload);

    // ✅ Step 5: Call update API safely (route to enhanced endpoint if needed)
    let saveResponse;
    if (isEnhancedResume) {
      const snakeToCamelMap: Record<string, string> = {
        personal_info: "personalInfo", professional_summary: "professionalSummary",
        skills: "skills", education: "education", work_experience: "workExperience",
        projects: "projects", certifications: "certifications", licenses: "licenses", achievements: "achievements",
        volunteering: "volunteering", internships: "internships", awards: "awards",
        hobbies: "hobbies", interests: "interests", languages: "languages",
        publications: "publications", patents: "patents", references: "references",
      };
      const camelPayload: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(updatePayload)) {
        camelPayload[snakeToCamelMap[k] || k] = v;
      }
      saveResponse = await updateEnhancedResume(resumeId, { enhanced_sections: camelPayload });
    } else {
      saveResponse = await updateResume(resumeId, updatePayload);
    }
    // Saved to its resume. Another resume opened while it was sent keeps its own data, order, score and ticks
    if (!lineTurn.stillOpen()) {
      saveSucceeded = true;
      // Its stored order and removed record still follow the Save (by its own id), as below: a removed section shows again
      try {
        const email = typeof window !== "undefined" ? localStorage.getItem("userEmail") : null;
        const order = peekSectionOrder(email, resumeId);
        if (isEnhancedResume) {
          if (order && !order.includes(openModalSection)) saveSectionOrder(email, resumeId, [...order, openModalSection]);
          setSectionRemoved(email, resumeId, openModalSection, null);
        } else {
          const stored = (update: (previous: string[]) => string[]) => { if (order) update(order); };
          restoreRemovedSectionAfterBuilderSave({ section: openModalSection, email, resumeId, setSectionOrder: stored });
        }
      } catch { /* storage is optional */ }
      // Its Manual Fix cards are not confirmed here (confirmSavedManualFixes): the provider's applyManualFix acts on the
      // resume open now, not on this one
      toast.success(`${shownName(openModalSection)} saved successfully!`);
      // An editor still on screen (not unmounted by the switch) closes this form only, if it is still open
      setOpenModalSection((open) => (open === savedSection ? null : open));
      return;
    }

    // ✅ Step 5b: Sync backend-assigned IDs back into context (builder + enhanced)
    const sectionToRespKey: Record<string, string> = {
      "Education": "education",
      "Work Experience": "workExperience",
      "Projects": "projects",
      "Certifications": "certifications",
      "Licenses and Credentials": "licenses",
      "Internships": "internships",
      "Achievements": "achievements",
      "Awards": "awards",
      "Volunteering": "volunteering",
      "Publications": "publications",
      "Patents": "patents",
      "References": "references",
      "Hobbies": "hobbies",
      "Interests": "interests",
      "Languages": "languages",
    };
    if (saveResponse && openModalSection) {
      const resp = saveResponse as unknown as Record<string, unknown>;
      // Enhanced response may nest section data under enhanced_resume
      const respSource = isEnhancedResume
        ? ((resp?.enhanced_resume as Record<string, unknown>) ?? resp)
        : resp;
      const enhancedData = isEnhancedResume && respSource?.enhanced_data && typeof respSource.enhanced_data === "object"
        ? respSource.enhanced_data as Record<string, unknown>
        : respSource;
      // A save can return ats_display/suggestions inside enhancer_state rather
      // than a top-level ats_score. Pass the complete response through the
      // normalizer so score, progress bars, and cards stay one snapshot.
      if (isEnhancedResume) {
        // The response is the only safe source for the freshly scored section.
        // Tell the synchronizer which editor was saved so a deduction that is
        // genuinely absent from its canonical breakdown remains visible as a
        // green fixed card instead of vanishing from the ATS rail.
        syncEnhancedScore(saveResponse, {
          resolvedSuggestionSections: [toSuggestionSectionKey(openModalSection)],
        });
      }
      const respKey = sectionToRespKey[openModalSection];
      if (respKey && Array.isArray(enhancedData[respKey])) {
        const backendItems = enhancedData[respKey] as Array<{ id?: string; _id?: string }>;
        setResumeData(prev => {
          const currentItems = prev[respKey as keyof typeof prev];
          if (!Array.isArray(currentItems)) return prev;
          const merged = (currentItems as Array<Record<string, unknown>>).map((item, idx) => {
            const backendId = backendItems[idx]?.id || backendItems[idx]?._id;
            return backendId ? { ...item, id: backendId } : item;
          });
          return { ...prev, [respKey]: merged };
        });
      }
      // Sync customSections for both builder and enhanced
      const syncedCustomSections = readSyncedCustomSections(resp, isEnhancedResume) as typeof resumeData.customSections | undefined;
      if (isCustomSection && syncedCustomSections && syncedCustomSections.length > 0) {
        setResumeData(prev => ({ ...prev, customSections: syncedCustomSections }));
      }
    }

    // A section removed from the sidebar is also removed from sectionOrder.
    // Saving data into that section again must restore it to the render order;
    // otherwise the API contains the item but every preview template hides it.
    if (isEnhancedResume && openModalSection) {
      setSectionOrder(previous => {
        const alreadyPresent = previous.includes(openModalSection);
        const restored = alreadyPresent ? previous : [...previous, openModalSection];
        try {
          const userEmail = typeof window !== "undefined" ? localStorage.getItem("userEmail") : null;
          const rid = getActiveResumeId();
          if (rid) saveSectionOrder(userEmail, rid, restored);
          // Saving data into the section puts it back for good: the next load may list it again.
          if (rid) setSectionRemoved(userEmail, rid, openModalSection, null);
        } catch { /* storage is optional */ }
        return alreadyPresent ? previous : restored;
      });
    } else if (openModalSection) {
      // Builder resume: the same restore for a section the user removed (see restoreRemovedSectionAfterBuilderSave).
      try {
        restoreRemovedSectionAfterBuilderSave({
          section: openModalSection,
          email: typeof window !== "undefined" ? localStorage.getItem("userEmail") : null,
          resumeId: getActiveResumeId(),
          setSectionOrder,
        });
      } catch { /* storage is optional */ }
    }

    // The Save call above (bulk_update_enhanced) only saves the data: it does NOT re-score, and
    // neither does the autosave. The score and the cards move through /enhance/apply, so confirm the
    // Manual Fix cards this Save objectively satisfied (e.g. Contact "Missing location") here, as the
    // autosave does. The server notices the resume changed since the scan, scans it once, and
    // answers with the refreshed score and cards. An already-applied card answers
    // "already_applied". Any failure is non-fatal because the data itself is already saved.
    if (isEnhancedResume && openModalSection) {
      void confirmSavedManualFixes(openModalSection, resumeDataRef.current).catch(() => undefined);
    }

    // ✅ Step 6: Mark section complete + clear all validation
    // For custom sections: only mark green when all fields have values
    const isComplete = isCustomSection
      ? (() => {
          const cs = findCustomSectionByName(resumeDataRef.current.customSections, openModalSection);
          return !!(cs && cs.fields.length > 0 && cs.fields.every(field => {
            if (field.fieldType === 'list') return (field.value as string[]).some(v => v.trim() !== '');
            return String(field.value).trim() !== '';
          }));
        })()
      // Every other section: the one completion rule (the card's tick and the sidebar use it too). Forcing `true` here
      // showed a green tick that the next change took away, e.g. a Skills save whose skills the domain does not print.
      // Personal Info is saved from the form, which the resume does not hold yet: check what was just saved. A section
      // the rule does not cover (Declaration and the like, also saved from the form) keeps the tick its Save validated.
      : (() => {
          const rule = (data: unknown) =>
            sectionHasSavedData(data as never, openModalSection, getActiveDomain(), { enhanced: isEnhancedResume });
          if (openModalSection === "Personal Info") {
            const saved = transformFormDataToBackend(openModalSection) as Record<string, unknown>;
            return rule({ ...resumeDataRef.current, personalInfo: { ...resumeDataRef.current.personalInfo, ...saved } });
          }
          const ruleCovers = Boolean(SECTION_STATE_KEYS[openModalSection])
            || openModalSection === "Skills" || openModalSection === "Professional Summary";
          return ruleCovers ? rule(resumeDataRef.current) : true;
        })();
    setCompletionStatus((prev) => ({
      ...prev,
      [openModalSection]: isComplete,
    }));

    clearErrors(sectionFields); // remove local validation
    saveSucceeded = true;
    toast.success(`${shownName(openModalSection)} saved successfully!`);
    bumpResumeSavedVersion();
    closeModal();
  } catch (error) {
    saveError = error;
    const axiosError = error as { response?: { data?: { error?: { message?: string; details?: { validation_errors?: Array<{ field: string; message: string }> } } } } };
    const validationErrors = axiosError?.response?.data?.error?.details?.validation_errors;

    if (validationErrors && validationErrors.length > 0) {
      // Set inline field errors and show exact messages from the API
      const fieldErrors: Record<string, string> = {};
      validationErrors.forEach(ve => {
        // field format: "personalInfo → phone" → extract key after "→ "
        const fieldKey = ve.field.includes("→") ? ve.field.split("→").pop()?.trim() ?? ve.field : ve.field;
        fieldErrors[fieldKey] = ve.message;
        toast.error(ve.message, { duration: 6000 });
      });
      setErrors(prev => ({ ...prev, ...fieldErrors }));
    } else if (axiosError?.response?.data?.error?.message) {
      toast.error(axiosError.response.data.error.message);
    } else if (error instanceof Error) {
      toast.error(error.message || "Failed to save section.");
    } else {
      toast.error("Unexpected error occurred while saving.");
    }
  } finally {
    if (savesCustomSections) customFormSavesWaiting.current -= 1;
    lineTurn.release();
    endExplicitSave({ explicitSaveInProgressRef, setIsSaving });
    // Not once another resume is open: the autosave would run in the editor that is gone, and its answer would go into
    // the resume open now
    if (lineTurn.stillOpen()) restoreCancelledAutosave({ cancelledQueuedAutosave, saveSucceeded, blockedByValidation, saveError, section: savedSection, triggerAutoSave });
  }
};



  // Custom section add/delete must save through the SAME resume the modal
  // is actually editing. Both callers below used to always call the builder's
  // updateResume(resumeId, ...) -- PATCH /resumes/{id} -- even when editing
  // an enhanced resume, whose data lives in a completely different
  // collection under a different id. The add/delete appeared to work (the
  // optimistic local state updated immediately) but never reached the
  // enhanced resume's stored document, so it was silently lost on reload.
  const persistCustomSections = async (
    resumeId: string,
    updatedSections: typeof resumeData.customSections,
    superseded?: () => boolean,
  ): Promise<typeof resumeData.customSections | undefined> => {
    const previousSections = resumeDataRef.current.customSections || [];
    const hadGeneratedCoreCompetencies = previousSections.some(
      section => section.source === "core_competencies",
    );
    const retainsGeneratedCoreCompetencies = (updatedSections || []).some(
      section => section.source === "core_competencies",
    );
    const coreCompetenciesDismissed = resumeDataRef.current.coreCompetenciesDismissed === true
      || (hadGeneratedCoreCompetencies && !retainsGeneratedCoreCompetencies);
    if (coreCompetenciesDismissed && !resumeDataRef.current.coreCompetenciesDismissed) {
      resumeDataRef.current = {
        ...resumeDataRef.current,
        coreCompetenciesDismissed: true,
      };
      setResumeData(previous => ({ ...previous, coreCompetenciesDismissed: true }));
    }
    if (isEnhancedResume) {
      return persistEnhancedCustomSections(resumeId, updatedSections || [], coreCompetenciesDismissed, superseded);
    }
    const response = await updateResume(resumeId, {
      customSections: updatedSections,
      coreCompetenciesDismissed,
    } as Parameters<typeof updateResume>[1]);
    return response.customSections;
  };

  const handleCreateCustomSection = (name: string) => {
    // `sections` is only the local sidebar display-order state -- it never
    // learns about a custom section that was created any other way than
    // through this exact button (e.g. directly via the API/Swagger, or a
    // section synced from the backend but not yet reflected in
    // sectionOrder). Checking resumeData.customSections too closes that
    // gap: it's the actual source of truth for which custom sections exist,
    // so a name collision is caught regardless of how the existing one got
    // there. Without this, "Strengths" already existing server-side didn't
    // stop a second, differently-id'd "Strengths" from being created here --
    // two real sections with the same name, both rendered in the preview.
    const liveCustomSections = resumeDataRef.current.customSections || [];
    const alreadyExists =
      sections.some((s) => s.name.toLowerCase() === name.toLowerCase()) ||
      Boolean(findCustomSectionByName(liveCustomSections, name));
    if (alreadyExists) {
      toast.error(`"${name}" section already exists`);
      return;
    }
    const newSection: CustomSection = {
      id: `custom_${typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}_${Math.random().toString(36).slice(2)}`}`,
      sectionName: name,
      fields: [],
    };
    // `addCustomSection` schedules a React state update. Update this ref now
    // as well, so a second create event in the same render cycle uses the
    // first section in its full-snapshot request instead of replacing it.
    const updatedSections = [...liveCustomSections, newSection];
    resumeDataRef.current = { ...resumeDataRef.current, customSections: updatedSections };
    addCustomSection(newSection);
    handleAddSection({ name, ai: false });
    // Add to sectionOrder so templates render it
    setSectionOrder(prev => [...prev, name]);
    // Block the section modal until the backend UUID is assigned
    pendingCustomSections.current.add(name);
    // Persist to backend (fire-and-forget)
    const resumeId = getActiveResumeId();
    // The resume the new section belongs to is the one whose data the editor holds now. While the create waits for
    // its turn or is sent, another resume can be opened: its data then replaces this one (the provider stays), and
    // nothing of this create may go into it. The provider says which resume is open (see resumeOwner).
    const ownerId = resumeDataRef.current.resume_id;
    const ofOwner = (data: { resume_id?: string } | undefined) => data?.resume_id === ownerId;
    const stillOpen = resumeOwner(openResume);
    // The new section's row, taken out of this resume's stored lists only (another resume may be open now)
    const forgetStoredRow = (id: string) => {
      try {
        const owner = typeof window !== "undefined" ? localStorage.getItem("userEmail") : null;
        const order = peekSectionOrder(owner, id);
        if (order?.includes(name)) saveSectionOrder(owner, id, order.filter(n => n !== name));
        const added = peekAddedSections(owner, id);
        if (added.includes(name)) saveAddedSections(owner, id, added.filter(n => n !== name));
      } catch { /* storage is optional */ }
    };
    if (resumeId && resumeId !== "null" && resumeId !== "undefined") {
      // resumeDataRef.current, not resumeData: same stale-closure risk as
      // the save/delete/render paths -- sending a stale customSections list
      // as the full replacement here would silently drop any other very
      // recent custom-section change along with this create.
      // In its turn in the save line, with the sections as they are then (an earlier list save may have answered);
      // the backend ids are in place before the next save of the line starts
      void inSaveLine(async () => {
        // Another resume opened while it waited (the editor now holds its data): this resume's sections are not at hand,
        // so nothing is sent; the row goes from this resume's stored order, so no empty row comes back when it is opened
        if (!stillOpen()) {
          forgetStoredRow(resumeId);
          toast.error(`"${name}" was not saved: another resume was opened. Please create it again.`);
          return;
        }
        // By name: a list save before it may already have sent the new section and given it its backend id
        const live = resumeDataRef.current.customSections || [];
        const syncedCustomSections = await persistCustomSections(resumeId, findCustomSectionByName(live, name) ? live : [...live, newSection]);
        // Said once it is saved: a create that is not sent, or is refused, says so instead
        toast.success(`"${name}" created and added to sections`);
        // Saved to this resume. If another resume was opened (or the editor closed) while it was sent, the answer goes
        // into nothing on screen: the provider's data is checked by its own id below too
        if (!stillOpen()) return;
        // Sync the real backend UUID into context so subsequent saves UPDATE instead of INSERT. Only the new section's
        // id: a change made to the sections while this save waited or was sent is not in its answer (its own save comes
        // after it), and the other sections already have theirs.
        // An older list answer applied while this create waited can have taken the new section out of the list: it goes
        // back as the server saved it (a delete of it waits behind this create, so it was not deleted).
        // (An answer without the sections leaves it as it was sent.)
        const created = findCustomSectionByName(syncedCustomSections, name) ?? newSection;
        const withCreated = (sections: CustomSection[] | undefined) => {
          const list = sections || [];
          if (!findCustomSectionByName(list, name)) return [...list, created];
          if (created.id === newSection.id || !list.some(section => section.id === newSection.id)) return list;
          return list.map(section => (section.id === newSection.id ? { ...section, id: created.id } : section));
        };
        const before = resumeDataRef.current.customSections || [];
        const after = withCreated(before);
        if (after !== before) {
          resumeDataRef.current = { ...resumeDataRef.current, customSections: after };
          setResumeData(prev => (ofOwner(prev) ? { ...prev, customSections: withCreated(prev.customSections) } : prev));
        }
        // This create already landed on the backend -- same fix as Skills.tsx's
        // individual add/delete endpoints: bump so the preview panel's
        // server-rendered image (keyed on resumeSavedVersion, not live
        // resumeData) refetches now instead of staying on its pre-create
        // snapshot until an unrelated save or a page refresh.
        bumpResumeSavedVersion();
      })
        .catch(() => {
          // Another resume is open now: only this resume's stored row goes (the open resume's state is not touched)
          if (!stillOpen()) {
            forgetStoredRow(resumeId);
            toast.error(`Failed to save "${name}" to the server. Please try creating it again.`);
            return;
          }
          // A list save before it already sent the section and the server gave it its id: it is saved, nothing goes back
          const onServer = findCustomSectionByName(resumeDataRef.current.customSections, name);
          if (onServer && onServer.id !== newSection.id) return;
          // Its stored row goes too, also when the builder was left meanwhile (the state below is then gone)
          forgetStoredRow(resumeId);
          // Roll back the optimistic local state applied above (
          // addCustomSection, sectionOrder). Without this, a failed create
          // left a permanent ghost: sectionOrder is persisted to
          // localStorage, so the section kept reappearing as a sidebar tile
          // on every future page load even though the backend never had it
          // -- clicking it opened a modal with the right title (just an
          // echo of the name) but a genuinely blank body, since
          // resumeData.customSections (fetched fresh from the backend) had
          // no matching entry. `sections` itself isn't touched directly
          // here -- it's a controlled prop synced from sectionOrder by the
          // parent (ResumeSide), so removing the name from sectionOrder
          // reconciles the sidebar tile away on its own.
          resumeDataRef.current = {
            ...resumeDataRef.current,
            customSections: (resumeDataRef.current.customSections || []).filter(
              section => section.id !== newSection.id,
            ),
          };
          removeCustomSection(newSection.id);
          setSectionOrder(prev => prev.filter(n => n !== name));
          toast.error(`Failed to save "${name}" to the server. Please try creating it again.`);
        })
        .finally(() => {
          pendingCustomSections.current.delete(name);
        });
    } else {
      pendingCustomSections.current.delete(name);
      toast.success(`"${name}" created and added to sections`);
    }
    setNewCustomSectionName("");
    setIsAddingCustomSection(false);
  };

  // Last button clicked inside an inline section form (anchor for the AI suggestions popover).
  const inlineAnchorRef = useRef<HTMLElement | null>(null);
  const bulletsInList = !fixSection || openModalSection !== fixSection;
  const inlineEditorContext = useMemo(() => ({ anchorRef: inlineAnchorRef, overlayHost, bulletsInList }), [overlayHost, bulletsInList]);

  // Section form shared by the modal and the inline (accordion) editor.
  const renderSectionBody = () => (
    <div className="contents" data-section-editor>
      {(() => {
                if (!openModalSection) return null;
                // Render CustomSectionEditor only if it's a custom section (never for a
                // reserved standard name).
                //
                // resumeDataRef.current, not resumeData: a section created
                // moments before this modal opened can still be missing from
                // this render's resumeData snapshot (same stale-closure class
                // as the save/delete paths above). A false miss here doesn't
                // error -- it silently falls through past `if (!Component)
                // return null`, since a custom section name was never
                // registered in sectionComponents either, rendering a
                // completely blank modal body (no fields, no "+ Add Field"
                // row, just Save/Cancel) instead of the actual editor.
                const customSection = !SECTION_KEY_MAP[openModalSection ?? ""]
                  ? findCustomSectionByName(
                      resumeDataRef.current.customSections,
                      openModalSection,
                    )
                  : undefined;
                if (customSection) {
                  return <CustomSectionEditor section={customSection} />;
                }
                const Component = sectionComponents[openModalSection];
                if (!Component) return null;
                return (
                  <Component
                    key={`${openModalSection}-${modalMountVersion}`}
                    formData={formData}
                    errors={errors}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    onDraftChange={setOpenFormHasDraft}
                  />
                );
              })()}
    </div>
  );

  // Autosave status + Cancel / Save, shared by the modal and the inline editor.
  // The Summary form has the new design (a boxed form with a neutral Cancel); the other sections follow one by one.
  const boxedForm = openModalSection === "Professional Summary";
  const renderSectionFooter = (compact: boolean) => (
    <div className={`flex items-center justify-between gap-3 ${compact ? "mt-4 min-h-10" : "border-t border-gray-200 mt-4 pt-4"}`}>
      <div className="flex items-center gap-1.5 text-xs leading-none min-w-0">
        {isAutoSaving && (
          <>
            <div className="w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full animate-spin shrink-0" />
            <span className="text-blue-500 truncate">Auto-saving…</span>
          </>
        )}
        {!isAutoSaving && lastSaved && (
          <span className="text-green-600 truncate">
            ✓ Saved {lastSaved.toLocaleTimeString()}
          </span>
        )}
      </div>

      <div className="flex gap-3 shrink-0">
        <button
          onClick={closeModal}
          disabled={isSaving}
          className={compact
            ? `h-10 min-w-[96px] rounded-md border bg-white text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed ${
                boxedForm ? "border-[#d5deec] text-gray-800 hover:bg-gray-50" : "border-[#1d4fa8] text-[#1d4fa8] hover:bg-[#eef3fa]"
              }`
            : "text-[16px] bg-gray-100 text-gray-700 font-semibold rounded-lg min-h-[48px] min-w-[112px] hover:bg-gray-200 transition disabled:opacity-50 disabled:cursor-not-allowed"}
        >
          Cancel
        </button>
        <button
          onClick={handleSaveForm}
          disabled={isSaving}
          className={compact
            ? "h-10 min-w-[96px] rounded-md bg-[#1d4fa8] text-sm font-semibold text-white hover:bg-[#184488] transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            : "text-[16px] bg-[#2557a7] font-semibold text-white min-h-[48px] min-w-[112px] rounded-lg hover:bg-[#184284] transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"}
        >
          {isSaving ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            "Save"
          )}
        </button>
      </div>
    </div>
  );

  // sections[] is the live main list — count grows when user adds a section, shrinks when they delete one
  const totalSections = sections.length;
  // A section counts as complete when it was Saved OR its saved data is filled in, so the
  // counter matches what the preview renders even for data that arrived via autosave/load.
  const isSectionComplete = (name: string) =>
    Boolean(completionStatus[name]) || sectionHasSavedData(savedResumeData as never, name, getActiveDomain(), { enhanced: isEnhancedResume });
  const completedCount = sections.filter((s) => isSectionComplete(s.name)).length;
  const completionPercentage = totalSections > 0 ? Math.round((completedCount / totalSections) * 100) : 0;


  // A section with content shows its items (checkbox + pencil) while its form is closed, one section at a time:
  // Personal Info when the editor loads, and opening another section closes it.
  const [openList, setOpenList] = useState<string | null>("Personal Info");
  // The section whose form is open is the one whose list shows again when the form closes.
  useEffect(() => { if (openModalSection) setOpenList(openModalSection); }, [openModalSection]);
  // The summary's AI Writer panel, and the question before the summary is deleted.
  const [summaryAI, setSummaryAI] = useState(false);
  const [confirmSummaryDelete, setConfirmSummaryDelete] = useState(false);
  useEffect(() => { if (openList !== "Professional Summary" || openModalSection) setSummaryAI(false); }, [openList, openModalSection]);
  // What a pencil asked for: once that section's form is open, its entry is opened (or the chosen AI suggestion put in
  // it) and the cursor goes to the field.
  const [editTarget, setEditTarget] = useState<{ section: string; focus?: string; entryIndex?: number; summary?: string } | null>(null);
  useEffect(() => {
    if (!editTarget) return;
    const { section, focus, entryIndex, summary } = editTarget;
    if (openModalSection !== section) { setEditTarget(null); return; }
    if (entryIndex === undefined && summary === undefined) return focusFormField(focus);
    // The section's editor listens once it is mounted
    const send = window.setTimeout(() => {
      window.dispatchEvent(summary === undefined
        ? new CustomEvent("resume-open-entry", { detail: { section, entryIndex } })
        : new CustomEvent("resume-use-summary", { detail: { text: summary } }));
    }, 80);
    const stop = focusFormField(focus, 160);
    return () => { window.clearTimeout(send); stop(); };
  }, [openModalSection, editTarget]);
  const hiddenPersonal = useHiddenPersonal(accountEmail, contextResumeId);
  const hiddenContent = useHiddenContent(accountEmail, contextResumeId);
  const activeDomain = inline ? getActiveTemplateDomain(accountEmail) : undefined;
  const openFormAt = (section: string, target: { focus?: string; entryIndex?: number; summary?: string }) => {
    setFixSection(null);
    setEditTarget({ section, ...target });
    handleToggleSection(section);
  };
  // The summary's own changes: how many were made and are unanswered, and the text the server last accepted
  // (per resume: one opened while another's saves wait keeps its own count and text)
  const summarySaves = useRef(new Map<string | undefined, { made: number; pending: number; accepted: string }>());
  // `owner`: the resume the change was made on; when another resume is open by the time a save answers, its data is
  // left alone
  const showSummary = (summary: string, owner = resumeDataRef.current.resume_id) => {
    if (resumeDataRef.current.resume_id !== owner) return;
    resumeDataRef.current = { ...resumeDataRef.current, professionalSummary: { ...resumeDataRef.current.professionalSummary, summary } };
    setResumeData((data) => (data.resume_id !== owner ? data : { ...data, professionalSummary: { ...data.professionalSummary, summary } }));
  };
  // A change of the summary made from the list (Duplicate, Delete): shown at once, saved after the saves before it, put
  // back when the save is refused. The section itself stays: every resume has one.
  const saveSummary = (summary: string, done: string, failed: string) => {
    const rid = getActiveResumeId();
    // The resume the change is made on: another one opened while it waits is neither sent its text nor changed
    const owner = resumeDataRef.current.resume_id;
    const state = summarySaves.current.get(owner) ?? { made: 0, pending: 0, accepted: "" };
    summarySaves.current.set(owner, state);
    if (!state.pending) state.accepted = resumeDataRef.current.professionalSummary?.summary || "";
    const turn = ++state.made;
    state.pending += 1;
    showSummary(summary, owner);
    const shown = () => resumeDataRef.current.professionalSummary?.summary || "";
    void saveLine.run(async (superseded, stillOpen) => {
      try {
        // An autosave on its way carries the older text: it lands first
        await autoSaveInFlightRef.current;
        if (!rid) throw new Error("Resume ID is missing");
        if (!stillOpen()) throw new AnotherResumeOpened();
        // The last change sends the text as it is now: what was typed in the form while it waited is not overwritten
        const sent = turn === state.made ? shown() : summary;
        const next = { summary: sent, targetRole: resumeDataRef.current.professionalSummary?.targetRole || "" };
        if (isEnhancedResume) {
          // An answer that no longer matches the editor must not replace what it shows
          // (and another resume opened while it was sent is not given this one's answer)
          const elsewhere = () => !stillOpen();
          const overtaken = () => superseded() || elsewhere() || (turn === state.made && shown() !== sent);
          const answer = await updateEnhancedResume(rid, { enhanced_sections: { professionalSummary: next } }, { superseded: overtaken });
          if (!elsewhere()) syncEnhancedScore(answer);
        } else {
          await updateResume(rid, buildBuilderSectionPayload("professional_summary", next));
        }
        state.accepted = sent;
        if (stillOpen()) bumpResumeSavedVersion();
        toast.success(done);
      } catch (error) {
        if (error instanceof AnotherResumeOpened) {
          toast.error("The summary was not changed: another resume was opened.");
          return;
        }
        logger.error("Could not save the summary", error);
        toast.error(failed);
        // A later change is on its way, or the text was edited since: there is nothing to put back
        if (stillOpen() && turn === state.made && shown() === summary) showSummary(state.accepted, owner);
      } finally {
        state.pending -= 1;
      }
    });
  };
  const duplicateSummary = () => {
    const doubled = duplicatedSummary(resumeData.professionalSummary?.summary || "");
    if (doubled === null) {
      toast.error(`The summary is too long to duplicate: it can have at most ${SUMMARY_MAX_LENGTH} characters.`);
      return;
    }
    saveSummary(doubled, "Summary duplicated.", "The summary could not be duplicated. Please try again.");
  };
  const deleteSummary = () => {
    setConfirmSummaryDelete(false);
    saveSummary("", "Summary deleted.", "The summary could not be deleted. Please try again.");
  };
  const entryLists = useEntrySections({
    line: saveLine,
    resumeData,
    setResumeData,
    dataRef: resumeDataRef,
    resumeId: getActiveResumeId,
    enhanced: isEnhancedResume,
    // Only waits: an autosave still queued for a form just closed must run (it reads the latest data)
    settle: async () => { await autoSaveInFlightRef.current; },
    onSaved: (response) => {
      if (isEnhancedResume && response) syncEnhancedScore(response as Parameters<typeof syncEnhancedScore>[0]);
      bumpResumeSavedVersion();
    },
    owner: accountEmail,
    contextResumeId,
    hidden: hiddenContent,
    openList,
    openForm: openModalSection,
    openEntry: (section, entryIndex, focus) => openFormAt(section, { entryIndex, focus }),
  });
  dragListRef.current = entryLists.onDragEnd;
  // The lists of the user's own sections
  const customList = useCustomSectionList({
    line: saveLine,
    resumeData,
    setResumeData,
    dataRef: resumeDataRef,
    resumeId: getActiveResumeId,
    owner: accountEmail,
    contextResumeId,
    hidden: hiddenContent,
    persist: persistCustomSections,
    settle: async () => { await autoSaveInFlightRef.current; },
    formSaveWaits: () => customFormSavesWaiting.current > 0,
    onSaved: () => bumpResumeSavedVersion(),
    openList,
    openForm: openModalSection,
    openFormAt: (section, focus) => openFormAt(section, { focus }),
  });
  dragCustomRef.current = customList.onDragEnd;
  // Skills: Delete on each, and Add Skill under them
  const skillList = useSkillList({
    enhanced: isEnhancedResume, owner: accountEmail, contextResumeId, line: saveLine, openList, openForm: openModalSection,
  });
  dragSkillRef.current = (result) => {
    if (result.destination) skillList.move(result.source.index, result.destination.index);
  };

  const itemsOf = (name: string): Array<ContentItem & Pick<ListedItem, "block" | "actions">> => {
    if (!inline) return [];
    if (name === "Professional Summary") {
      return sectionItems(name, resumeData).map((item) => (item.key !== "summary" ? item : {
        ...item,
        block: true,
        actions: [
          { label: "AI Writer", icon: <Sparkles size={14} aria-hidden="true" />, onClick: () => setSummaryAI(true) },
          { label: "Edit Summary", icon: <Pencil size={14} aria-hidden="true" />, onClick: () => openFormAt(name, { focus: item.focus }) },
          { label: "Duplicate Summary", icon: <Copy size={14} aria-hidden="true" />, onClick: duplicateSummary },
          { label: "Delete Summary", icon: <Trash2 size={14} aria-hidden="true" />, onClick: () => setConfirmSummaryDelete(true), danger: true },
        ],
      }));
    }
    if (name === "Skills") {
      return sectionItems(name, resumeData)
        .map((item) => ({ ...item, ...skillList.actionsFor(item, () => openFormAt(name, { focus: item.focus })) }));
    }
    if (name !== "Personal Info") return sectionItems(name, resumeData);
    return personalDetails(resumeData.personalInfo, activeDomain)
      .map((detail) => ({ ...detail, focus: `[name="${detail.key}"]` }));
  };

  // Under the summary's items, or under its Add button: the AI Writer's panel. An empty summary has no item to carry
  // the "AI Writer" button, so it gets one here.
  const summaryWriter = (items: ContentItem[]) => {
    if (summaryAI) {
      return (
        <SummaryAIWriter
          role={resumeData.professionalSummary?.targetRole || ""}
          onClose={() => setSummaryAI(false)}
          onPreview={(text) => setSummaryPreview(contextResumeId, text)}
          onAddRole={() => openFormAt("Professional Summary", { focus: 'input:not([type="hidden"])' })}
          onUse={(text) => openFormAt("Professional Summary", { focus: '[contenteditable="true"]', summary: text })}
        />
      );
    }
    if (items.some((item) => item.key === "summary")) return null;
    return (
      <button type="button" className={`${ADD_BUTTON} mt-3 w-full py-2`} onClick={() => setSummaryAI(true)}>
        <Sparkles size={14} aria-hidden="true" />AI Writer
      </button>
    );
  };

  // The rows of the list: the listed sections, with the hidden ones in their places (not while one section is open alone).
  // The AI Writer of the summary takes the list over like an open form does: only the Summary is shown.
  // The small skill form takes the list over too
  const aiSection = !inline || openModalSection !== null ? null
    : summaryAI ? "Professional Summary" : skillList.form ? "Skills" : customList.assistantSection ?? entryLists.assistantSection;
  const aiFocus = aiSection !== null;
  const alone = focusOpenSection || aiFocus;
  const shownHidden = alone ? [] : hiddenSections;
  const rows: { name: string; ai: boolean; hidden?: boolean }[] = [
    ...(aiFocus ? sections.filter((section) => section.name === aiSection) : listedSections),
  ];
  shownHidden.forEach(({ name, ai, at }) => rows.splice(at, 0, { name, ai, hidden: true }));
  const rowTitle = (name: string) => sectionTitleOf(titleOverrides, name) ?? getSectionDisplayName(name, sectionTitleContext, listedSectionNames);

  return (
    // Keep every editor area in one normal-flow column. ResumeSide places
    // EditorTab inside a vertical flex container; returning a fragment here
    // made the draggable list, Add New Sections, and Custom Sections separate
    // flex items. On a long resume the list could shrink while its cards still
    // painted at their intrinsic height, putting later controls on top of
    // cards such as Ports Experience and Sea Service Record.
    <div className="flex shrink-0 min-w-0 flex-col pb-6">
      {inline ? (
        <div className="mb-3 rounded-xl border border-[#e3e9f2] bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900">Resume Progress</h3>
            <span className="text-sm font-bold text-gray-900">{completedCount}/{totalSections}</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completionPercentage}
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]"
          >
            <div className="h-full rounded-full bg-[#1d4fa8] transition-[width] duration-300" style={{ width: `${completionPercentage}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-gray-600">{completionPercentage}% completed</p>
        </div>
      ) : (
        <div className="flex items-center justify-between mb-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-[#2557a7] mb-2">
              Resume Sections
            </h3>
            <p className="text-xs text-gray-800">
              Complete each section to build a perfect resume
            </p>
          </div>
          <div className="relative">
            <CircularProgress percentage={completionPercentage} totalSections={totalSections} completedCount={completedCount} size={54} strokeWidth={4} />
          </div>
        </div>
      )}


      <div className={inline && !alone ? "rounded-xl border border-[#e3e9f2] bg-white p-3" : undefined}>
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="sections">
          {(provided: DroppableProvided) => (
            <div
              ref={provided.innerRef}
              {...provided.droppableProps}
              className={inline ? "flex flex-col gap-1.5 rounded-xl" : "flex flex-col gap-2 p-1 rounded-xl"}
            >
              {rows.map((s, rowIndex) => {
                const Icon = sectionIcons[s.name] || LayoutGrid;
                // The section's place among the listed sections (hidden rows are not counted). A hidden one has none.
                const items = s.hidden ? [] : itemsOf(s.name);
                // Nothing in it yet: it opens to a message and an Add button. (A list whose saved entries have no
                // name to list still has data, and opens its form.)
                const ownItems = inline && !s.hidden && !SECTION_KEY_MAP[s.name] && customList.hasItems(s.name);
                const empty = inline && !s.hidden && items.length === 0 && !ownItems
                  && (!SECTION_STATE_KEYS[s.name] || isSectionKnownEmpty(resumeData as never, s.name));
                const opensHere = empty || ownItems || items.length > 0;
                const originalIndex = s.hidden ? -1 : alone
                  ? sections.findIndex((section) => section.name === s.name)
                  : !inline && activeSection !== null ? activeSection : rowIndex - shownHidden.filter((h) => h.at < rowIndex).length;
                const id = s.hidden ? `hidden-${s.name}` : `${s.name}-${originalIndex}`;
                // Saved content only: an unsaved draft never reached the server preview.
                const hadContentBeforeDelete = !isSectionKnownEmpty(savedResumeData as never, s.name);


                return (
                  <Draggable
                    key={id}
                    draggableId={id}
                    index={shownHidden.length ? rowIndex : originalIndex}
                    // A hidden row is part of the list so rows can be dragged past it; it cannot be dragged itself.
                    isDragDisabled={s.hidden || (!inline && activeSection !== null) || alone}
                  >
                    {(p: DraggableProvided, snap: DraggableStateSnapshot) => (
                      <div
                        ref={p.innerRef}
                        {...p.draggableProps}
                        className={`transition-transform duration-200 ease-in-out ${
                          // No scale at rest: a scaled box would misplace the jobs and bullets dragged inside it
                          snap.isDragging ? "scale-[1.01]" : ""
                        }`}
                      >
                        <SectionItem
                          title={rowTitle(s.name)}
                          icon={<Icon size={16} />}
                          ai={s.ai}
                          dragHandleProps={p.dragHandleProps}
                          isDragging={snap.isDragging}
                          hidden={s.hidden}
                          isActive={!s.hidden && openModalSection === s.name}
                          // The row opens and closes the section's items, or its Add button when it has none; the form
                          // opens from that button, a pencil or the menu. A click on the row of an open form closes it.
                          onToggle={() => (opensHere && openModalSection !== s.name
                            ? setOpenList((open) => (open === s.name ? null : s.name))
                            : handleToggleSection(s.name))}
                          summary={opensHere && openList === s.name ? (
                            // The small skill form, also for the first skill of an empty Skills section
                            (s.name === "Skills" ? skillList.form : null) ?? (empty ? (
                              <>
                                <EmptySection
                                  {...emptySectionText(s.name, rowTitle(s.name))}
                                  onAdd={s.name === "Skills" ? skillList.add : () => openFormAt(s.name, ENTRY_SECTIONS[s.name] ? { entryIndex: -1 } : {})}
                                />
                                {s.name === "Professional Summary" && summaryWriter(items)}
                              </>
                            ) : null) ?? entryLists.listOf(s.name) ?? (SECTION_KEY_MAP[s.name] ? null : customList.listOf(s.name)) ?? (
                            <>
                              {s.name === "Skills" ? (
                                <SkillCategoryList
                                  name={`${rowTitle(s.name)} items`}
                                  rows={[...skillList.rows, { id: "", label: "", keys: items.map((item) => item.key).filter((key) => !skillList.rows.some((row) => row.keys.includes(key))) }]
                                    .map((row) => ({ ...row, listed: items.filter((item) => row.keys.includes(item.key)) }))
                                    .filter((row) => row.listed.length)
                                    .map((row) => ({
                                      id: row.id,
                                      label: row.label,
                                      content: (
                                        <PersonalDetailsList
                                          name={`${row.label || rowTitle(s.name)} skills`}
                                          details={row.listed}
                                          hidden={hiddenContent}
                                          onToggle={(key, shown) => setContentHidden(accountEmail, contextResumeId, key, !shown)}
                                          onEdit={(item) => openFormAt(s.name, { focus: item.focus, entryIndex: item.entryIndex })}
                                        />
                                      ),
                                    }))}
                                />
                              ) : (
                                <PersonalDetailsList
                                  name={s.name === "Personal Info" ? "Personal details" : `${rowTitle(s.name)} items`}
                                  details={items}
                                  hidden={s.name === "Personal Info" ? hiddenPersonal : hiddenContent}
                                  onToggle={(key, shown) => (s.name === "Personal Info" ? setPersonalHidden : setContentHidden)(accountEmail, contextResumeId, key, !shown)}
                                  onEdit={(item) => openFormAt(s.name, { focus: item.focus, entryIndex: item.entryIndex })}
                                />
                              )}
                              {s.name === "Skills" && skillList.addButton}
                              {s.name === "Professional Summary" && summaryWriter(items)}
                            </>
                            )
                          ) : undefined}
                          onDelete={() => deleteSectionNamed(s.name)}
                          onDeleteAsync={(() => {
                            // Enhanced resumes do not use the builder section-delete
                            // route. Clear the section through the enhanced PATCH API,
                            // then update the sidebar only after persistence succeeds.
                            if (isEnhancedResume && SECTION_KEY_MAP[s.name]) {
                              return async () => {
                                const rid = getActiveResumeId();
                                if (!rid || rid === "null" || rid === "undefined") {
                                  throw new Error("Enhanced resume ID is missing");
                                }
                                const enhancedSectionKeyMap: Record<string, string> = {
                                  work_experience: "workExperience",
                                  professional_summary: "professionalSummary",
                                  personal_info: "personalInfo",
                                };
                                const backendKey = SECTION_KEY_MAP[s.name];
                                const enhancedKey = enhancedSectionKeyMap[backendKey] || backendKey;
                                const stillOpen = resumeOwner(openResume);
                                const deleteResponse = await updateEnhancedResume(rid, {
                                  enhanced_sections: { [enhancedKey]: [] },
                                });
                                // Deleted on its resume; another resume opened meanwhile is not changed
                                if (!stillOpen()) return;
                                // Prefer the server recalculation. The local projection is
                                // retained only for older API deployments that return no
                                // score snapshot at all.
                                const responseRecord = deleteResponse as unknown as Record<string, unknown>;
                                const containsScore = [
                                  responseRecord.ats_display,
                                  responseRecord.ats_breakdown,
                                  responseRecord.ats_score,
                                  (responseRecord.enhancer_state as Record<string, unknown> | undefined)?.ats_display,
                                  (responseRecord.enhancer_state as Record<string, unknown> | undefined)?.ats_breakdown,
                                ].some(Boolean);
                                if (containsScore) syncEnhancedScore(deleteResponse);
                                else removeEnhancedScoreSection(s.name);
                                deleteSectionNamed(s.name);
                              };
                            }

                            // resumeDataRef.current, not resumeData/
                            // isCustomSectionName's own (also resumeData-based)
                            // check: a section created moments before this
                            // render settles can be missing from this render's
                            // resumeData snapshot, making this lookup a false
                            // miss. That silently returns undefined here, which
                            // falls SectionItem back to its generic
                            // deleteResumeSection(sectionKey) path -- built for
                            // fixed sections (SECTION_POLICIES), not custom
                            // ones -- and 400s with "Unknown section", surfaced
                            // as this exact "Failed to delete section" alert.
                            const liveCustomSections = resumeDataRef.current.customSections || [];
                            const customSection = !SECTION_KEY_MAP[s.name]
                              ? findCustomSectionByName(liveCustomSections, s.name)
                              : undefined;
                            // Only fixed sections use the generic DELETE route. A tile
                            // that is not a fixed section but has no customSections
                            // entry must not fall through to it: the API answers 400
                            // "Unknown section".
                            if (!customSection && SECTION_KEY_MAP[s.name]) return undefined;
                            // The delete runs in its turn in the save line (SectionItem's inSaveLine), so whether the
                            // section exists is decided then, on the sections as they are at that point.
                            return async () => {
                              // No custom section has this name (e.g. a legacy ghost tile
                              // kept by the stored section order, or a create that failed
                              // while this delete waited), so nothing is saved for
                              // it: remove the tile only. Sending the local list as the
                              // full replacement could only overwrite newer server sections.
                              const liveSection = findCustomSectionByName(resumeDataRef.current.customSections, s.name);
                              if (!liveSection) {
                                setSectionOrder(prev => prev.filter(n => n !== s.name));
                                deleteSectionNamed(s.name);
                                return;
                              }
                              const rid = getActiveResumeId();
                              const stillOpen = resumeOwner(openResume);
                              // Filter by NAME, not just this one match's id. The
                              // sidebar only ever shows ONE tile per distinct
                              // name (sectionOrder is a flat list of names, with
                              // no way to represent "two sections called
                              // Strengths" as two entries) -- so if a second
                              // customSections entry with the same name exists
                              // (e.g. created directly via the API, bypassing
                              // sectionOrder entirely, as happened during
                              // testing), it's invisible in the sidebar but
                              // still renders in the preview/export, which reads
                              // customSections directly. Filtering by id alone
                              // left that second entry as an unreachable ghost
                              // the user could never delete through this UI --
                              // clicking the one visible "delete" always has to
                              // mean "remove every section under this name".
                              //
                              // resumeDataRef.current, not resumeData directly --
                              // same stale-closure risk as handleSaveForm's
                              // custom-section branch (see the comment there):
                              // a section created or edited just before this
                              // delete click can still be missing from this
                              // render's resumeData snapshot, so filtering that
                              // stale array and sending it as the full
                              // replacement would silently wipe out unrelated,
                              // very recent changes along with the deletion.
                              const filtered = (resumeDataRef.current.customSections || []).filter(
                                cs => normalizeCustomSectionName(cs.sectionName) !== normalizeCustomSectionName(s.name)
                              );
                              // Its id as it is now: a create still saving when the row was drawn has its backend id since
                              removeCustomSection(liveSection.id);
                              setSectionOrder(prev => prev.filter(n => n !== s.name));
                              deleteSectionNamed(s.name);
                              if (rid && rid !== "null" && rid !== "undefined") {
                                await persistCustomSections(rid, filtered);
                                // Same fix as the create path above: this delete
                                // already landed, so bump now rather than leaving
                                // the preview panel's image on its pre-delete
                                // snapshot until an unrelated save or a refresh.
                                // Builder resumes bump via SectionItem's onDeleted,
                                // and only when the section had content.
                                if (isEnhancedResume && stillOpen()) bumpResumeSavedVersion();
                              }
                            };
                          })()}
                          disableDelete={nonDeletableSections.includes(s.name)}
                          resumeId={getActiveResumeId() ?? undefined}
                          // Refresh the (server-rendered) preview once the delete has
                          // landed, but only when the section had content: an empty
                          // section renders nothing, so re-rendering is pure flicker.
                          // Enhanced resumes always bump: their preview does not use
                          // it, but the saved snapshot behind the progress ticks must
                          // drop the deleted section (no other version bumps there).
                          onDeleted={isEnhancedResume || hadContentBeforeDelete ? bumpResumeSavedVersion : undefined}
                          // The delete waits for the saves asked for before it, and the ones after wait for it
                          inSaveLine={inSaveLine}
                          sectionKey={SECTION_KEY_MAP[s.name] || s.name.toLowerCase().replace(/\s+/g, "_")}
                          menu={inline ? {
                            // A disabled section has no menu: its button is an eye that enables it.
                            onEdit: s.hidden ? undefined : () => { if (openModalSection !== s.name) handleToggleSection(s.name); },
                            // Not while the section is open for editing (its editor and autosave would be left behind)
                            onHide: !s.hidden && openModalSection !== s.name && handleHideSection && canHideSection?.(s.name) ? () => handleHideSection(originalIndex) : undefined,
                            onUnhide: s.hidden ? () => handleAddSection({ name: s.name, ai: s.ai }) : undefined,
                            onRename: (name: string) => renameSection(s.name, name),
                            onGoToTemplates: onGoToCustomize ? () => onGoToCustomize("templates") : undefined,
                            onGoToStyle: onGoToCustomize ? () => onGoToCustomize("style") : undefined,
                          } : undefined}
                        >
                          {inline && !s.hidden && openModalSection === s.name ? (
                            <InlineEditorContext.Provider value={inlineEditorContext}>
                              <div
                                className={`inline-section-editor min-w-0${boxedForm ? " rounded-lg border border-[#dbe6f7] bg-[#f8faff] p-3.5" : ""}`}
                                onClickCapture={(e) => {
                                  const button = (e.target as HTMLElement).closest("button");
                                  if (button) inlineAnchorRef.current = button;
                                }}
                              >
                                {renderSectionBody()}
                                {renderSectionFooter(true)}
                              </div>
                            </InlineEditorContext.Provider>
                          ) : null}
                        </SectionItem>
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      </div>
      {entryLists.dialog}
      {customList.dialog}
      {skillList.dialog}
      {confirmSummaryDelete && (
        <ConfirmDialog
          title="Delete summary?"
          message="This removes the summary text from your resume."
          confirmLabel="Delete"
          onConfirm={deleteSummary}
          onCancel={() => setConfirmSummaryDelete(false)}
        />
      )}


      {!alone && (
      <section className="mt-3 shrink-0 overflow-hidden rounded-xl border border-[#e3e9f2] bg-white" aria-label="Additional resume sections">
        <button
          type="button"
          aria-expanded={addSectionsOpen}
          onClick={() => setAddSectionsOpen((open) => !open)}
          className="flex w-full items-center gap-2.5 bg-[#eaf1fb] px-4 py-2.5 text-left"
        >
          <FilePlus2 size={16} className="shrink-0 text-[#1d4fa8]" aria-hidden="true" />
          <span className="flex-1 text-[13px] font-bold text-[#1d4fa8]">Add New Sections</span>
          {addSectionsOpen
            ? <ChevronUp size={16} className="shrink-0 text-[#1d4fa8]" aria-hidden="true" />
            : <ChevronDown size={16} className="shrink-0 text-[#1d4fa8]" aria-hidden="true" />}
        </button>

        {addSectionsOpen && (
        <div className="flex flex-col gap-1.5 p-3">
          {extraSections.map((s, i) => {
            const Icon = sectionIcons[s.name] || LayoutGrid;
            return (
              <button
                key={i}
                type="button"
                onClick={() => handleAddSection(s)}
                className="flex w-full items-center gap-3 rounded-lg border border-[#e3e9f2] bg-white px-3.5 py-2 text-left transition-colors hover:border-[#c9d6ea] hover:bg-[#f4f7fc]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center text-gray-800">
                  <Icon size={16} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-gray-900">{shownName(s.name)}</span>
                {/* A section offered here that the resume still holds content for is not printed or exported (it is not
                    in the list above). Its content is kept; marking it shows the user where to add it back. Sections
                    the sidebar does not offer here (template-only, and level-only for non-freshers) are not marked.
                    Reads the live data, so a section the user just deleted (its data cleared) is not marked. */}
                {sectionHasAnyContent(resumeData as never, s.name) && (
                  <span
                    className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700"
                    title="This section has content that isn't shown on your resume. Add it to show it again."
                  >
                    Has content
                  </span>
                )}
                <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#1d4fa8]">
                  <Plus size={14} />Add
                </span>
              </button>
            );
          })}

      {/* ── Custom Section ── */}
      <div className="flex w-full items-center gap-3 rounded-lg border border-[#e3e9f2] bg-white px-3.5 py-1.5">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center text-gray-800">
          <CodeXml size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-gray-900">Custom Section</span>
        {!isAddingCustomSection && (
          <button
            type="button"
            onClick={() => setIsAddingCustomSection(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#bcd0ee] bg-white px-3 py-1 text-[12px] font-semibold text-[#1d4fa8] transition-colors hover:bg-[#eef3fa]"
          >
            <Plus size={13} />Create
          </button>
        )}
      </div>


        {/* Inline input to add a new custom section */}
        {isAddingCustomSection && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="text"
              autoFocus
              className="min-w-0 flex-[1_1_12rem] border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#2557a7]"
              placeholder="Section name (e.g., Patents, Awards)"
              value={newCustomSectionName}
              onChange={(e) => setNewCustomSectionName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newCustomSectionName.trim()) {
                  handleCreateCustomSection(newCustomSectionName.trim());
                } else if (e.key === "Escape") {
                  setNewCustomSectionName("");
                  setIsAddingCustomSection(false);
                }
              }}
            />
            <button
              onClick={() => {
                if (newCustomSectionName.trim()) {
                  handleCreateCustomSection(newCustomSectionName.trim());
                }
              }}
              className="shrink-0 px-3 py-2 bg-[#2557a7] text-white text-sm rounded-lg hover:bg-[#1f4e98] transition"
            >
              Add
            </button>
            <button
              onClick={() => {
                setNewCustomSectionName("");
                setIsAddingCustomSection(false);
              }}
              className="shrink-0 px-3 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200 transition"
            >
              Cancel
            </button>
          </div>
        )}
        </div>
        )}
      </section>
      )}

      {!inline && openModalSection && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg p-6 w-[930px] h-[88vh] relative flex flex-col">
            <button
              onClick={closeModal}
              className="absolute top-3 right-3 text-gray-500 hover:text-red-500 transition-colors"
              disabled={isSaving}
            >
              <X size={20} />
            </button>


            <h2 className="text-xl font-semibold text-gray-700 text-center border-b border-gray-200 pb-3">
              {shownName(openModalSection)}
            </h2>


            <div className="flex-1 min-h-[75px] px-1 overflow-y-auto">
              {renderSectionBody()}
            </div>


            {renderSectionFooter(false)}
          </div>
        </div>
      )}
    </div>
  );
};


export default EditorTab;

