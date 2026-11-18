// Front door of b2c/jobs (Stage 3 moves P2a-11a AB#3317, P2a-11b AB#3324, P2a-11c AB#3332, batch 2 AB#3340,
// batch 3 AB#3347, batch 4 AB#3348, batch 5 AB#3350).
// The Smart Match band helper, the client-side job filter helper, the filter chip constants and the job
// tracker's sample data + state hook (tracking/, relative layout kept) so far. Still at their old paths:
// the app/(jobs) route files and their _components (incl. tracking/_components/JobTracker.tsx and the other
// jobslogin/_components/utils helpers smartMatchError.ts, fixResumeForJob.ts), utils/jobIdHelper.ts
// (gates the premium/credit action), utils/jobApplication.ts (http), utils/jobTracking.ts
// (localStorage) and api/jobsApi.ts. utils/jobLevelUtils.ts has no importers (Stage 5 delete candidate);
// neither do EXPERIENCE_LEVELS, DEFAULT_*_PRESETS and extract*Presets in ./filterConstants (kept as moved).
// tracking/_hooks/useJobTracker.ts is a 'use client' React hook (same pattern as foundation/session-ui):
// call it only from client components. mockTrackerData is the tracker's sample data (its TODO: real API).
// chat/PromptCard.tsx (AB#3347) is the 'use client' prompt button of the jobslogin Nancy guide modal
// chat/NancyGuideModal.tsx (batch 5 AB#3350, 'use client'; it imports ./PromptCard next to it).
// job-cards/ResumeCustomizePrompt.tsx (batch 5 AB#3350) is the 'use client' "customize your resume first?"
// prompt of the jobslogin JobCard (job-cards/JobCard.tsx stays at its old path).
export * from './matchBand';
export * from './jobFilterUtils';
export * from './filterConstants';
export * from './tracking/_components/mockTrackerData';
export * from './tracking/_hooks/useJobTracker';
export { default as PromptCard } from './chat/PromptCard';
// Batch 4 (AB#3348): the jobs list tabs/pagination ('use client' components, components/) and the sidebar's top-pick
// card ('use client', sidebar/). components/JobSkeleton.tsx is NOT published here: a second, different JobSkeleton
// (jobslogin/_components/job-cards/JobSkeleton.tsx) still lives at its old path; its front-door name is decided when it moves.
export { default as JobsTabs } from './components/JobsTabs';
export type { TabType, SortType, FilterSort } from './components/JobsTabs';
export { default as Pagination } from './components/Pagination';
export { default as TopPickCard } from './sidebar/TopPickCard';
// Batch 5 (AB#3350): chat/NancyGuideModal.tsx and job-cards/ResumeCustomizePrompt.tsx ('use client').
export { default as NancyGuideModal } from './chat/NancyGuideModal';
export { default as ResumeCustomizePrompt } from './job-cards/ResumeCustomizePrompt';
