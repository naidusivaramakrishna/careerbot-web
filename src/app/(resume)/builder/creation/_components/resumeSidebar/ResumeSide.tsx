"use client";
import React, { useState, useEffect, useRef } from "react";
import { SidebarOpen } from "lucide-react";
import { DropResult } from "@hello-pangea/dnd";
import { useResume } from "../../_context/ResumeContext";
import Tabs from "./Tabs";
import BuilderTabs from "./BuilderTabs";
import TemplatesTab from "../templates/TemplatesTab";
import JobMatchTab from "../job/JobMatchTab";
import EditorTab, { blurValidationError } from "../editor/EditorTab";
import { getAccountEmail, getActiveTemplateDomain, useAccountEmail } from "@/app/(resume)/templates/_utils/activeTemplateDomain";
import ResumeGPTTab from "../resumeGPT/ResumeGPTTab";
import AIReviewTab from "../aiReview/AIReviewTab";
import ScoreTab from "../score/ScoreTab";
import { getScoreSectionAction } from "../../_utils/scoreSectionRouting";

import PersonalInfo, { isValidEmailText } from "../editor/sections/PersonalInfo";
import ProfessionalSummary from "../editor/sections/ProfessionalSummary";
import ServiceRecord from "../editor/sections/ServiceRecord";
import Education from "../editor/sections/Education";
import WorkExperience from "../editor/sections/WorkExperience";
import VesselsOperated from "../editor/sections/VesselsOperated";
import PortsExperience from "../editor/sections/PortsExperience";
import SeaServiceRecord from "../editor/sections/SeaServiceRecord";
import MaritimeCertifications from "../editor/sections/MaritimeCertifications";
import ResearchGrants from "../editor/sections/ResearchGrants";
import EditorialActivities from "../editor/sections/EditorialActivities";
import ConferencePresentations from "../editor/sections/ConferencePresentations";
import Projects from "../editor/sections/Projects";
import Skills from "../editor/sections/Skills";
import Certifications from "../editor/sections/Certifications";
import Licenses from "../editor/sections/Licenses";
import CertificatesAndClearances from "../editor/sections/CertificatesAndClearances";
import BarAdmissionsAndLicenses from "../editor/sections/BarAdmissionsAndLicenses";
import Achievements from "../editor/sections/Achievements";
import Volunteering from "../editor/sections/Volunteering";
import References from "../editor/sections/References";
import Internships from "../editor/sections/Internships";
import Awards from "../editor/sections/Awards";

import { initialSections } from "../../_utils/sectionsConfig";
import { LEVEL_ONLY_SECTIONS, TEMPLATE_ONLY_SECTIONS, isFresherSelected } from "../../_utils/sectionLevelRules";
import { isSectionKnownEmpty, sectionCompletionStatus, sectionsForOrderList } from "../../_utils/sectionPayloadKeys";
import Publications from "../editor/sections/Publications";
import Patents from "../editor/sections/Patents";
import Interests from "../editor/sections/Interests";
import Hobbies from "../editor/sections/Hobbies";
import Languages from "../editor/sections/Languages";
import Declaration from "../editor/sections/Declaration";
import { layoutWithHidden, peekAddedSections, peekHiddenLayout, peekHiddenOffTemplate, peekHiddenSections, restoredPosition, saveAddedSections, saveHiddenLayout, saveSectionOrder, sectionDataFingerprint, sectionOrderKey as sectionOrderStorageKey, setSectionRemoved } from "../../_lib/sectionOrderStorage";
import { peekSectionTitles, saveSectionTitles, useSectionTitles } from "../../_lib/sectionTitleStorage";
import { sectionTitleOf } from "../../_utils/sectionTitles";
import { toast } from "sonner";

interface SectionProps {
  formData: Record<string, string>;
  errors: Record<string, string>;
  onChange: (fieldKey: string, value: string) => void;
  onBlur: (fieldKey: string, value: string) => void;
  /** Entry editors report unsaved input in their form (EditorTab, useModalMountVersion). */
  onDraftChange?: (hasDraft: boolean) => void;
}

const sectionComponents: Record<string, React.FC<SectionProps>> = {
  "Personal Info": PersonalInfo,
  "Professional Summary": ProfessionalSummary,
  "Service Record": ServiceRecord,
  Education,
  "Work Experience": WorkExperience,
  "Vessels Operated": VesselsOperated,
  "Ports Experience": PortsExperience,
  "Sea Service Record": SeaServiceRecord,
  "Maritime Certifications": MaritimeCertifications,
  "Research Grants": ResearchGrants,
  "Editorial Activities": EditorialActivities,
  "Conference Presentations": ConferencePresentations,
  Projects,
  Skills,
  Certifications,
  "Licenses and Credentials": Licenses,
  "Certificates and Clearances": CertificatesAndClearances,
  "Bar Admissions and Licenses": BarAdmissionsAndLicenses,
  Achievements,
  Volunteering,
  References,
  Internships,
  Awards,
  Publications,
  Patents,
  Interests,
  Hobbies,
  Languages,
  Declaration,
};

