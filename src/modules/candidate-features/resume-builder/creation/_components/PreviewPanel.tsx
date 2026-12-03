"use client";
import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  ArrowDownToLine,
  ZoomIn,
  ZoomOut,
  LayoutGrid,
  BarChart2,
  Shuffle,
} from "lucide-react";
import { useResume } from "../_context/ResumeContext";
import { useScore } from "../_context/ScoreContext";
import type { CanonicalScoreStatus } from "./score/FullAtsScoreCard";
import { useResumeScorePreview } from "../_hooks/useResumeScorePreview";
import { useFixedTextHighlights } from "../_hooks/useFixedTextHighlights";
import { useChangedTextHighlights } from "../_hooks/useChangedTextHighlights";
import { useBuilderFixHighlightUnits } from "../_lib/builderFixHighlights";
import { usePreviewLayout } from "../_hooks/usePreviewLayout";
import { previewSectionOrder } from "../_utils/sectionLevelRules";
import { findHighlightRanges, unitKey, type TextUnit } from "../_utils/fixedTextHighlight";
import { withoutBlankEntries } from "@/modules/candidate-features/resume-core/doors/blankEntries";
import TemplateOne from "./templates/TemplateOne";
import TemplateTwo from "./templates/TemplateTwo";
import TemplateThree from "./templates/TemplateThree";
import TemplateFour from "./templates/TemplateFour";
import TemplateFive from "./templates/TemplateFive";
import Template2 from "../../templates/Template2";
import Template3 from "../../templates/Template3";
import Template4 from "../../templates/Template4";
import { downloadResume } from "@/modules/candidate-features/resume-core/doors/resumeApi";
import { DEFAULT_RESUME_REGION, withRegionEducation, withRegionPersonalFields, type ResumeRegion } from "@/modules/candidate-features/resume-core/doors/resumeRegion";
import { waitForOpenResumeRegionSave } from "@/modules/candidate-features/resume-core/doors/regionSync";
import ResumeRegionSelect from "./ResumeRegionSelect";
import { downloadEnhancedResume } from "@/modules/candidate-features/enhancer/doors/enhancerApi";
import type { LayoutOptions } from "@/modules/candidate-features/resume-core/doors/layoutOptions";
import { detectCareerLevel as detectCareerLevelUtil } from "../../careerLevelDetection";
import logger from "@/modules/foundation/logger/doors/logger";
import { STYLE_CATALOGUES, CATALOGUE_LAYOUT_MAP, HeaderLayout, catalogueDegreeBold } from "../_utils/templateStyles";
import { formatEnhancedScore, getEnhancedCurrentScore, roundScoreForDisplay } from "../_utils/enhancedScore";
import { useCatalogues } from "@/modules/candidate-features/resume-core/doors/useCatalogues";
import { getAppliedCareerTemplate, resolveAccountEmail, useAccountEmail } from "../../templates/_utils/activeTemplateDomain";
import { useSectionTitles } from "../_lib/sectionTitleStorage";
import { useHiddenPersonal } from "../_lib/hiddenPersonalStorage";
import { withoutHiddenPersonal } from "../_utils/personalFields";
import { useHiddenContent } from "../_lib/hiddenContentStorage";
import { useBulletPreview, useFieldPreview, useSummaryPreview, withPreviewedBullet, withPreviewedField, withPreviewedSummary } from "../_lib/summaryPreviewStore";
import { withoutHiddenContent } from "../_utils/sectionContent";
import { inSkillOrder } from "../_utils/skillCategoryOrder";
import { peekHiddenSections } from "../_lib/sectionOrderStorage";
import { resumeFileName } from "@/modules/candidate-features/resume-core/doors/resumeFileName";
interface PreviewPanelProps {
  isTemplateSidebarOpen: boolean;
  onTabClick: (tab: string) => void;
  onOpenSidebar?: (tab: string) => void;
  resumeId?: string;
  isEnhancedResume?: boolean;
  /** ATS workspace keeps its scope to scan fixes, not job matching. */
  hideJobMatch?: boolean;
  /** ATS already exposes score/editing controls in its left rail. */
  atsMinimalToolbar?: boolean;
  /** Allow the ATS workspace preview to use its full middle column. */
  expandPreview?: boolean;
  /** Use the browser page scrollbar instead of an inner resume scrollbar. */
  pageScrollPreview?: boolean;
  /** Render only the resume (no toolbar); the parent supplies its own controls. */
  hideToolbar?: boolean;
  /** Receives the export action so a parent toolbar can start a PDF/DOCX download. */
  exportApiRef?: React.MutableRefObject<PreviewExportApi | null>;
  /** Reports when an export starts and finishes. */
  onDownloadingChange?: (isDownloading: boolean) => void;
  /** Zoom factor (1 = 100%) driven by a parent control; the built-in toolbar zoom is used when omitted. */
  zoom?: number;
}

