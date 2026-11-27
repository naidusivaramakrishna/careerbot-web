// Front door of b2c/cover-letter (Stage 3 moves P2a-13a AB#3312, P2a-13b AB#3322, batch 3 AB#3347, batch 5
// AB#3350, batch 6 AB#3352). The pure resume-selection helper, the JD match band/label helper, the history page's layout, top bar
// and empty state components (components/), the cover-letter contract types (types/coverLetter.ts, type-only;
// mirror of the api/ai CL-1.2 schemas), the tone options (coverLetterTones.ts) and the user-facing copy lookups
// (coverLetterMessages.ts) so far. Still at their old paths:
// the app/cover-letter route files and the unused / test-only _components (finish-2 AB#3418 moved the navigation cache, the 9
// cover-letter hooks (hooks/), CoverLetterSidebar, CoverLetterDetailPanel and 5 app/cover-letter _components into components/;
// AB#3478 moved coverLetterApi.ts and components/CoverLetterView, CoverLetterTemplatePreview, JDMatchMatrix, not published here;
// importers keep the old bridge paths until Stage 5; _utils/matchLabel.ts is a layout shim for their unchanged relative import).
// Batch 4 (AB#3348) moved components/CoverLetterListItem.tsx ('use client') here but does NOT publish it in this
// front door: the contract types published below (batch 5) have a TYPE of the same name (CoverLetterListItem);
// the component's front-door name is decided in Stage 5.
// AB#3802: published from the resume-core door, not from the ./coverLetterResume bridge (deleted in Stage 5)
export * from '@/modules/candidate-features/resume-core/doors/coverLetterResume';
export * from './matchLabel';
export { default as CoverLetterLayout } from './components/CoverLetterLayout';
export { default as CoverLetterTopBar } from './components/CoverLetterTopBar';
export { default as CoverLetterEmpty } from './components/CoverLetterEmpty';
export * from './types/coverLetter';
// Batch 6 (AB#3352): the tone options (coverLetterTones.ts) and the user-facing copy lookups (coverLetterMessages.ts), from lib/.
export * from './coverLetterTones';
export * from './coverLetterMessages';
// Finish-2 (AB#3418): 5 light components. Not published here (import them by their leaf path): the 9 hooks/ files and
// components/CoverLetterDetailPanel (they reach coverLetterApi -> foundation/http door), components/CoverLetterDashboardShell
// (layout Header/Sidebar + DashboardContext) and coverLetterNavigationCache.ts (module-level Map holding letter contents;
// kept off the door so a server-side importer of the door's pure helpers never gets a copy of it).
export { default as CoverLetterStatusPill } from './components/CoverLetterStatusPill';
export { default as FailureCard } from './components/FailureCard';
export { default as WarningBanner } from './components/WarningBanner';
export { default as DeleteConfirmModal } from './components/DeleteConfirmModal';
export { default as CoverLetterSidebar } from './components/CoverLetterSidebar';
