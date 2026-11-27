"use client";
// @refactor-bridge AB#3665: moved to src/modules/candidate-features/resume-builder/creation/_context/ResumeContext.tsx - delete in Stage 5
export { ResumeProvider, autoFixedCardsFromLedger, expandNestedSkillBuckets, mapBackendSkillsToCategorized, mergeSectionPreservingLocalIdLess, reconcileConfirmedFix, reconcileServerSuggestions, reopenUndoneCard, skillUndoKey, skillUndoKeyForCard, undoTargetIn, useResume } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
export type { CategorizedSkills, CustomCategory, CustomField, CustomSection, EnhancedAtsScore, ResumeData, ResumeStyle } from '@/modules/candidate-features/resume-builder/creation/_context/ResumeContext';