export type PreviewExportApi = { exportAs: (type: string) => Promise<void> };

const tabs = [
  { label: "Templates", icon: LayoutGrid },
  { label: "Score", icon: BarChart2 },
  { label: "Job Match", icon: Shuffle },
];
const normalizeFixSection = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

const isFormattingFix = (section: string, suggestionId: string): boolean => {
  const normalizedSection = normalizeFixSection(section);
  return normalizedSection === "format" || normalizedSection === "formatting"
    || /^(format|formatting)[_-]/i.test(suggestionId);
};

const isFormattingSuggestion = (suggestion: { section: string; id: string }): boolean =>
  isFormattingFix(suggestion.section, suggestion.id);

// Painted by the `::highlight(ats-fixed-text)` rule in src/app/globals.css.
export const FIXED_TEXT_HIGHLIGHT = "ats-fixed-text";

/**
 * Highlight ranges by the preview that found them. There is one CSS highlight name for the page, and a second
 * preview (the full-preview window) can be open next to the main one: each paints its own ranges into the shared
 * highlight, and closing one removes only its own.
 */
const highlightRangesByOwner = new Map<symbol, Range[]>();
function paintSharedHighlight(registry: NonNullable<typeof CSS.highlights>): void {
  if (highlightRangesByOwner.size === 0) registry.delete(FIXED_TEXT_HIGHLIGHT);
  else registry.set(FIXED_TEXT_HIGHLIGHT, new Highlight(...Array.from(highlightRangesByOwner.values()).flat()));
}

export const selectPreviewScore = (
  previewScore: number,
  canonicalScore: number | null,
  canonicalStatus: CanonicalScoreStatus,
  enhancedScore?: number,
): number => enhancedScore ?? (
  (canonicalStatus === "ready" || canonicalStatus === "stale")
    ? (canonicalScore ?? previewScore)
    : previewScore
);


/** The Style & Layout tab's settings, as the download / preview request takes them. */
const layoutFromStyle = (style: { fontSize?: string; pageMargin?: string; sectionSpacing?: string; alignment?: string }): LayoutOptions => ({
  fontSize: style.fontSize || undefined,
  pageMargin: style.pageMargin || undefined,
  sectionSpacing: style.sectionSpacing || undefined,
  alignment: style.alignment || undefined,
});

