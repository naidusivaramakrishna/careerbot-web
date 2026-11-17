// Front door of b2c/cover-letter (Stage 3 move P2a-13a, AB#3312). Only the pure
// resume-selection helper so far. Still at their old paths: lib/coverLetterTones.ts and
// lib/coverLetterMessages.ts (import types/coverLetter, not moved yet),
// lib/coverLetterNavigationCache.ts (cache), api/coverLetterApi.ts, the cover-letter
// hooks and components, types/coverLetter.ts and the app/cover-letter route files.
export * from './coverLetterResume';
