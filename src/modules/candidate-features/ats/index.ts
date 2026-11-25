// Front door of candidate-features/ats (Stage 3 batch 9 AB#3376). So far the "request never got an HTTP answer" helper (networkError.ts,
// from src/utils/) used by the ATS upload flow. AB#3548 moved 11 more real files here (_components/HomePage, landing/FeaturesSection,
// upload/*, utils/helpers+scanFlow, login/*); they are not re-exported from this index on purpose (adding exports would add modules to page JS).
// AB#3690 moved src/api/resumeatsapi.ts (api/), src/lib/atsAnalysisStore.ts (store/) and src/components/common/TargetRolePrompt.tsx (_components/)
// here (old paths are bridges; not re-exported from this index). Still at their old paths: the route files (page/layout), app/api/ats-score,
// ATSResumePreview and 3 unused files.
export * from './networkError';
// Batch 13 (AB#3395): the ATS analysis item type and sample data (utils/data.ts, from app/(resume)/ats/utils; relative layout kept).
// (ats/utils/helpers.ts moved here in AB#3548; not re-exported from this index.)
export * from './utils/data';
// Batch 14 (AB#3397): six "use client" ATS landing sections (_components/landing/*.tsx, from app/(resume)/ats/_components/landing; default
// exports). FeaturesSection.tsx and _components/HomePage.tsx, which renders them, moved here in AB#3548 (not re-exported from this index).
// 2026-11-24 sync: develop2 (#601) deleted the old landing sections, HomePage and upload components; the module copies were deleted with them.
