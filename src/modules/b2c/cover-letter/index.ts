// Front door of b2c/cover-letter (Stage 3 moves P2a-13a AB#3312, P2a-13b AB#3322). The pure
// resume-selection helper and the JD match band/label helper so far. Still at their old paths:
// lib/coverLetterTones.ts and lib/coverLetterMessages.ts (import types/coverLetter, not moved yet),
// lib/coverLetterNavigationCache.ts (cache), api/coverLetterApi.ts, the cover-letter hooks and
// components, types/coverLetter.ts and the app/cover-letter route files.
export * from './coverLetterResume';
export * from './matchLabel';
