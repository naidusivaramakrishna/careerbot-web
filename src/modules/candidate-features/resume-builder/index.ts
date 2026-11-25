// Front door of candidate-features/resume-builder (Stage 3 AB#3366, owner Q6 decision 2026-11-18). First: the builder's
// static suggestion lists (data/: companies, locations, technologies; from src/types/) and detectCareerLevel (from src/utils/).
// Later batches added more leaf files (notes below). Still at their old paths (after part 2, AB#3493): the builder route files,
// ResumeContext, PreviewPanel, EditorTab, ResumeSide, the editor/resumeGPT/score/templates components, useBuilderDisplayScore,
// sectionLevelRules, skillsFilterByDomain, start ResumeTableRow, templates Template1-4, and the Stage 5 delete list. sectionOrderFill was
// deleted on develop2 (PR #536); develop2's new templates/_utils/corporateDomains.ts stays at its old path (sync 2026-11-21, AB#3502).
export * from './data/companies';
export * from './data/locations';
export * from './data/technologies';
export * from './careerLevelDetection';
// Batch 9 (AB#3376): the templates page's section-order helpers and domain thumbnail constants (from app/(resume)/templates/_utils and
// _constants; relative layout templates/_utils, templates/_constants kept). The templates page and its components stay at their old paths.
export * from './templates/_utils/sectionOrder';
export * from './templates/_utils/domainSectionOrder';
export * from './templates/_constants/templateImages';
// Batch 11 (AB#3388): the role suggestion list (data/roles.ts, from src/types/; owner decision 2026-11-18) and 5 builder leaves from
// app/(resume)/builder/creation (_utils and _lib layout kept under creation/). The builder screens, ResumeContext and the other _utils/_lib
// files stay at their old paths.
export * from './data/roles';
export * from './creation/_utils/scoreSectionRouting';
export * from './creation/_utils/typography';
export * from './creation/_lib/summaryLimit';
export * from './creation/_lib/previewScoreTypes';
export * from './creation/_utils/sectionPayloadKeys';
// Batch 13 (AB#3395): the templates' date-range and preview-section-marker helpers (from app/(resume)/templates/_utils) and the
// builder section list / icons / required fields / country codes (sectionsConfig.ts, from app/(resume)/builder/creation/_utils).
// Relative layout kept; their importers stay at the old paths.
export * from './templates/_utils/dateRange';
export * from './templates/_utils/previewSectionMarker';
export * from './creation/_utils/sectionsConfig';
// Part 1 (AB#3492): the builder start components (start/_components), templateStyles and normalizeResumeData (creation/), the templates
// page components and careerLevel/activeTemplateDomain/cataloguePersister (templates/) and the browse-templates catalogue thumbnails and
// data (browse-templates/) moved here with their old relative layout. They are NOT published here (client components; careerLevel and
// browse-templates/_data/constants would clash with detectCareerLevel / CAREER_LEVELS); importers keep the old paths (bridges).
// Part 2 (AB#3493): builder creation _utils/_lib/_hooks, ScoreContext, FullAtsScoreCard + MultiColorCircularScore, educationScoreCell and
// start ResumeCard/YourResumes moved here (old relative layout); NOT published here (client hooks/components; importers keep the old paths).
// start/page.ts and start/list/page.ts are TYPE-ONLY layout shims (delete in Stage 5); creation/_context/ResumeContext.ts became a
// runtime layout shim in part 3 (see below).
// Part 3 (AB#3495): builder editor parts, ResumeGPT tab + forms, job match tab, AI review tab, builder tabs and Header moved here
// (creation/_components, old layout); NOT published here. creation/_context/ResumeContext.ts is now a RUNTIME layout shim re-exporting
// the old ResumeContext path (delete in Stage 5).
// Part 4 (AB#3499): the 29 section editors moved here (creation/_components/editor/sections, old layout); NOT published here.
// Part 5a (AB#3530): creation templates tab helpers (AutoPaginator, CatalogueTab, SectionOrderPanel), ResumeRegionSelect, sectionLevelRules,
// templates/skillsFilterByDomain and templates/_utils/corporateDomains moved here; NOT published here. Part 5b (PreviewPanel, EditorTab,
// ResumeSide, ResumeContext, the templates, ScoreTab, ...) waits for the open develop2 builder PRs.
// Part 5b-1 (AB#3595): templates/Template1-4 moved here; NOT published here (importers outside the
// module keep the old bridge paths). Still at old paths (see 5b-2 below): PreviewPanel (size rule), EditorTab, ResumeSide, ResumeContext, ScoreTab, ...
// Part 5b-2 (AB#3598): creation/_components/templates/TemplateOne-Five + TemplatesTab and AchievementRow (from components/common) moved here;
// NOT published here (importers keep the old bridge paths). Still at old paths: PreviewPanel (size rule), EditorTab, ResumeSide, ScoreTab, ResumeContext.
// Part 5b-3 (AB#3612): creation/_components/PreviewPanel, editor/EditorTab, score/ScoreTab, resumeSidebar/ResumeSide moved here; NOT published here. The
// builder page, useBuilderDisplayScore and ResumeSide import the leaves (no old-path bridge in a page bundle); the old paths are bridges for tests.
// Still at old paths: ResumeContext (SHARED-NO-HOME). The "Still at old paths" lists above are superseded by this line for PreviewPanel, EditorTab, ResumeSide, ScoreTab.
// Part 6 (AB#3665): ResumeContext and the last 22 used builder files (editor AddEntryButton + SummaryDetailsModal, score AiImprovements + BlankValueDialog,
// _hooks, _lib, _utils, start importProgress + ResumeTableRow) moved here; NOT published here (importers keep the old bridge paths). The runtime
// shim creation/_context/ResumeContext.ts is gone (the real ResumeContext.tsx is at that path). This supersedes every "Still at old paths" line
// above: under app/(resume)/builder only route files, bridges, a colocated test and 13 unused files (Stage 5 delete list) remain.
