// Front door of b2c/jobs (Stage 3 moves P2a-11a AB#3317, P2a-11b AB#3324, P2a-11c AB#3332, batch 2 AB#3340,
// batch 3 AB#3347, batch 4 AB#3348, batch 5 AB#3350).
// The Smart Match band helper, the client-side job filter helper, the filter chip constants and the job
// tracker's sample data + state hook (tracking/, relative layout kept) so far.
// AB#3463 moved, reached by their leaf paths only (NOT published here - the API clients would pull the http client
// into every front-door importer): jobsApi.ts, extensionApi.ts, jobApplication.ts (http), jobIdHelper.ts (gates the
// premium/credit action), jobTracking.ts (localStorage), targetRole.ts, fixResumeForJob.ts, smartMatchError.ts,
// job-cards/ApplicationModal.tsx, home/JobsHomePage.tsx (/jobs), tracking/_components/JobTracker.tsx (/jobs/tracking)
// and tracker/_components/JobTracker.tsx (/tracker). Still at their old paths: the app/(jobs) route files, the
// jobslogin files open PR #512 edits, and JobCard/JobPreviewModal/MatchAnalysisModal/JobList/JobDetailsInline
// (relative imports that would not resolve at the new path). AB#3489 rewired the moved files' imports that cost nothing: own
// files relative (jobsApi, jobTracking, jobIdHelper). Still legacy (AB#3471, owner decisions): jobsApi.ts -> @/lib/http +
// @/lib/correlationId, extensionApi.ts and jobApplication.ts -> @/lib/http; home/JobsHomePage.tsx -> @/app/(landing)/_components/LandingNavbar +
// LandingFooter (the b2c/marketing door also publishes the server-only blog loader), @/components/SignUpModal, @/hooks/useAuth;
// fixResumeForJob.ts -> @/api/premiumApi, @/api/parserApi, @/utils/jobmatchSession; tracker/_components/JobTracker.tsx ->
// @/hooks/useCurrentUserId, @/utils/validators (also tracking/_components/JobTracker.tsx). Through the front doors (foundation/
// http, tracing, session-ui, utils, b2c/jobmatch, billing) these grew route bundles (/tracker +51 kB, /jobs/tracking +23 kB,
// ~1 kB on 12 routes: the doors re-export everything and nothing is marked side-effect free), so they wait. The old-path bridges
// app/(jobs)/jobs/tracking/_hooks/useJobTracker.ts and _components/mockTrackerData.ts have no product importer any more
// (Stage 5 delete candidates). utils/jobLevelUtils.ts has no importers (Stage 5 delete candidate);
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
