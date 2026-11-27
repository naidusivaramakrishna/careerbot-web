'use client';
// @refactor-bridge AB#3871: moved to src/modules/college/institution/context/InstitutionContext.tsx - delete in Stage 5
export { CONTEXT_REFRESH_INTERVAL_MS, CONTEXT_REFRESH_MIN_GAP_MS, InstitutionProvider, readOnlyReasonFromContext, trialEndingDaysFromContext, useInstitution } from '@/modules/college/institution/context/InstitutionContext';
export type { ReadOnlyReason } from '@/modules/college/institution/context/InstitutionContext';
