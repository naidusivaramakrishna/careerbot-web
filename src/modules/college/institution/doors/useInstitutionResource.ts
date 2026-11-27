'use client';
// @refactor-door AB#3871: delete with the old bridge src/hooks/useInstitutionResource.ts in Stage 5
// Split door of college/institution: only the institution data hooks. Same shape as the old bridge.
export { useActiveInstitutionId, useActiveSessionScope, useBatches, useCohortComparison, useDepartments, useFacultyReport, useInstitutionContext, useInstitutionResource, useLeaderboard, useMembers, useMyPeople, useMyStanding, useMyStudentProfile, useMyTasks, useRenewal, useRosterReport, useSeatOverview, useSections, useStudentProgress, useStudentReadiness, useStudentTasks, useStudentsPaged } from '../hooks/useInstitutionResource';
export type { ResourceState } from '../hooks/useInstitutionResource';
