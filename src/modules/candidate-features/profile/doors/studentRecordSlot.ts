'use client';
// Split door of candidate-features/profile (AB#3498 follow-up): the college slot provider for the app layer, plus the
// profile's structural record types.
export { ProfileStudentRecordProvider, useProfileStudentRecord } from '../studentRecordSlot';
export type { ProfileCollegeRecord, ProfileStudentRecordState } from '../studentRecordSlot';
