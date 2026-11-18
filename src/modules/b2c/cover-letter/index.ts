// Front door of b2c/cover-letter (Stage 3 moves P2a-13a AB#3312, P2a-13b AB#3322, batch 3 AB#3347). The pure
// resume-selection helper, the JD match band/label helper and the history page's layout, top bar and
// empty state components (components/) so far. Still at their old paths:
// lib/coverLetterTones.ts and lib/coverLetterMessages.ts (import types/coverLetter, not moved yet),
// lib/coverLetterNavigationCache.ts (cache), api/coverLetterApi.ts, the cover-letter hooks and
// the other components/cover-letter files (CoverLetterSidebar, CoverLetterListItem,
// CoverLetterDetailPanel), types/coverLetter.ts and the app/cover-letter route files.
export * from './coverLetterResume';
export * from './matchLabel';
export { default as CoverLetterLayout } from './components/CoverLetterLayout';
export { default as CoverLetterTopBar } from './components/CoverLetterTopBar';
export { default as CoverLetterEmpty } from './components/CoverLetterEmpty';
