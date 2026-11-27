// Front door of b2c/jobs (Stage 3 moves P2a-11a AB#3317, P2a-11b AB#3324, P2a-11c AB#3332, batch 2 AB#3340,
// batch 3 AB#3347, batch 4 AB#3348, batch 5 AB#3350).
// The Smart Match band helper, the client-side job filter helper, the filter chip constants and the job
// tracker's sample data + state hook (tracking/, relative layout kept) so far.
// AB#3463 moved, reached by their leaf paths only (NOT published here - the API clients would pull the http client
// into every front-door importer): jobsApi.ts (re-homed to candidate-features/resume-core by AB#3838, a bridge here; the b2c/jobs files
// still import it relatively, through that bridge), extensionApi.ts, jobApplication.ts (http), jobIdHelper.ts (gates the
// premium/credit action), jobTracking.ts (localStorage), targetRole.ts (re-homed to candidate-features/resume-core by AB#3690, a bridge here), fixResumeForJob.ts, smartMatchError.ts,
// job-cards/ApplicationModal.tsx, home/JobsHomePage.tsx (/jobs), tracking/_components/JobTracker.tsx (/jobs/tracking)
// and tracker/_components/JobTracker.tsx (/tracker). Still at their old paths: the app/(jobs) route files, the
// jobslogin files open PR #512 edits, and MatchAnalysisModal (premiumApi). AB#3575 moved JobCard/JobPreviewModal/JobList/
// JobDetailsInline/JobsContents/JobsFilterSidebar/NancyChat/JobsRightSidebar/TrendingSkillsCard (old paths are bridges; their
// legacy @/ imports stay). AB#3489 rewired the moved files' imports that cost nothing: own
// files relative (jobsApi, jobTracking, jobIdHelper). AB#3494 (owner 2026-11-20 night (b)/(c)) moved the other legacy
// imports onto small split doors of their modules (foundation/http/doors/http, foundation/tracing/doors/correlationId,
// foundation/session-ui/doors/{SignUpModal,useAuth,useCurrentUserId}, foundation/utils/doors/validators,
// b2c/jobmatch/doors/jobmatchSession, b2c/marketing/doors/{LandingNavbar,LandingFooter}): one leaf each (same as the old
// bridges), unlike the index.ts barrels (which grew /tracker +51 kB, /jobs/tracking +23 kB in AB#3489); route sizes in AB#3494.
// AB#3869 (owner lifted the frozen credit/payment import hold 2026-11-27): fixResumeForJob.ts and job-cards/MatchAnalysisModal.tsx take
// premiumApi through the b2c/billing door (doors/premiumApi), so b2c/jobs is FINISHED (its parserApi import uses the
// resume-core door since AB#3807). The old-path bridges
// app/(jobs)/jobs/tracking/_hooks/useJobTracker.ts and _components/mockTrackerData.ts have no product importer any more
// (Stage 5 delete candidates). utils/jobLevelUtils.ts has no importers (Stage 5 delete candidate);
// neither do EXPERIENCE_LEVELS, DEFAULT_*_PRESETS and extract*Presets in ./filterConstants (kept as moved).
// tracking/_hooks/useJobTracker.ts is a 'use client' React hook (same pattern as foundation/session-ui):
// call it only from client components. mockTrackerData is the tracker's sample data (its TODO: real API).
// chat/PromptCard.tsx (AB#3347) is the 'use client' prompt button of the jobslogin Nancy guide modal
// chat/NancyGuideModal.tsx (batch 5 AB#3350, 'use client'; it imports ./PromptCard next to it).
// job-cards/ResumeCustomizePrompt.tsx (batch 5 AB#3350) is the 'use client' "customize your resume first?"
// prompt of the jobslogin JobCard (job-cards/JobCard.tsx moved by AB#3575).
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
