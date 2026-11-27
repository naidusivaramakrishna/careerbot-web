'use client';
// @refactor-door AB#3871: delete with the old bridge src/hooks/useCollegeMembership.ts in Stage 5
// Split door of college/institution: only the college membership hooks (for the app-layer composition of b2c/app-shell, W4). Same shape as the old bridge.
export { __resetCollegeMembershipCache, pickStudentCollege, primeCollegeMemberships, useCollegeMembershipResolved, useHasCollegeMembership, useIsStudentOnly, useStudentCollege } from '../hooks/useCollegeMembership';
export type { StudentCollege } from '../hooks/useCollegeMembership';
