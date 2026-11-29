'use client';
// Split door of college/institution: only the institution session context (one context instance: door and old bridge re-export the same leaf). Same shape as the old bridge.
export { CONTEXT_REFRESH_INTERVAL_MS, CONTEXT_REFRESH_MIN_GAP_MS, InstitutionProvider, readOnlyReasonFromContext, trialEndingDaysFromContext, useInstitution } from '../context/InstitutionContext';
export type { ReadOnlyReason } from '../context/InstitutionContext';
