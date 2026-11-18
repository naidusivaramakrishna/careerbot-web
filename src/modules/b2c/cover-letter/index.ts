// Front door of b2c/cover-letter (Stage 3 moves P2a-13a AB#3312, P2a-13b AB#3322, batch 3 AB#3347, batch 5
// AB#3350, batch 6 AB#3352). The pure resume-selection helper, the JD match band/label helper, the history page's layout, top bar
// and empty state components (components/), the cover-letter contract types (types/coverLetter.ts, type-only;
// mirror of the api/ai CL-1.2 schemas), the tone options (coverLetterTones.ts) and the user-facing copy lookups
// (coverLetterMessages.ts) so far. Still at their old paths:
// lib/coverLetterNavigationCache.ts (cache), api/coverLetterApi.ts, the cover-letter hooks and
// the other components/cover-letter files (CoverLetterSidebar, CoverLetterDetailPanel) and the app/cover-letter
// route files.
// Batch 4 (AB#3348) moved components/CoverLetterListItem.tsx ('use client') here but does NOT publish it in this
// front door: the contract types published below (batch 5) have a TYPE of the same name (CoverLetterListItem);
// the component's front-door name is decided in Stage 5.
export * from './coverLetterResume';
export * from './matchLabel';
export { default as CoverLetterLayout } from './components/CoverLetterLayout';
export { default as CoverLetterTopBar } from './components/CoverLetterTopBar';
export { default as CoverLetterEmpty } from './components/CoverLetterEmpty';
export * from './types/coverLetter';
// Batch 6 (AB#3352): the tone options (coverLetterTones.ts) and the user-facing copy lookups (coverLetterMessages.ts), from lib/.
export * from './coverLetterTones';
export * from './coverLetterMessages';