// Maps ATS report section names → builder section names
const ATS_SECTION_TO_BUILDER: Record<string, string> = {
  Contact: "Personal Info",
  Headline: "Professional Summary",
  Summary: "Professional Summary",
  Experience: "Work Experience",
  WorkExperience: "Work Experience",
  CareerProgression: "Work Experience",
  ContentQuality: "Work Experience",
  Leadership: "Work Experience",
  Education: "Education",
  Skills: "Skills",
  Keywords: "Skills",
  Projects: "Projects",
  Certifications: "Certifications",
  Internships: "Internships",
  Achievements: "Achievements",
  Volunteering: "Volunteering",
  Awards: "Awards",
  Languages: "Languages",
  Publications: "Publications",
  Hobbies: "Hobbies",
  Interests: "Interests",
  References: "References",
};

interface ResumeSideProps {
  isTemplateSidebarOpen?: boolean;
  onToggleTemplateSidebar?: (isOpen: boolean) => void;
  resumeId?: string;
  initialTab?: string;
  defaultOpen?: boolean;
  /** ATS section name to auto-open on mount (e.g. "Experience", "Skills") */
  openSection?: string;
  /** Lets a parent switch the sidebar tab (and open it) from outside. */
  tabRequest?: { tab: string; id: number } | null;
  /** Changes whenever an ATS recommendation is selected, including the same section twice. */
  openSectionRequestId?: number;
  /** Called with the tab that is open (the builder page swaps the preview for a Job Match card). */
  onActiveTabChange?: (tab: string) => void;
  /** Use the entire parent panel instead of the builder page's percentage width. */
  embedded?: boolean;
  /** Builder page layout: Editor / Score / Customize / Job Match tabs, sections open inline. */
  builderLayout?: boolean;
}

const dropLevelOnlySectionsUnlessFresher = <T extends { name: string }>(list: T[]): T[] =>
  isFresherSelected() ? list : list.filter((s) => !LEVEL_ONLY_SECTIONS.has(s.name));

// All standard (non-custom) section names — used to avoid re-adding custom sections to extraSections on delete
const standardSectionNames = new Set([
  "Personal Info", "Professional Summary", "Education", "Skills",
  "Work Experience", "Projects", "Certifications", "Licenses and Credentials", "Certificates and Clearances", "Bar Admissions and Licenses", "Internships",
  "Achievements", "Publications", "Patents", "Volunteering", "Awards",
  "Hobbies", "Interests", "Languages", "References", "Declaration",
]);

// Sections "Hide Section" is offered for: every standard section, including the template-only ones (initialSections)
const hideableSectionNames = new Set([...standardSectionNames, ...initialSections.map((s) => s.name)]);

// No "Hide Section" for these: a downloaded file prints them even when the preview would not
const ALWAYS_PRINTED_SECTIONS = new Set(["Personal Info", "Declaration"]);