const PreviewPanel: React.FC<PreviewPanelProps> = ({
  isTemplateSidebarOpen,
  onTabClick,
  onOpenSidebar,
  resumeId: resumeIdProp,
  isEnhancedResume = false,
  hideJobMatch = false,
  atsMinimalToolbar = false,
  expandPreview = false,
  pageScrollPreview = false,
  hideToolbar = false,
  exportApiRef,
  onDownloadingChange,
  zoom,
}) => {
  const { selectedTemplate, resumeData, resumeStyle, enhancedAtsScore, enhancedSuggestions, sectionOrder: contextSectionOrder, editorMainSections, previewCatalogueKey, resumeId: contextResumeId, isLoadingResume, isResumeDataCurrent } = useResume();
  // The names the user gave to sections (Rename in a section's menu): the preview templates draw them as headings, and
  // the download is sent the same names, so the preview, the PDF and the Word file agree.
  const accountEmail = useAccountEmail();
  const sectionTitles = useSectionTitles(accountEmail, contextResumeId ?? resumeIdProp);
  // The region saved on this resume drives the preview and the exports.
  const previewRegion: ResumeRegion = resumeData.region ?? DEFAULT_RESUME_REGION;
  // The preview and the download show only the sections in the editor's main list (the saved order when
  // the editor is not mounted). A section with content that is not in that list is not printed or exported,
  // and this includes Professional Summary, Skills, Work Experience, Education and Projects when a saved
  // order leaves them out. Their content is kept, and "Add New Sections" marks them as having content so
  // the user can add them back. On reload ResumeContext still adds populated optional sections
  // (Certifications, Achievements, Languages, ..., custom sections) back to the saved order, so those return
  // to the list; core sections are not added back. Level-only sections (Internships) are dropped here, so the
  // preview and the download payload both leave them out for non-fresher roles.
  const listedSectionOrder = useMemo(
    // The editor's main list is what the preview prints; the saved order is the fallback when the
    // editor is not mounted.
    () => previewSectionOrder(editorMainSections, contextSectionOrder),
    [editorMainSections, contextSectionOrder],
  );
        // The personal details the user unchecked in the editor: neither the preview nor a download prints them.
        const hiddenPersonal = useHiddenPersonal(accountEmail, contextResumeId ?? resumeIdProp);
        const hiddenContent = useHiddenContent(accountEmail, contextResumeId ?? resumeIdProp);
        // A government template prints a default declaration when there is no text: an unchecked one leaves the order too.
        const sectionOrder = useMemo(
          () => (hiddenContent.includes("declaration") ? listedSectionOrder.filter((name) => name !== "Declaration") : listedSectionOrder),
          [listedSectionOrder, hiddenContent],
        );
        // The templates draw a section when its list is not empty, so a blank entry (from older stored data, a parser's
        // empty object ...) would show the section's heading over nothing. They are given the resume without them, and
        // without what is unchecked.
        // An AI Writer suggestion chosen in the editor shows in the summary's place until its panel closes.
        const previewedSummary = useSummaryPreview(contextResumeId ?? resumeIdProp);
        const previewedBullet = useBulletPreview(contextResumeId ?? resumeIdProp);
        const previewedField = useFieldPreview(contextResumeId ?? resumeIdProp);
        const previewData = useMemo(
          () => withPreviewedSummary(
            // The chosen bullet goes in before the unchecked ones are left out: it is found by the bullet's own text
            withoutHiddenContent(withPreviewedField(withPreviewedBullet(withoutHiddenPersonal(withoutBlankEntries(resumeData), hiddenPersonal), previewedBullet, hiddenContent), previewedField), hiddenContent),
            previewedSummary,
          ),
          [resumeData, hiddenPersonal, hiddenContent, previewedSummary, previewedBullet, previewedField],
        );
        // The older style templates (TemplateOne to TemplateFive) print each score as stored. They get the
        // region's score and personal fields here, so they match the exports.
        const regionPreviewData = useMemo(() => ({
          ...previewData,
          education: withRegionEducation(previewData.education, previewRegion),
          personalInfo: withRegionPersonalFields(previewData.personalInfo, previewRegion),
        }), [previewData, previewRegion]);
  const { canonicalScore, canonicalStatus, setCanonicalScore, markScoreStale } = useScore();
  // @ts-expect-error TS2345 AB#3612: pre-existing type error, moved as-is
  const previewScore = useResumeScorePreview(resumeData);
  const { getCataloguesMap } = useCatalogues();

  // For enhanced resumes, seed the canonical score from the enhancer's ATS score
  // so the toolbar and any other score consumers show the correct value.
  useEffect(() => {
    if (isEnhancedResume && enhancedAtsScore) {
      setCanonicalScore(roundScoreForDisplay(getEnhancedCurrentScore(enhancedAtsScore)));
    }
  }, [isEnhancedResume, enhancedAtsScore, setCanonicalScore]);

  // ScoreTab is mounted only while its tab is open. Keep canonical-score
  // freshness here instead because the preview remains mounted while users
  // edit on the Editor tab. A ref avoids marking a just-calculated score stale
  // merely because its own status changed; only a resume-data change does it.
  const previousResumeDataRef = useRef(resumeData);
  useEffect(() => {
    if (previousResumeDataRef.current === resumeData) return;
    previousResumeDataRef.current = resumeData;
    if (!isEnhancedResume && canonicalScore !== null && canonicalStatus === "ready") {
      markScoreStale();
    }
  }, [resumeData, isEnhancedResume, canonicalScore, canonicalStatus, markScoreStale]);

  const displayScore = selectPreviewScore(
    previewScore.score,
    canonicalScore,
    canonicalStatus,
    isEnhancedResume && enhancedAtsScore
      ? roundScoreForDisplay(getEnhancedCurrentScore(enhancedAtsScore))
      : undefined,
  );
  // An enhanced score shows its decimal ("72.4"): a fix worth 0.2 points would not move a whole number.
  const scoreText = isEnhancedResume && enhancedAtsScore ? formatEnhancedScore(displayScore) : displayScore;
  const scoreLabel = "Score";
  // The text applied ATS fixes added to the resume (undo removes it again).
  const fixedTextUnits = useFixedTextHighlights(
    resumeIdProp ?? "current",
    resumeData,
    enhancedSuggestions,
    isFormattingSuggestion,
    isLoadingResume !== true,
  );
  // A resume built from scratch has no applied-fix cards: the score tab publishes the text its fixes added.
  const builderFixUnits = useBuilderFixHighlightUnits();
  // On an uploaded (enhanced) resume, any other change to the text (typed, edited, a date or "Present" changed) is green
  // too, in the same colour: the baseline is the file the user uploaded, so a change is a change to it. A resume built
  // from scratch has no such baseline, it starts empty, so everything the user types would count as "changed" and be
  // painted. Only the text a suggestion fix wrote is highlighted there (builderFixUnits above).
  const changedTextUnits = useChangedTextHighlights(
    resumeIdProp ?? "current",
    resumeData,
    // isResumeDataCurrent: after a switch whose load failed, resumeData still holds the previous resume.
    isLoadingResume !== true && isResumeDataCurrent !== false && isEnhancedResume,
  );
  const highlightUnits = useMemo(() => {
    const fixUnits = isEnhancedResume ? fixedTextUnits : builderFixUnits;
    if (changedTextUnits.length === 0) return fixUnits;
    const all = new Map<string, TextUnit>();
    for (const unit of [...fixUnits, ...changedTextUnits]) all.set(unitKey(unit), unit);
    return Array.from(all.values());
  }, [isEnhancedResume, fixedTextUnits, builderFixUnits, changedTextUnits]);
  const hasFixedFormatting = enhancedSuggestions.some(suggestion =>
    suggestion.status === "fixed" && isFormattingFix(suggestion.section, suggestion.id),
  );

  // Highlight only the text a fix changed, in the screen preview only; the
  // resume data and exported file are never decorated with UI-only state.
  // Uses the CSS Custom Highlight API (no DOM mutation) and re-applies after
  // every DOM change, because AutoPaginator rebuilds the page DOM on each
  // re-measure and would drop anything added to the nodes themselves.
  useEffect(() => {
    const root = contentRef.current;
    const registry = typeof CSS !== "undefined" ? CSS.highlights : undefined;
    if (!registry || typeof Highlight === "undefined") return;
    const owner = Symbol("preview-highlights");
    if (!root || highlightUnits.length === 0) {
      paintSharedHighlight(registry);
      return;
    }
    let frame = 0;
    const apply = () => {
      frame = 0;
      highlightRangesByOwner.set(owner, findHighlightRanges(root, highlightUnits));
      paintSharedHighlight(registry);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      highlightRangesByOwner.delete(owner);
      paintSharedHighlight(registry);
    };
  }, [highlightUnits, selectedTemplate]);

  useEffect(() => {
    console.warn("📋 PreviewPanel - sectionOrder:", sectionOrder, "selectedTemplate:", selectedTemplate);
  }, [sectionOrder, selectedTemplate]);

  const [zoomLevel, setZoomLevel] = useState(1);
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  // Style & Layout settings on the screen preview (the export gets the same four from the server side)
  usePreviewLayout(
    contentRef,
    { fontSize: resumeStyle.fontSize, pageMargin: resumeStyle.pageMargin, sectionSpacing: resumeStyle.sectionSpacing, alignment: resumeStyle.alignment, baseFontSize: resumeStyle.bodyFontSize },
    [resumeData, sectionOrder, selectedTemplate],
  );
  const [userEmail, setUserEmail] = useState<string>('');
  const [isEmailReady, setIsEmailReady] = useState(false);

  // Fetch email before rendering template to avoid flash between global and scoped localStorage keys
  useEffect(() => {
    const fetchUserEmail = async () => {
      try {
        // Shared with the Skills editor, PersonalInfo and the resume loader so
        // all of them read the same account's template storage.
        const email = await resolveAccountEmail();
        if (email) {
          setUserEmail(email);
          logger.info('User email set for scoped storage:', email);
        } else {
          logger.warn('No account email for scoped storage; using unscoped keys');
        }
      } finally {
        setIsEmailReady(true);
      }
    };

    fetchUserEmail();
  }, []);

  const handleZoomIn = () => {
    if (zoomLevel < 1.5) setZoomLevel((prev) => +(prev + 0.1).toFixed(1));
  };

  const handleZoomOut = () => {
    if (zoomLevel > 0.5) setZoomLevel((prev) => +(prev - 0.1).toFixed(1));
  };

  const getCareerLevel = (): "Fresher" | "Early Career" | "Mid-Level" | "Senior-Level" | "Lead" | "Architect" | "Manager" | "Director" | "Vice President" => {
    try {
      const selectedTemplateKey = userEmail ? `selectedTemplateId_${userEmail}` : 'selectedTemplateId';
      const careerLevelKey = userEmail ? `careerLevelTemplates_${userEmail}` : 'careerLevelTemplates';
      const careerLevelStorage = localStorage.getItem(careerLevelKey);
      const appliedTemplateId = localStorage.getItem(selectedTemplateKey);

      if (careerLevelStorage && appliedTemplateId) {
        const careerLevels = JSON.parse(careerLevelStorage) as Array<{ id: string; name: string }>;
        const applied = careerLevels.find((t) => String(t.id) === String(appliedTemplateId));

        if (applied) {
          const name = applied.name.toLowerCase();
          const detected = detectCareerLevelUtil(name);
          if (detected) {
            // @ts-expect-error TS2322 AB#3612: pre-existing type error, moved as-is
            return detected;
          }
          if (name.includes('early') && name.includes('career')) return 'Early Career';
          if (name.includes('mid')) return 'Mid-Level';
        }
      }
    } catch (err) {
      logger.warn('Error extracting career level:', err);
    }
    return 'Mid-Level';
  };

  /**
   * The enhanced-resume exporter needs the template record ID, not the display
   * template_id used by the React cards. Keep it resume-scoped so switching
   * between ATS reports cannot reuse another resume's chosen template.
   */
  const getEnhancedTemplateId = (enhancedResumeId: string): string | undefined => {
    if (typeof window === 'undefined') return undefined;
    return localStorage.getItem(`enhancedTemplateBackendId_${enhancedResumeId}`) ?? undefined;
  };

  const handleExport = async (type: string) => {
    setIsDownloading(true);
    setDownloadError(null);

    try {
      // A region change of this resume that is still saving must reach the server before the export reads it.
      // Not for the save of the pick to the other resumes, which this export does not read.
      await waitForOpenResumeRegionSave();
      const resumeId = resumeIdProp ?? localStorage.getItem("current_resume_id");

      if (!resumeId) {
        throw new Error("No resume ID found. Please save your resume first.");
      }

      const format = type.toLowerCase() as "pdf" | "docx";
      const fileExtension = format;

      // Read selected catalogue and resolve its backend template_id for the style overlay
      const selectedCatalogue = typeof window !== 'undefined' ? localStorage.getItem('selected_catalogue') : null;
      // Use loaded catalogues from API if available, fallback to hardcoded STYLE_CATALOGUES for backward compatibility
      const cataloguesMap = getCataloguesMap();
      const catalogueConfig = selectedCatalogue ? (cataloguesMap[selectedCatalogue] || STYLE_CATALOGUES[selectedCatalogue]) : undefined;
      const catalogueTemplateId = catalogueConfig?.template_id;

      // Pass the domain template ID so the backend uses the correct section structure
      // (e.g., education template → "TEACHING EXPERIENCE"). This overrides the initial
      // default template_id set at parse time when the user hasn't explicitly re-applied.
      const selectedTemplateKey = userEmail ? `selectedTemplateId_${userEmail}` : 'selectedTemplateId';
      const domainTemplateId = typeof window !== 'undefined' ? localStorage.getItem(selectedTemplateKey) ?? undefined : undefined;

      // Pass section background color only for Eclipse — other catalogues don't use it,
      // and a stale value in resumeStyle from a previous Eclipse session would bleed through.
      const sectionBgColor = selectedCatalogue === 'eclipse' ? resumeStyle.sectionHeaderBg : undefined;
      // Pass the accent/heading color so name + section headings match the preview
      const accentColor = resumeStyle.accentColor || resumeStyle.headingColor;
      // Pass the user's selected font and line spacing so the PDF matches the preview
      const fontFamily = resumeStyle.fontFamily || undefined;
      const lineSpacing = resumeStyle.lineSpacing || undefined;
      const careerLevel = getCareerLevel();
      const layout = layoutFromStyle(resumeStyle);

      // `previewRegion` goes out as `?region=`, which the backend ignores on downloads: the
      // export follows the region saved on the resume. That is why the wait above matters, and
      // why a value left stale by a failed (rolled-back) save does not reach the document.
      // A hidden section is left out of the order on purpose: the enhanced download must not print it either.
      const leavesOutHidden = peekHiddenSections(localStorage.getItem("userEmail"), resumeId).length > 0;
      const blob = isEnhancedResume
        ? await downloadEnhancedResume(resumeId, format, getEnhancedTemplateId(resumeId) ?? catalogueTemplateId, domainTemplateId, sectionBgColor, accentColor, sectionOrder, fontFamily, lineSpacing, careerLevel, layout, previewRegion, sectionTitles, leavesOutHidden, hiddenPersonal, hiddenContent)
        : await downloadResume(resumeId, format, catalogueTemplateId, domainTemplateId, sectionBgColor, accentColor, sectionOrder, fontFamily, lineSpacing, careerLevel, layout, previewRegion, sectionTitles, hiddenPersonal, hiddenContent);

      // Named after the person (never the resume id); the resume list names its downloads the same way.
      const filename = resumeFileName(fileExtension, resumeData.personalInfo?.fullname);

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();

      link.remove();
      window.URL.revokeObjectURL(url);

      setShowExportOptions(false);

    } catch (error) {
      // // console.error("Download failed:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to download";
      setDownloadError(`Failed to download ${type}. ${errorMessage}`);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleResumeScoreClick = () => {
    if (onOpenSidebar) {
      onOpenSidebar("Score");
    }
    onTabClick("Score");
  };

  // ✅ UPDATED: renderTemplate to support all 4 templates with both string and number IDs
  const renderTemplate = () => {
    const careerLevel = getCareerLevel();

    // Compute layoutVariant — use hovered catalogue key during preview, else the persisted selection
    const activeCatalogueKey = previewCatalogueKey ?? localStorage.getItem('selected_catalogue');
    // Use loaded catalogues from API if available, fallback to hardcoded for backward compatibility
    const cataloguesMap = getCataloguesMap();
    const activeCatalogueConfig = activeCatalogueKey ? (cataloguesMap[activeCatalogueKey] || STYLE_CATALOGUES[activeCatalogueKey]) : undefined;
    const catalogueTemplateId = activeCatalogueConfig?.template_id;
    const layoutVariant: HeaderLayout = (catalogueTemplateId && CATALOGUE_LAYOUT_MAP[catalogueTemplateId]) || "centered";
    // The template's own degree_bold setting, the one the export reads, so the Education degree is bold in both
    const templateStyle = { ...resumeStyle, degreeBold: catalogueDegreeBold(activeCatalogueConfig) };

    // Function to get the correct template component based on domain_family
    const getTemplateByDomain = (domainFamily?: string) => {
      switch (domainFamily) {
        case 'healthcare':
        case 'education':
        case 'cybersecurity':
        case 'electronics_and_vlsi':
        case 'sales_business_development':
        case 'customer_support_service':
        case 'product_engineering_leadership':
        case 'marketing_creative':
        case 'operations_management':
        case 'human_resources':
        case 'logistics_warehouse_operations':
        case 'research_scholar':
        case 'software_engineering':
        case 'marine_merchant_navy':
        case 'core_engineering':
        case 'finance':
          return <Template2 data={inSkillOrder(previewData, domainFamily)} style={templateStyle} careerLevel={careerLevel} domainFamily={domainFamily} sectionOrder={sectionOrder} sectionTitles={sectionTitles} layoutVariant={layoutVariant} region={previewRegion} />;
        case 'legal':
          return <Template4 data={inSkillOrder(previewData, domainFamily)} style={templateStyle} careerLevel={careerLevel} domainFamily={domainFamily} sectionOrder={sectionOrder} sectionTitles={sectionTitles} layoutVariant={layoutVariant} region={previewRegion} />;
        case 'government_standard':
          return <Template3 data={inSkillOrder(previewData, domainFamily)} style={templateStyle} careerLevel={careerLevel} domainFamily={domainFamily} sectionOrder={sectionOrder} sectionTitles={sectionTitles} layoutVariant={layoutVariant} region={previewRegion} />;
        default:
          return <Template2 data={inSkillOrder(previewData, domainFamily)} style={templateStyle} careerLevel={careerLevel} domainFamily={domainFamily} sectionOrder={sectionOrder} sectionTitles={sectionTitles} layoutVariant={layoutVariant} region={previewRegion} />;
      }
    };

    // Template map with both string template_ids and numeric IDs. Style templates print the same
    // section order as the career-level templates and the export (the editor's main list).
    const templateMap: { [key: string]: React.JSX.Element } = {
      // String-based template IDs
      'compact_professional': <TemplateOne data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      'clean_simple': <TemplateTwo data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      'minimalist_classic': <TemplateThree data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      // Backwards compatibility for older picker selections. Without these
      // aliases, selecting a valid template looked successful but the preview
      // fell through to the default Template2 renderer.
      'classic_horizontal_dividers': <TemplateThree data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      'professional_classic': <TemplateFour data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      'classic_professional': <TemplateFive data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      'classic_professional_variant': <TemplateFive data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      // Numeric IDs for backward compatibility
      '1': <TemplateOne data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      '2': <TemplateTwo data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      '3': <TemplateThree data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      '4': <TemplateFour data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
      '5': <TemplateFive data={inSkillOrder(regionPreviewData)} style={resumeStyle} sectionOrder={sectionOrder} sectionTitles={sectionTitles} />,
    };

    // Read and immediately consume the fresh-start flag so it only governs the first
    // email-ready render. Reading sessionStorage here (after isEmailReady) is safe —
    // getProfile() resolves after the mount effect that would have cleared the ref,
    // so a ref approach was inert; direct sessionStorage read is the only reliable path.
    const isFreshStart = typeof window !== 'undefined' && sessionStorage.getItem('builder_fresh_start') === 'true';
    if (isFreshStart) sessionStorage.removeItem('builder_fresh_start');

    // Career-level template → domain template. The Skills editor resolves its
    // domain through the same helper, so both always agree.
    const appliedTemplate = isFreshStart ? null : getAppliedCareerTemplate(userEmail);
    if (appliedTemplate) {
      // Use template's domain family for career level filtering
      const templateDomain = appliedTemplate.domain_family || 'software_engineering';
      logger.info('Rendering career level template with domain:', templateDomain);
      return getTemplateByDomain(templateDomain);
    }
    logger.info('Career level logic not triggered, checking templateMap');

    // ATS templates are applied to a specific enhanced resume. They do not
    // use the normal builder's user-wide style flag, so honour the selected
    // display ID directly and refresh the native in-app preview after Apply.
    if (isEnhancedResume) {
      const enhancedTemplate = templateMap[String(selectedTemplate)];
      if (enhancedTemplate) return enhancedTemplate;
    }

    // Only honour catalogue/style templates that the user explicitly applied
    // via TemplatesTab. initializeBuilder auto-sets selectedTemplate to the API
    // default ("clean_simple") on every load — without this guard that would
    // cause new users to see old TemplateTwo instead of Template2.tsx.
    const styleKey = userEmail ? `user_chose_style_${userEmail}` : 'user_chose_style';
    const userChoseStyle = localStorage.getItem(styleKey) === 'true';
    if (userChoseStyle) {
      const explicitTemplate = templateMap[String(selectedTemplate)];
      if (explicitTemplate) return explicitTemplate;
    }

    // Default: Template2.tsx with software_engineering domain
    return getTemplateByDomain('software_engineering');
  };

  useEffect(() => {
    if (exportApiRef) exportApiRef.current = { exportAs: handleExport };
    return () => {
      if (exportApiRef) exportApiRef.current = null;
    };
  });
  useEffect(() => {
    onDownloadingChange?.(isDownloading);
  }, [isDownloading, onDownloadingChange]);

  return (
    <section className={`flex flex-col flex-1 items-center relative ${hideToolbar ? "" : "bg-[#f8fafd] px-2"} ${pageScrollPreview ? "min-h-full" : "h-[95vh]"}`}>
      {/* Toolbar - When Sidebar is Open */}
      {!hideToolbar && isTemplateSidebarOpen && (
        <div
          className="flex items-center justify-between border border-gray-300 rounded px-6 py-1.5 mb-0 bg-white shadow-sm relative z-30 transition-all duration-300 ease-in-out"
          style={{ width: expandPreview ? '100%' : (isTemplateSidebarOpen ? '99%' : '90%') }}
        >
          <div className="flex flex-col items-center justify-center bg-[#e8eff9] border border-[#c9dcf2] rounded-lg px-3 py-1 text-xs font-semibold">
            <span className="text-[#2d2d2d]">{`${scoreLabel} ${scoreText}%`}</span>
          </div>

          <div className="text-base font-semibold text-[#2d2d2d]">
            <span>PREVIEW</span>
          </div>

          <ResumeRegionSelect />
          <div className="relative">
            <button
              onClick={() => setShowExportOptions((prev) => !prev)}
              disabled={isDownloading}
              className={`flex items-center gap-1 bg-[#2557a7] rounded-lg px-5 py-1.5 text-[#ffffff] text-xs font-semibold hover:bg-[#1f4e98] transition ${isDownloading ? "opacity-50 cursor-not-allowed" : ""
                }`}
            >
              <ArrowDownToLine size={16} />
              {isDownloading ? "Downloading..." : " Export"}
            </button>
            {showExportOptions && !isDownloading && (
              <div className="absolute right-0 mt-2 w-28 bg-white border rounded-md shadow-lg z-50">
                <button
                  onClick={() => handleExport("PDF")}
                  className="w-full px-3 py-2 text-left text-[#2557a7] text-sm hover:bg-gray-100"
                >
                  PDF
                </button>
                <button
                  onClick={() => handleExport("DOCX")}
                  className="w-full px-3 py-2 text-left text-sm text-[#2557a7] hover:bg-gray-100"
                >
                  DOCX
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toolbar - When Sidebar is Closed */}
      {!hideToolbar && !isTemplateSidebarOpen && (
        <div
          className="flex items-center justify-between rounded border border-gray-300 px-2 py-1.5 gap-2 bg-white shadow-sm relative z-30 transition-all duration-300 ease-in-out mx-auto"
          style={{ width: expandPreview ? '100%' : (isTemplateSidebarOpen ? '99%' : '90%') }}
        >
          <div className={`flex items-center ${atsMinimalToolbar ? "ml-4" : "gap-8 ml-4"}`}>
            {!atsMinimalToolbar && (
              <button
                onClick={handleResumeScoreClick}
                className="flex flex-col items-center justify-center bg-[#e8eff9] border border-[#c9dcf2] rounded-lg px-4 py-1.5 text-xs font-semibold hover:bg-[#d4e6f7] transition cursor-pointer"
              >
                <span className="text-[#2d2d2d]">{`${scoreLabel} ${scoreText}%`}</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              {tabs.slice(0, 1).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.label}
                    onClick={() => onTabClick(tab.label)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-gray-800 hover:text-[#2557a7] hover:bg-gray-100 rounded-lg transition"
                    title={tab.label}
                  >
                    <Icon size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-0 bg-white border border-gray-300 rounded-lg shadow-sm overflow-hidden" aria-label="Preview zoom controls">
            <button
              onClick={handleZoomOut}
              disabled={zoomLevel <= 0.5}
              aria-label="Zoom out"
              title="Zoom out"
              className="w-7 h-7 flex items-center justify-center hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 transition"
            >
              <ZoomOut size={16} className="text-[#2557a7]" />
            </button>

            <div className="px-3 text-sm font-semibold text-gray-700 min-w-7.5 text-center">
              {Math.round(zoomLevel * 100)}%
            </div>

            <button
              onClick={handleZoomIn}
              disabled={zoomLevel >= 1.5}
              aria-label="Zoom in"
              title="Zoom in"
              className="w-7 h-7 flex items-center justify-center hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 transition"
            >
              <ZoomIn size={16} className="text-[#2557a7]" />
            </button>
          </div>

          <div className={`flex items-center ${atsMinimalToolbar ? "mr-4" : "gap-8 mr-4"}`}>
            {!hideJobMatch && (
              <button
                onClick={() => onTabClick("Job Match")}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-gray-800 hover:text-[#2557a7] hover:bg-gray-100 rounded-lg transition"
              >
                <Shuffle size={16} />
                Job Match
              </button>
            )}

            <ResumeRegionSelect />
            <div className="relative">
              <button
                onClick={() => setShowExportOptions((prev) => !prev)}
                disabled={isDownloading}
                className={`flex items-center gap-1 bg-[#2557a7] rounded-lg px-5 py-1.5 text-[#ffffff] text-xs font-semibold hover:bg-[#1f4e98] transition ${isDownloading ? "opacity-50 cursor-not-allowed" : ""
                  }`}
              >
                <ArrowDownToLine size={16} />
                {isDownloading ? "Downloading..." : " Export"}
              </button>
              {showExportOptions && !isDownloading && (
                <div className="absolute right-0 mt-2 w-28 bg-white border rounded-md shadow-lg z-50">
                  <button
                    onClick={() => handleExport("PDF")}
                    className="w-full px-3 py-2 text-left text-[#2557a7] text-sm hover:bg-gray-100"
                  >
                    PDF
                  </button>
                  <button
                    onClick={() => handleExport("DOCX")}
                    className="w-full px-3 py-2 text-left text-sm text-[#2557a7] hover:bg-gray-100"
                  >
                    DOCX
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {downloadError && (
        <div
          className="mb-4 px-4 py-2 bg-red-50 border border-red-200 rounded text-red-600 text-sm screen:block print:hidden transition-all duration-300 ease-in-out mx-auto"
          style={{ width: isTemplateSidebarOpen ? '99%' : '90%' }}
        >
          {downloadError}
        </div>
      )}

      <div
        ref={previewContainerRef}
        id="resume-preview"
        className={`${pageScrollPreview ? "min-h-0 overflow-visible" : "h-225 overflow-y-auto screen:overflow-auto"} bg-white rounded-xl shadow-lg mx-auto flex flex-col print:overflow-visible print:h-auto print:shadow-none relative transition-all duration-300 ease-in-out`}
        style={{
          width: expandPreview ? '100%' : (isTemplateSidebarOpen ? '99%' : '90%'),
          maxWidth: expandPreview ? 'none' : (isTemplateSidebarOpen ? '100%' : '1400px')
        }}
      >
        {/* {selectedTemplate && (
          <div ref={pageNavRef} className="sticky top-0 z-30 bg-white">
            <div className="flex items-center justify-end px-4 py-2 gap-2">
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((pg) => (
                <button
                  key={pg}
                  onClick={() => navigateToPage(pg)}
                  className={`w-8 h-8 flex items-center justify-center rounded-full text-sm font-semibold transition-all ${
                    currentPage === pg
                      ? "bg-[#2557a7] text-white shadow-md"
                      : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
                >
                  {pg}
                </button>
              ))}
            </div>
            <div className="w-full border-b border-gray-300"></div>
          </div>
        )} */}

        {isEnhancedResume && hasFixedFormatting && (
          <div
            className="mx-4 mt-4 flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 print:hidden"
            role="status"
            data-testid="ats-formatting-fixed-indicator"
          >
            <span aria-hidden="true" className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">✓</span>
            <span><strong>Formatting fix recorded.</strong> This auto-fix does not edit Education, Projects, or other resume text; Undo removes this recorded status.</span>
          </div>
        )}

        <div
          ref={contentRef}
          className={`resume-content ats-enhancer-preview ${
            // In the builder the page fills its card: no centred 900px column; the page margin is usePreviewLayout's alone
            expandPreview ? "px-0 py-3 [&>div]:!max-w-none" : "px-2 py-6"
          }`}
          style={{
            transform: `scale(${zoom ?? zoomLevel})`,
            transformOrigin: "top center",
            transition: "transform 0.3s ease-in-out",
            width: "100%",
          }}
        >
          {!isEmailReady ? (
            <div className="w-full flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-[#2557a7] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            // Keyed by the template's body size: usePreviewLayout remembers each element's original font size, and a
            // new body size (template / catalogue switch) must give it fresh elements to measure, not stale originals
            <React.Fragment key={resumeStyle.bodyFontSize ?? ""}>{renderTemplate()}</React.Fragment>
          )}
        </div>
      </div>
    </section>
  );
};

export default PreviewPanel;












