// Front door of b2c/cover-letter (Stage 3 moves P2a-13a AB#3312, P2a-13b AB#3322, batch 3 AB#3347, batch 6 AB#3352). The pure
// resume-selection helper, the JD match band/label helper and the history page's layout, top bar and
// empty state components (components/) so far. Still at their old paths:
// lib/coverLetterNavigationCache.ts (cache), api/coverLetterApi.ts, the cover-letter hooks and
// the other components/cover-letter files (CoverLetterSidebar, CoverLetterDetailPanel),
// types/coverLetter.ts and the app/cover-letter route files.
// Batch 4 (AB#3348) moved components/CoverLetterListItem.tsx ('use client') here but does NOT publish it in this
// front door: types/coverLetter.ts (still unmoved) has a TYPE of the same name; the name is decided when it moves.
export * from './coverLetterResume';
export * from './matchLabel';
export { default as CoverLetterLayout } from './components/CoverLetterLayout';
export { default as CoverLetterTopBar } from './components/CoverLetterTopBar';
export { default as CoverLetterEmpty } from './components/CoverLetterEmpty';
// Batch 6 (AB#3352): the tone options (coverLetterTones.ts) and the user-facing copy lookups (coverLetterMessages.ts), from lib/.
export * from './coverLetterTones';
export * from './coverLetterMessages';