const ResumeSide: React.FC<ResumeSideProps> = ({
  isTemplateSidebarOpen = true,
  onToggleTemplateSidebar,
  initialTab,
  defaultOpen = true,
  openSection,
  tabRequest,
  onActiveTabChange,
  openSectionRequestId = 0,
  embedded = false,
  builderLayout = false,
  resumeId,
}) => {
  // ✅ Get context first
  const {
    resumeData,
    setResumeData,
    isLoadingResume,
    completionStatus,
    setCompletionStatus,
    sectionOrder,
    setSectionOrder,
    setEditorMainSections,
    enhancedDataVersion,
    resumeSource,
  } = useResume();

  // Defined before sections useState so both initializers can reference it
  const defaultExtraSections: { name: string; ai: boolean }[] = [
    { name: "Achievements", ai: true },
    { name: "Publications", ai: false },
    { name: "Patents", ai: false },
    { name: "Volunteering", ai: false },
    { name: "Awards", ai: false },
    { name: "Hobbies", ai: true },
    { name: "Interests", ai: true },
    { name: "Languages", ai: false },
    { name: "References", ai: false },
  ];

  const initialMainSections = () => {
    if (!sectionOrder || sectionOrder.length === 0) {
      return initialSections.filter(s => !TEMPLATE_ONLY_SECTIONS.has(s.name));
    }

    const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
    const hasSavedOrder = typeof window !== 'undefined' && !!resumeId && !!localStorage.getItem(sectionOrderStorageKey(userEmail, resumeId));

    if (hasSavedOrder) {
      // localStorage sectionOrder = exact main list (core + any extras the user added).
      // Use the full known-sections map so restored extra sections resolve correctly.
      // Only include Declaration if the backend sent it (domain-specific for government_standard).
      const declarationSection = sectionOrder.includes('Declaration') ? [{ name: "Declaration", ai: false }] : [];
      const allKnownSections = [...initialSections, ...defaultExtraSections, ...declarationSection];
      const sectionMap = new Map(allKnownSections.map(s => [s.name, s]));
      return sectionOrder
        .filter(name => sectionMap.has(name))
        .map(name => sectionMap.get(name)!)
        .filter(Boolean);
    }

    // No saved order: sectionOrder comes from getSectionOrderByDomainAndCareer() which lists ALL
    // sections the backend/parser found relevant (core + extras like Achievements/Awards/
    // Publications with actual data) — sectionMap must know about defaultExtraSections too,
    // same as the hasSavedOrder branch above, or every extra section sectionOrder names gets
    // filtered out here and lands only in "Add New Sections" despite having real parsed data,
    // forcing the user to manually re-add a section that's already populated.
    // Only include Declaration if the backend sent it (domain-specific for government_standard).
    const declarationSection = sectionOrder.includes('Declaration') ? [{ name: "Declaration", ai: false }] : [];
    const sectionMap = new Map([...initialSections, ...defaultExtraSections, ...declarationSection].map(s => [s.name, s]));
    const reordered = sectionOrder
      .filter(name => sectionMap.has(name))
      .map(name => sectionMap.get(name)!)
      .filter(Boolean);
    const orderedNames = new Set(reordered.map(s => s.name));
    // Core sections always show even if the backend's order omitted one — only
    // initialSections gets this fallback; extras only appear when sectionOrder names them.
    // Internships belong to freshers only: for other levels they stay in "Add New
    // Sections" (extraSections) and are not appended to the main list.
    // Template-only sections are appended only when the template's own order names them.
    const remaining = initialSections.filter(s =>
      !orderedNames.has(s.name) && !LEVEL_ONLY_SECTIONS.has(s.name) && !TEMPLATE_ONLY_SECTIONS.has(s.name));
    return [...reordered, ...remaining];
  };
  const [sections, setSections] = useState(() => dropLevelOnlySectionsUnlessFresher(initialMainSections()));

  // Publish the main list to the preview (one way, nothing is saved). The preview prints these sections.
  useEffect(() => {
    setEditorMainSections(sections.map((s) => s.name));
  }, [sections, setEditorMainSections]);

  useEffect(() => () => setEditorMainSections(null), [setEditorMainSections]);

  const [extraSections, setExtraSections] = useState(() => {
    if (!sectionOrder || sectionOrder.length === 0) {
      return defaultExtraSections;
    }

    const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
    const hasSavedOrder = typeof window !== 'undefined' && !!resumeId && !!localStorage.getItem(sectionOrderStorageKey(userEmail, resumeId));

    // A level-only section that is not allowed here is not in the main list, so it is offered under Add New Sections.
    const mainNames = new Set(dropLevelOnlySectionsUnlessFresher(sectionOrder.map((name) => ({ name }))).map((s) => s.name));

    if (hasSavedOrder) {
      // localStorage sectionOrder = exact main list. Show everything NOT in it.
      const allKnown = [
        ...defaultExtraSections,
        ...initialSections.filter(s => !defaultExtraSections.some(d => d.name === s.name)),
      ];
      return allKnown.filter(s => !mainNames.has(s.name));
    }

    // No saved order: sectionOrder = getSectionOrderByDomainAndCareer() which includes ALL
    // sections the backend found relevant. Include both defaultExtraSections AND domain-specific
    // sections from initialSections (like Bar Admissions, Certificates & Clearances, etc).
    // Only show sections NOT already in the main list for this domain.
    const allKnown = [
      ...defaultExtraSections,
      ...initialSections.filter(s => !defaultExtraSections.some(d => d.name === s.name)),
    ];
    return allKnown.filter(s => !mainNames.has(s.name));
  });

  // Template-only sections are never offered under "Add New Sections"; the template decides them.
  // Level-only sections (Internships) are offered only to freshers.
  const visibleExtraSections = extraSections.filter((s) =>
    !TEMPLATE_ONLY_SECTIONS.has(s.name) && (isFresherSelected() || !LEVEL_ONLY_SECTIONS.has(s.name)));

  const [formData, setFormData] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeTab, setActiveTab] = useState(initialTab ?? "Editor");
  const [pendingOpenSection, setPendingOpenSection] = useState<string | null>(null);
  const [pendingEditEntryIndex, setPendingEditEntryIndex] = useState<number | null>(null);
  // Builder layout: the panel the AI suggestions modal covers (just this editor card, not the whole page)
  const [overlayHost, setOverlayHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    onActiveTabChange?.(activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (!tabRequest) return;
    setIsOpen(true);
    setActiveTab(tabRequest.tab);
  }, [tabRequest]);

  // Auto-open the section specified by the ATS report "Fix Now" button
  const lastOpenSectionRequest = useRef<string | null>(null);
  useEffect(() => {
    if (!openSection || isLoadingResume) return;
    const requestKey = `${openSection}:${openSectionRequestId}`;
    if (lastOpenSectionRequest.current === requestKey) return;
    lastOpenSectionRequest.current = requestKey;
    const builderName = getScoreSectionAction(openSection)?.editorSection
      ?? ATS_SECTION_TO_BUILDER[openSection]
      // Custom sections can still be opened by their display name. Diagnostic
      // score categories cannot fall through and create an empty modal.
      ?? (sections.some(section => section.name === openSection) ? openSection : null);
    if (!builderName) return;
    if (sections.some(s => s.name === builderName)) {
      setIsOpen(true);
      setActiveTab("Editor");
      // ATS navigation opens one editor card but must not turn the editor into
      // a single-section view. Closing or minimizing that card always leaves
      // the full section list available.
      setActiveSection(null);
      setPendingEditEntryIndex(null);
      setPendingOpenSection(builderName);
    }
  }, [openSection, openSectionRequestId, isLoadingResume, sections]);

  const clearErrors = (fields?: string[]) => {
  if (!fields || fields.length === 0) {
    // Clear all errors
    setErrors({});
  } else {
    // Clear specific field errors
    setErrors(prev => {
      const newErrors = { ...prev };
      fields.forEach(field => {
        delete newErrors[field];
      });
      return newErrors;
    });
  }
};

  // ✅ Populate formData from resumeData when it loads
  useEffect(() => {
    if (!isLoadingResume && resumeData) {
      const newFormData: Record<string, string> = {};

      // Personal Info
      newFormData["fullname"] = resumeData.personalInfo?.fullname || "";
      // A half-typed address left by an earlier autosave ("ab") is not an email:
      // show the box empty instead of presenting it as the saved value.
      newFormData["email"] = isValidEmailText(resumeData.personalInfo?.email) ? String(resumeData.personalInfo?.email) : "";
      newFormData["countryCode"] = resumeData.personalInfo?.countryCode || "+91";
      newFormData["phone"] = resumeData.personalInfo?.phone || "";
      newFormData["location"] = resumeData.personalInfo?.location || "";
      newFormData["linkedinUrl"] = resumeData.personalInfo?.linkedinUrl || "";
      newFormData["githubUrl"] = resumeData.personalInfo?.githubUrl || "";
      newFormData["portfolioUrl"] = resumeData.personalInfo?.portfolioUrl || "";
      newFormData["notice_period_days"] = resumeData.personalInfo?.notice_period_days || "";
      newFormData["work_mode"] = resumeData.personalInfo?.work_mode || "";

      // Government Standard Fields
      newFormData["dateOfBirth"] = resumeData.personalInfo?.dateOfBirth || "";
      newFormData["nationality"] = resumeData.personalInfo?.nationality || "";
      newFormData["category"] = resumeData.personalInfo?.category || "";
      newFormData["languages"] = resumeData.personalInfo?.languages || "";
      newFormData["fathersName"] = resumeData.personalInfo?.fathersName || "";
      newFormData["gender"] = resumeData.personalInfo?.gender || "";
      newFormData["maritalStatus"] = resumeData.personalInfo?.maritalStatus || "";
      newFormData["permanentAddress"] = resumeData.personalInfo?.permanentAddress || "";

      // Healthcare Fields
      newFormData["titlePrefix"] = resumeData.personalInfo?.titlePrefix || "";
      newFormData["qualifications"] = resumeData.personalInfo?.qualifications || "";
      newFormData["specialisation"] = resumeData.personalInfo?.specialisation || "";
      newFormData["medicalRegNo"] = resumeData.personalInfo?.medicalRegNo || "";

      // Legal Fields
      newFormData["barEnrollmentNo"] = resumeData.personalInfo?.barEnrollmentNo || "";
      newFormData["yearOfEnrollment"] = resumeData.personalInfo?.yearOfEnrollment || "";
      newFormData["courtsOfPractise"] = resumeData.personalInfo?.courtsOfPractise || "";

      // Marine Fields
      newFormData["rank"] = resumeData.personalInfo?.rank || "";
      newFormData["cocNumber"] = resumeData.personalInfo?.cocNumber || "";
      newFormData["vesselTypes"] = resumeData.personalInfo?.vesselTypes || "";
      newFormData["stcwCertificates"] = resumeData.personalInfo?.stcwCertificates || "";

      // Research Scholar Fields
      newFormData["orcidId"] = resumeData.personalInfo?.orcidId || "";
      newFormData["hIndex"] = resumeData.personalInfo?.hIndex || "";
      newFormData["googleScholarUrl"] = resumeData.personalInfo?.googleScholarUrl || "";

      // Professional Summary
      newFormData["professionalSummary"] = resumeData.professionalSummary.summary || "";
      newFormData["targetRole"] = resumeData.professionalSummary.targetRole || "";

      // Skills is intentionally excluded from formData — the Skills component writes
      // directly to resumeData.categorizedSkills via chip inputs and autosave reads
      // from context, not formData. Including it here created a stale snapshot that
      // caused validateSectionFields to treat the empty initial value as a missing
      // required field and block Save with "Please fill in all required fields".
      //
      // Multi-entry sections (Education, Work Experience, Projects, etc.) are also
      // excluded from formData. They manage their own state (savedEntries / editingEntries)
      // and write directly to resumeData — they never read from formData.

      setFormData(newFormData);
    }
  // Do not refresh on ordinary typing, but do refresh after an authoritative
  // enhanced apply/delete response. Without this, a location Undo updates the
  // context/preview while the Personal Info form retains the old location.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingResume, enhancedDataVersion]);

  // Restore custom sections into the main sections list after initial load only
  useEffect(() => {
    if (!isLoadingResume && resumeData.customSections?.length) {
      setSections(prev => {
        const existingNames = new Set(prev.map(s => s.name));
        const toAdd = resumeData.customSections!
          .filter(cs => !existingNames.has(cs.sectionName))
          .map(cs => ({ name: cs.sectionName, ai: false }));
        return toAdd.length ? [...prev, ...toAdd] : prev;
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingResume]);

  // Sync sections when sectionOrder changes (e.g. on career-level template switch).
  // Guards with name-comparison so the 500ms polling in ResumeContext doesn't cause
  // re-renders when the order hasn't actually changed.
  useEffect(() => {
    if (!sectionOrder || sectionOrder.length === 0) return;

    // Only include Declaration if the backend sent it (domain-specific for government_standard).
    const declarationSection = sectionOrder.includes('Declaration') ? [{ name: "Declaration", ai: false }] : [];
    const allKnownSections = [...initialSections, ...defaultExtraSections, ...declarationSection];
    const sectionMap = new Map(allKnownSections.map(s => [s.name, s]));

    // A resume with a saved layout of its own is shown exactly as saved (AB#3248): what the template listed and what the
    // user added are the main list, empty or not, and what the user deleted is below. Without this, switching to another
    // resume and back dropped an empty section the user had just added, because this list then belonged to the other
    // resume and did not know it. Only a resume with no saved layout filters out empty extras.
    const sectionOwnerEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
    const hasOwnLayout = typeof window !== 'undefined' && !!resumeId && !!localStorage.getItem(sectionOrderStorageKey(sectionOwnerEmail, resumeId));

    setSections(prev => {
      const prevMap = new Map(prev.map(s => [s.name, s]));
      const initialNames = new Set(initialSections.map(s => s.name));
      // Custom sections the resume carries are listed too, even when this list has not seen them yet.
      const customByName = new Map(
        (resumeData.customSections ?? []).map(cs => [cs.sectionName, { name: cs.sectionName, ai: false }] as const),
      );
      // A section the resume actually has (data saved in it) is listed even if this list had not
      // seen it yet: a populated extra section (Achievements, Awards, ...) restored after load used
      // to be dropped, leaving it in the preview but missing from the Editor and Section Order lists.
      // Empty sections that are not already listed (and not added by the user) stay out.
      const newSections = dropLevelOnlySectionsUnlessFresher(sectionOrder
        .map(name => sectionMap.get(name) || prevMap.get(name) || customByName.get(name))
        .filter((s): s is { name: string; ai: boolean } => !!s && (
          initialNames.has(s.name) ||
          prevMap.has(s.name) ||
          (hasOwnLayout && (sectionMap.has(s.name) || customByName.has(s.name))) ||
          ((sectionMap.has(s.name) || customByName.has(s.name)) && !isSectionKnownEmpty(resumeData as never, s.name))
        )));

      const prevNames = prev.map(s => s.name).join(',');
      const newNames = newSections.map(s => s.name).join(',');
      if (prevNames === newNames) return prev;
      return newSections;
    });

    setExtraSections(prev => {
      const mainNames = new Set(sectionOrder);
      // Pool must include initialSections too, not just defaultExtraSections —
      // a deletable core section (Certifications, Work Experience, Projects,
      // Internships) removed from sectionOrder needs to be re-offerable here.
      // Using defaultExtraSections alone silently dropped those from "Add New
      // Sections" forever, since they can never appear in a pool that never
      // contained them in the first place.
      const allKnown = [
        ...defaultExtraSections,
        ...initialSections.filter(s => !defaultExtraSections.some(d => d.name === s.name)),
      ];
      const filtered = allKnown.filter(s => !mainNames.has(s.name));
      const prevNames = prev.map(s => s.name).join(',');
      const newNames = filtered.map(s => s.name).join(',');
      if (prevNames === newNames) return prev;
      return filtered;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionOrder]);


  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const items = [...sections];
    const [moved] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, moved);
    setSections(items);
    // Persist drag order so polling doesn't revert it
    // Names in the current order that this list does not show stay in the saved order (after the listed
    // ones), so reordering never drops them from storage. The preview and the download print only this
    // list (editorMainSections), so those names are not printed while the editor is mounted.
    const listed = new Set(items.map(s => s.name));
    const newOrder = [...items.map(s => s.name), ...(sectionOrder || []).filter(n => !listed.has(n))];
    setSectionOrder(newOrder);
    try {
      const email = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      if (resumeId) saveSectionOrder(email, resumeId, newOrder);
    } catch { /* ignore */ }
  };

  const SECTION_DATA_KEY_MAP: Record<string, string> = {
    "Work Experience": "workExperience",
    "Education": "education",
    "Projects": "projects",
    "Certifications": "certifications",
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
    "Skills": "categorizedSkills",
  };

  const handleDeleteSection = (index: number) => {
    const removed = sections[index];
    setSections((prev) => prev.filter((_, i) => i !== index));
    setAddedSectionNames((prev) => prev.filter((n) => n !== removed.name));
    // Only return standard sections to the "Add section" list — custom sections are deleted permanently
    if (standardSectionNames.has(removed.name)) {
      setExtraSections((prev) => [...prev, removed]);
    }
    if (activeSection === index) setActiveSection(null);

    // Clear section data from resumeData so the preview updates immediately
    const dataKey = SECTION_DATA_KEY_MAP[removed.name];
    // The entries the section held when it was removed (read before they are cleared below).
    const removedFingerprint = sectionDataFingerprint(dataKey ? (resumeData as unknown as Record<string, unknown>)[dataKey] : undefined);
    if (dataKey) {
      const emptyValue = dataKey === "categorizedSkills"
        ? { programming_languages: [], frameworks: [], soft_skills: [], project_management: [], marketing_sales: [] }
        : [];
      setResumeData((prev) => ({ ...prev, [dataKey]: emptyValue }));
    }

    // Its name goes with it: a section created or added again later shows its own name, not the deleted one's
    const names = Object.assign(Object.create(null), peekSectionTitles(getAccountEmail(), resumeId));
    if (Object.prototype.hasOwnProperty.call(names, removed.name)) {
      delete names[removed.name];
      saveSectionTitles(getAccountEmail(), resumeId, names);
    }

    // A deleted section has no place to come back to (adding it again puts it at the end, as before)
    const deleteOwner = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
    saveHiddenLayout(deleteOwner, resumeId, peekHiddenLayout(deleteOwner, resumeId).filter((n) => n !== removed.name));

    // Remove from sectionOrder so it doesn't come back on refresh
    const updatedOrder = (sectionOrder || []).filter(n => n !== removed.name);
    setSectionOrder(updatedOrder);
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      if (resumeId) saveSectionOrder(userEmail, resumeId, updatedOrder);
      // A removed optional section stays removed on the next load even if the saved resume still has data in it.
      if (resumeId && standardSectionNames.has(removed.name)) setSectionRemoved(userEmail, resumeId, removed.name, removedFingerprint);
    } catch { /* ignore */ }
  };

  // "Hide Section" in a section's menu: the section is no longer printed but keeps its content, and its row stays in its
  // place in the editor list, greyed out, with "Unhide Section" in its menu. (The saved order is the printed list, so the
  // section leaves that.) A standard section can be hidden. Personal Info and Declaration cannot: the download always
  // prints them (the name and contact header; the government template's declaration, which careerbot-api shows whatever
  // the section list says). The standard sections include those only some templates list (Service Record, Vessels
  // Operated, Research Grants, ...): they are the editor's own sections (initialSections), not the user's.
  const canHideSection = (name: string) => hideableSectionNames.has(name) && !ALWAYS_PRINTED_SECTIONS.has(name);

  const handleHideSection = (index: number) => {
    const hidden = sections[index];
    if (!hidden || !canHideSection(hidden.name)) return;
    const dataKey = SECTION_DATA_KEY_MAP[hidden.name];
    const hiddenFingerprint = sectionDataFingerprint(dataKey ? (resumeData as unknown as Record<string, unknown>)[dataKey] : undefined);
    setSections((prev) => prev.filter((_, i) => i !== index));
    setAddedSectionNames((prev) => prev.filter((n) => n !== hidden.name));
    setExtraSections((prev) => (prev.some((s) => s.name === hidden.name) ? prev : [...prev, hidden]));
    if (activeSection === index) setActiveSection(null);
    const updatedOrder = (sectionOrder || []).filter((n) => n !== hidden.name);
    setSectionOrder(updatedOrder);
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      if (resumeId) {
        // Remember the whole order, this section and any hidden earlier included, so it comes back to its place.
        saveHiddenLayout(userEmail, resumeId, layoutWithHidden(sections.map((s) => s.name), peekHiddenLayout(userEmail, resumeId)));
        saveSectionOrder(userEmail, resumeId, updatedOrder);
        // Stays out of the list on the next load even though the saved resume still has data in it.
        setSectionRemoved(userEmail, resumeId, hidden.name, hiddenFingerprint);
      }
    } catch { /* ignore */ }
  };

  // The hidden sections and where their rows go in the editor list. Only the builder layout has the section menu that
  // hides and unhides; elsewhere such a section is offered under Add New Sections as before.
  const hiddenOwner = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
  const listedNameList = sections.map((s) => s.name);
  // A hidden section the current template does not list (Vessels Operated, ...) has no row here; it stays hidden.
  const offTemplate = builderLayout ? peekHiddenOffTemplate(hiddenOwner, resumeId) : [];
  const hiddenNames = builderLayout
    ? peekHiddenSections(hiddenOwner, resumeId).filter((name) => !listedNameList.includes(name) &&
        !offTemplate.includes(name) && (isFresherSelected() || !LEVEL_ONLY_SECTIONS.has(name)))
    : [];
  const rowNames = hiddenNames.length
    ? layoutWithHidden(listedNameList, peekHiddenLayout(hiddenOwner, resumeId).filter(
        (name) => listedNameList.includes(name) || hiddenNames.includes(name)))
    : listedNameList;
  const hiddenSections = rowNames.flatMap((name, at) => (hiddenNames.includes(name)
    ? [{ name, ai: [...defaultExtraSections, ...initialSections].find((s) => s.name === name)?.ai ?? false, at }]
    : []));

  // A drag in the editor list counts hidden rows too: translate it into the listed sections.
  const handleEditorDragEnd = (result: DropResult) => {
    if (!hiddenSections.length) { handleDragEnd(result); return; }
    if (!result.destination) return;
    const rows = [...rowNames];
    const [moved] = rows.splice(result.source.index, 1);
    rows.splice(result.destination.index, 0, moved);
    const from = listedNameList.indexOf(moved);
    if (from < 0) return;
    // The hidden rows stay where the user now sees them.
    saveHiddenLayout(hiddenOwner, resumeId, layoutWithHidden(rows, peekHiddenLayout(hiddenOwner, resumeId)));
    const to = rows.filter((name) => !hiddenNames.includes(name)).indexOf(moved);
    handleDragEnd({ ...result, source: { ...result.source, index: from }, destination: { ...result.destination, index: to } });
  };

  // Names the user gave to sections (Rename), for the lists outside the editor (Section Order).
  // The signed-in account once the profile resolves (the stored email may be an earlier account's), as EditorTab reads it
  const sectionTitles = useSectionTitles(useAccountEmail(), resumeId);

  // The part of the Customize tab a section's menu asked for ("Go to Templates" / "Go to Style & Layouts").
  const [customizePanel, setCustomizePanel] = useState<"templates" | "style" | undefined>(undefined);
  useEffect(() => {
    if (activeTab !== "Customize") setCustomizePanel(undefined);
  }, [activeTab]);
  const handleGoToCustomize = (panel: "templates" | "style") => {
    setCustomizePanel(panel);
    setActiveTab("Customize");
  };

  // Section Order lists only sections the resume has content in, plus any the user added here
  // (a just-added section is still empty, but it belongs in the list).
  const addedOwnerEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
  const [addedSectionNames, setAddedSectionNamesState] = useState<string[]>(() => peekAddedSections(addedOwnerEmail, resumeId));
  // One ResumeSide can stay mounted while the resume id changes: follow the id in the same render it changes.
  const [addedOwner, setAddedOwner] = useState(resumeId);
  if (addedOwner !== resumeId) {
    setAddedOwner(resumeId);
    setAddedSectionNamesState(peekAddedSections(addedOwnerEmail, resumeId));
  }
  function setAddedSectionNames(update: (prev: string[]) => string[]) {
    setAddedSectionNamesState((prev) => {
      const next = update(prev);
      if (next !== prev && resumeId) saveAddedSections(addedOwnerEmail, resumeId, next);
      return next;
    });
  }

  const orderListSections = sectionsForOrderList(sections, resumeData as never, addedSectionNames);
  // The list above is a subset of `sections`: translate a move in it into the full list.
  const handleOrderListDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const moved = orderListSections[result.source.index];
    const target = orderListSections[result.destination.index];
    if (!moved || !target || moved.name === target.name) return;
    const from = sections.findIndex((s) => s.name === moved.name);
    const to = sections.findIndex((s) => s.name === target.name);
    if (from < 0 || to < 0) return;
    handleDragEnd({ ...result, source: { ...result.source, index: from }, destination: { ...result.destination, index: to } });
  };

  const handleAddSection = (section: { name: string; ai: boolean }) => {
    setAddedSectionNames((prev) => (prev.includes(section.name) ? prev : [...prev, section.name]));
    // A section that was hidden goes back to its place (the preview prints the list's order); any other goes to the end.
    const ownerEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
    const listedNames = sections.map((s) => s.name);
    const position = restoredPosition(listedNames, section.name, peekHiddenLayout(ownerEmail, resumeId));
    setSections((prev) => [...prev.slice(0, position), section, ...prev.slice(position)]);
    setExtraSections((prev) => prev.filter((s) => s.name !== section.name));

    // Build order from the current sections state (accurate main list) + new section.
    // Do NOT use sectionOrder context here — it may contain ALL sections from getSectionOrder().
    const updatedOrder = [...listedNames.slice(0, position), section.name, ...listedNames.slice(position)];
    setSectionOrder(updatedOrder);
    try {
      const userEmail = typeof window !== 'undefined' ? localStorage.getItem('userEmail') : null;
      if (resumeId) saveSectionOrder(userEmail, resumeId, updatedOrder);
      if (resumeId) setSectionRemoved(userEmail, resumeId, section.name, null);
    } catch { /* ignore */ }
  };

  // const handleChange = (key: string, value: string) => {
  //   setFormData((prev) => ({ ...prev, [key]: value }));
  // };
  const handleChange = (key: string, value: string) => {
  // Update form data
  setFormData(prev => ({
    ...prev,
    [key]: value
  }));

  // ✅ Clear error for this field when user starts typing
  if (errors[key]) {
    setErrors(prev => {
      const newErrors = { ...prev };
      delete newErrors[key];
      return newErrors;
    });
  }
};


  // const handleBlur = (key: string, value: string) => {
  //   if (!value) {
  //     setErrors((prev) => ({ ...prev, [key]: "This field is required" }));
  //   } else {
  //     setErrors((prev) => {
  //       const updated = { ...prev };
  //       delete updated[key];
  //       return updated;
  //     });
  //   }
  // };
  const handleBlur = (key: string, value: string) => {
  const error = blurValidationError(key, value, resumeSource === "enhanced");
  if (error) {
    setErrors(prev => ({ ...prev, [key]: error }));
    return;
  }

  // Clear error
  setErrors(prev => {
    const newErrors = { ...prev };
    delete newErrors[key];
    return newErrors;
  });
};


  const handleFixNow = (atsSection: string, entryIndex?: number) => {
    const builderName = getScoreSectionAction(atsSection)?.editorSection
      ?? ATS_SECTION_TO_BUILDER[atsSection]
      ?? (sections.some(section => section.name === atsSection) ? atsSection : null);
    if (!builderName) return;
    // A hidden section has no editor in the list (its row does not open): say so instead of opening nothing
    if (hiddenNames.includes(builderName)) {
      if (builderLayout) setActiveTab("Editor");
      toast.info(`${sectionTitleOf(sectionTitles, builderName) ?? builderName} is hidden. Choose Unhide Section in its menu to edit it.`);
      return;
    }
    setPendingEditEntryIndex(entryIndex ?? null);
    setPendingOpenSection(builderName);
    // Sections open inline in the Editor tab, so bring that tab forward.
    if (builderLayout) setActiveTab("Editor");
  };

  const handleSidebarToggle = (isOpen: boolean) => {
    if (onToggleTemplateSidebar) {
      onToggleTemplateSidebar(isOpen);
    }
  };

  // Completion status for the ticks and the progress counter: one rule for every section (sectionHasSavedData: the
  // section shows content and every field its editor marks "*" is filled), the one the editor uses to tick a card.
  // This used to be a copy of the rules, which drifted from the editor's (Interests, Languages and Publications
  // ticked on a name alone; Skills ticked on the flat skills list, which the Skills section never shows).
  // The domain is read here, not inside the effect, so applying another template re-evaluates the Skills tick.
  const activeDomain = getActiveTemplateDomain(getAccountEmail()) || "";
  useEffect(() => {
    setCompletionStatus(
      sectionCompletionStatus(resumeData as never, activeDomain, { enhanced: resumeSource === "enhanced" }),
    );
  }, [resumeData, activeDomain, resumeSource, setCompletionStatus]);

  // In the normal builder this is one column within a flex row. The ATS
  // workspace already owns its grid column, so applying 32% there leaves an
  // empty panel and misaligns the preview.
  const dynamicWidth = embedded ? "w-full" : (isTemplateSidebarOpen ? "w-[30%]" : "w-[32%]");

  if (builderLayout) {
    return (
      <div className="flex w-full flex-col gap-2 lg:h-full">
        <BuilderTabs activeTab={activeTab} setActiveTab={setActiveTab} />

        <div ref={setOverlayHost} className="relative flex flex-col lg:min-h-0 lg:flex-1">
          {/* The Editor and Score tabs are stacks of separate cards, so they have no shared white panel */}
          <div className={`flex flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto scrollbar-hide ${activeTab === "Editor" || activeTab === "Score" || activeTab === "Customize" || activeTab === "Job Match" ? "" : "rounded-xl border border-[#e3e9f2] bg-white p-4"}`}>
            {/* Always mounted so form state survives switching tabs */}
            <div className={activeTab === "Editor" ? "flex flex-col flex-1" : "h-0 overflow-hidden"}>
              <EditorTab
                inline
                overlayHost={overlayHost}
                sections={sections}
                extraSections={visibleExtraSections.filter((s) => !hiddenNames.includes(s.name))}
                hiddenSections={hiddenSections}
                activeSection={activeSection}
                formData={formData}
                errors={errors}
                sectionComponents={sectionComponents}
                handleDeleteSection={handleDeleteSection}
                handleAddSection={handleAddSection}
                handleChange={handleChange}
                handleBlur={handleBlur}
                setActiveSection={setActiveSection}
                handleDragEnd={handleEditorDragEnd}
                completionStatus={completionStatus}
                onSidebarToggle={handleSidebarToggle}
                clearErrors={clearErrors}
                setErrors={setErrors}
                pendingOpenSection={pendingOpenSection}
                pendingEditEntryIndex={pendingEditEntryIndex}
                onClearPendingSection={() => { setPendingOpenSection(null); setPendingEditEntryIndex(null); }}
                handleHideSection={handleHideSection}
                canHideSection={canHideSection}
                onGoToCustomize={handleGoToCustomize}
              />
            </div>
            {activeTab === "Score" && <ScoreTab onFixNow={handleFixNow} compact />}
            {activeTab === "Customize" && (
              <TemplatesTab
                onTemplateSelect={() => undefined}
                resumeId={resumeId}
                sections={orderListSections}
                onReorderSections={handleOrderListDragEnd}
                initialPanel={customizePanel}
                sectionTitles={sectionTitles}
              />
            )}
            {activeTab === "Job Match" && <JobMatchTab sections={sections} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative bg-gradient-to-br from-gray-50 to-white ${embedded ? "h-full min-h-0" : "h-screen"} shadow-sm transition-all duration-300 flex flex-col
        ${isOpen ? `${dynamicWidth}` : "w-12 p-0"}
      `}
    >

      {isOpen && (
        <Tabs
          isOpen={isOpen}
          onToggle={() => setIsOpen(!isOpen)}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isTemplateSidebarOpen={isTemplateSidebarOpen}
        />
      )}

      {isOpen && (
        <div className="flex flex-col flex-1 px-1 py-4 overflow-y-scroll scrollbar-hide bg-white">
          {/* Always mounted so the fixed modal overlay works from any tab */}
          <div className={activeTab === "Editor" ? "flex flex-col flex-1" : "h-0 overflow-hidden"}>
            <EditorTab
              sections={sections}
              extraSections={visibleExtraSections}
              activeSection={activeSection}
              formData={formData}
              errors={errors}
              sectionComponents={sectionComponents}
              handleDeleteSection={handleDeleteSection}
              handleAddSection={handleAddSection}
              handleChange={handleChange}
              handleBlur={handleBlur}
              setActiveSection={setActiveSection}
              handleDragEnd={handleDragEnd}
              completionStatus={completionStatus}
              onSidebarToggle={handleSidebarToggle}
              clearErrors={clearErrors}
              setErrors={setErrors}
              pendingOpenSection={pendingOpenSection}
              pendingEditEntryIndex={pendingEditEntryIndex}
              onClearPendingSection={() => { setPendingOpenSection(null); setPendingEditEntryIndex(null); }}
            />
          </div>
          {activeTab === "Score" && <ScoreTab onFixNow={handleFixNow} compact={embedded} />}
          {activeTab === "ResumeGPT" && <ResumeGPTTab />}
          {activeTab === "AI Review" && <AIReviewTab />}
        </div>
      )}

      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="absolute top-4 left-2 p-1.5 bg-white border  border-white rounded shadow hover:shadow-md hover:border-blue-400 transition"
        >
          <SidebarOpen className="text-blue-500" size={20} />
        </button>
      )}
    </div>
  );
};

export default ResumeSide;
