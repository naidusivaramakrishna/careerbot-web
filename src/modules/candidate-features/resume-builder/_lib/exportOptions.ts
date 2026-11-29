import type { SectionTitleOptions } from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import { hasEntryContent } from "@/modules/candidate-features/resume-core/doors/blankEntries";
import { filterLevelOnlySectionNames } from "../creation/_utils/sectionLevelRules";
import { peekHiddenSections, peekRemovedSections, peekSectionOrder, sectionDataFingerprint } from "../creation/_lib/sectionOrderStorage";
import { peekSectionTitles } from "../creation/_lib/sectionTitleStorage";
import { peekHiddenPersonal } from "../creation/_lib/hiddenPersonalStorage";
import { peekHiddenContent } from "../creation/_lib/hiddenContentStorage";
import { readSavedStyle, type SavedStyle } from "./savedStyle";

/**
 * What a resume is downloaded with. The builder's Export button (PreviewPanel.handleExport) reads these from the live editor
 * and from this browser's saved settings; the resume list has no editor open, so it reads the same saved settings here and
 * downloads the same file. Without them the server falls back to its own defaults (the template saved at parse time, its own
 * fonts, every section in the template's order), and the file does not look like the preview.
 */

/** Optional sections the builder adds to a resume's list when the resume holds entries in them (ResumeContext, on load). */
const POPULATED_OPTIONAL_SECTIONS: Array<[string, string]> = [
  ["Certifications", "certifications"], ["Internships", "internships"], ["Achievements", "achievements"],
  ["Awards", "awards"], ["Volunteering", "volunteering"], ["Publications", "publications"], ["Patents", "patents"],
  ["References", "references"], ["Hobbies", "hobbies"], ["Interests", "interests"], ["Languages", "languages"],
];

/**
 * The sections the builder prints for a resume that has a list of its own (a section removed, added or reordered there),
 * or undefined when it has none (the template's own order is then right, as in the builder).
 *
 * It completes the saved list the way the builder does when it opens the resume: an optional section holding entries is
 * listed again unless the user removed it and its entries have not changed since; a section the user created is listed.
 * The server treats the order as complete (only listed sections print), so a section is never left out by accident.
 */
export function savedSectionOrderFor(
  storedEmail: string | null,
  resumeId: string,
  resume: Record<string, unknown> | null | undefined,
): string[] | undefined {
  const own = peekSectionOrder(storedEmail, resumeId);
  if (!own || own.length === 0) return undefined;
  const order = [...own];
  const listed = new Set(order);
  const removed = peekRemovedSections(storedEmail, resumeId);
  // A hidden section stays out until the user unhides it, even when its entries changed since (ResumeContext, on load)
  const hidden = new Set(peekHiddenSections(storedEmail, resumeId));
  const record = resume ?? {};
  for (const [name, key] of POPULATED_OPTIONAL_SECTIONS) {
    const entries = record[key];
    if (listed.has(name) || hidden.has(name) || !Array.isArray(entries) || !entries.some(hasEntryContent)) continue;
    if (name in removed && removed[name] === sectionDataFingerprint(entries)) continue;
    order.push(name);
    listed.add(name);
  }
  const custom = Array.isArray(record.customSections) ? (record.customSections as Array<{ sectionName?: unknown }>) : [];
  for (const section of custom) {
    if (typeof section?.sectionName === "string" && !listed.has(section.sectionName)) {
      order.push(section.sectionName);
      listed.add(section.sectionName);
    }
  }
  return filterLevelOnlySectionNames(order);
}

export interface ListExportOptions extends SavedStyle {
  sectionOrder?: string[];
  sectionTitles: SectionTitleOptions;
  /** The order leaves a hidden section out on purpose (the enhanced download must not print it). */
  sectionOrderLeavesOutHidden: boolean;
  /** The personal details unchecked in the editor. */
  hiddenPersonalFields: string[];
  /** The section content unchecked in the editor. */
  hiddenContent: string[];
}

/**
 * The options the resume list downloads `resumeId` with: the builder's own (PreviewPanel.handleExport) for this resume.
 *
 * `accountEmail` is the signed-in account (resolveAccountEmail). `resume` is the resume's saved record (for the sections it
 * holds); an enhanced resume's chosen template is kept per resume in this browser and goes where the builder sends it.
 */
export function listExportOptions(args: {
  resumeId: string;
  source: "builder" | "enhanced";
  accountEmail: string | null;
  resume?: Record<string, unknown> | null;
}): ListExportOptions {
  const { resumeId, source, accountEmail, resume } = args;
  const style = readSavedStyle(accountEmail);
  let storedEmail: string | null = null;
  try {
    storedEmail = localStorage.getItem("userEmail");
  } catch { /* storage unavailable */ }
  // The builder reads the names with the account email, and the section list with the stored one
  const sectionTitles = peekSectionTitles(accountEmail, resumeId);
  const hiddenPersonalFields = peekHiddenPersonal(accountEmail, resumeId);
  const hiddenContent = peekHiddenContent(accountEmail, resumeId);
  const sectionOrderLeavesOutHidden = peekHiddenSections(storedEmail, resumeId).length > 0;
  if (source === "enhanced") {
    let enhancedTemplate: string | undefined;
    try {
      enhancedTemplate = localStorage.getItem(`enhancedTemplateBackendId_${resumeId}`) ?? undefined;
    } catch { /* storage unavailable */ }
    // The enhanced export takes the template the user chose for THIS resume, else the catalogue, as the builder sends it,
    // and this resume's own section list (a section hidden or removed there is not printed)
    return {
      ...style,
      catalogueTemplateId: enhancedTemplate ?? style.catalogueTemplateId,
      sectionOrder: savedSectionOrderFor(storedEmail, resumeId, resume),
      sectionTitles,
      sectionOrderLeavesOutHidden,
      hiddenPersonalFields,
      hiddenContent,
    };
  }
  return { ...style, sectionOrder: savedSectionOrderFor(storedEmail, resumeId, resume), sectionTitles, sectionOrderLeavesOutHidden, hiddenPersonalFields, hiddenContent };
}
