'use client';

/**
 * College slot of the profile (AB#3498 follow-up, coordinator decision 2026-11-21 under the owner standing rule).
 *
 * The profile shows a College tab for students, fed by the college's student record. Loading that record is college
 * feature code (institution session + college API, src/hooks/useStudentRecord.ts), which candidate-features may not import
 * (wall W3). So the app layer hands the profile the hook through ProfileStudentRecordProvider, and ProfileTabs calls it at
 * the very place it called useStudentRecord before: same mount timing, same session minting, same returned object.
 *
 * Safety (rules of hooks): the provider FREEZES the hook it gets on first render, so the hook a ProfileTabs calls can never
 * change between renders (development note: a Fast Refresh edit of useStudentRecord is picked up after a full remount).
 * Outside a provider the hook returns a stable `{ status: 'none' }` (no College tab) - on purpose, the same as a
 * non-student: today only the /profile page renders ProfileTabs, and it installs the provider (rendered test).
 * The record type is the profile's own structural view of exactly the fields the College tab shows.
 */
import { createContext, useContext, useRef, type ReactNode } from 'react';

export interface ProfileCollegeRecord {
  college: { name: string };
  student: {
    department_name?: string | null;
    department_id?: string | null;
    section_name?: string | null;
    batch_year?: number | null;
    admission_number?: string | null;
  } | null;
  people: { faculty?: Array<{ name?: string | null }> | null } | null;
  /** A read failed (refused token, network, 5xx): missing is not "none". */
  failed?: boolean;
}

export type ProfileStudentRecordState =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; record: ProfileCollegeRecord };

const NONE: ProfileStudentRecordState = { status: 'none' };
const useNoStudentRecord = (): ProfileStudentRecordState => NONE;

const ProfileStudentRecordContext = createContext<() => ProfileStudentRecordState>(useNoStudentRecord);

/** Supplies the student-record hook to the profile. The first hook given is kept for the provider's lifetime. */
export function ProfileStudentRecordProvider({
  useStudentRecord,
  children,
}: {
  useStudentRecord: () => ProfileStudentRecordState;
  children: ReactNode;
}) {
  const frozen = useRef(useStudentRecord);
  return <ProfileStudentRecordContext.Provider value={frozen.current}>{children}</ProfileStudentRecordContext.Provider>;
}

/** The student record for the profile: the provided hook's result, or `{ status: 'none' }` outside a provider. */
export function useProfileStudentRecord(): ProfileStudentRecordState {
  const useStudentRecordSlot = useContext(ProfileStudentRecordContext);
  return useStudentRecordSlot();
}
