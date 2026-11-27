'use client';

/**
 * Data-fetching hooks for the institution area.
 *
 * Same shape as the repo's other hooks (`useCoverLetterList`, `useCreditsBalance`):
 * `{ data, isLoading, error, refetch }`, a sequence guard so a stale response
 * cannot overwrite a newer one, and no external state library.
 *
 * `isLoading` is only true while a fetch is IN FLIGHT. Screens distinguish
 * "still loading" from "loaded and empty" with `data === null` vs `[]`, so an
 * empty result renders its designed empty state instead of a permanent skeleton.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { InstitutionApiError } from '../api/institutionApi';
import {
  getActiveInstitutionId,
  getActiveInstitutionIdServer,
  getActiveSessionScope,
  getActiveSessionScopeServer,
  subscribeToInstitutionSession,
} from '../lib/institutionSession';
import {
  listBatches,
  listDepartments,
  listSections,
  getCohortComparison,
  getSeatOverview,
  getLeaderboard,
  getMyStanding,
  getRosterReport,
  getFacultyReport,
  getMyPeople,
  listMyTasks,
  listStudentTasks,
  getStudentReadiness,
  listStudentProgress,
  listStudents,
  getMyStudentProfile,
  getInstitutionContext,
  listMembers,
  getRenewal,
} from '../api/institutionApi';
import type {
  Batch,
  Department,
  InstitutionContext,
  ListStudentsParams,
  MemberRecord,
  Paged,
  ProgressRecord,
  Readiness,
  Standing,
  Leaderboard,
  CohortComparison,
  SeatOverview,
  RosterReport,
  FacultyReport,
  MyPeople,
  StudentTask,
  Section,
  Student,
  RenewalOverview,
} from '../types/institution';

export interface ResourceState<T> {
  data: T | null;
  isLoading: boolean;
  error: InstitutionApiError | null;
  refetch: () => Promise<void>;
}

function toApiError(err: unknown): InstitutionApiError {
  return err instanceof InstitutionApiError
    ? err
    : new InstitutionApiError({
        reason: 'UNKNOWN',
        message: err instanceof Error ? err.message : undefined,
      });
}

/** The active college id alone (the tenant), or null. */
export function useActiveInstitutionId(): string | null {
  return useSyncExternalStore(
    subscribeToInstitutionSession,
    getActiveInstitutionId,
    getActiveInstitutionIdServer,
  );
}

/** The active college session (institution + membership + role), as one
 *  string; a renewed token for the same session does not change it. */
export function useActiveSessionScope(): string | null {
  return useSyncExternalStore(
    subscribeToInstitutionSession,
    getActiveSessionScope,
    getActiveSessionScopeServer,
  );
}

/**
 * @param fetcher  must be stable (wrap in useCallback at the call site)
 * @param enabled  false keeps the hook idle — used when a prerequisite (an
 *                 institution session, a selected student) is not there yet
 */
export function useInstitutionResource<T>(
  fetcher: () => Promise<T>,
  enabled: boolean = true,
  /** WHICH THING this resource is about, when it is about one thing (a
   *  student id). Changing it clears the previous answer during render, the
   *  same way a college switch does, so student A's rows are never shown
   *  under student B while B's request is in flight. */
  resourceKey: string | null = null,
): ResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<InstitutionApiError | null>(null);
  const seqRef = useRef(0);

  // EVERY institution resource is keyed by the active college.
  //
  // Without this, switching colleges refetched nothing: `run` is memoised on
  // [fetcher, enabled], the fetchers are `useCallback(..., [])`, and selecting
  // a different membership changes neither. The screen kept college A's rows
  // under college B's name. The server was never fooled -- the next request
  // carried the new token and was scoped correctly -- but a screenshot of that
  // screen is a cross-tenant leak as far as a customer is concerned.
  //
  // Keyed on the whole session -- institution, membership AND role -- not the
  // institution id alone (ADO 2951 review r3): a role or membership switch
  // within the same college is a different scope too. Keyed on the id only,
  // it neither cleared nor refetched, and the old request (cancelled by the
  // api client because its session is gone) left the resource with no data,
  // no error and no retry.
  const sessionScope = useActiveSessionScope();

  // Cleared DURING RENDER, not in an effect. The rule is "never render
  // out-of-scope data, even briefly while loading", and an effect runs after
  // the browser has already painted one frame of the old college's rows under
  // the new college's name. Adjusting state during render makes React discard
  // this render and start again with `data` already null, so that frame never
  // reaches the screen.
  //
  // The resource key (e.g. the selected student) is part of the same scope:
  // switching from one student to another is the same hazard on one screen.
  const scopeKey = `${sessionScope ?? ''}\u0001${resourceKey ?? ''}`;
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;
  const [renderedFor, setRenderedFor] = useState(scopeKey);
  if (scopeKey !== renderedFor) {
    setRenderedFor(scopeKey);
    setData(null);
    setError(null);
    setIsLoading(enabled);
    // Any response already in flight belongs to the previous college.
    seqRef.current += 1;
  }

  const run = useCallback(async () => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }
    // A run created for an EARLIER scope (an old refetch handle kept by a
    // form callback after the student changed) must not write its answer
    // into the current one.
    if (scopeRef.current !== scopeKey) return;
    const mySeq = ++seqRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetcher();
      if (mySeq !== seqRef.current || scopeRef.current !== scopeKey) return; // superseded
      setData(result);
    } catch (err) {
      if (mySeq !== seqRef.current || scopeRef.current !== scopeKey) return;
      setError(toApiError(err));
    } finally {
      if (mySeq === seqRef.current && scopeRef.current === scopeKey) setIsLoading(false);
    }
    // scopeKey carries the session (college, membership, role): it is what
    // makes a switch re-run the fetch.
  }, [fetcher, enabled, scopeKey]);

  useEffect(() => {
    void run();
    return () => {
      // Invalidate any in-flight result so it cannot setState after unmount.
      seqRef.current += 1;
    };
  }, [run]);

  return { data, isLoading, error, refetch: run };
}

export function useDepartments(enabled = true): ResourceState<Department[]> {
  return useInstitutionResource(useCallback(() => listDepartments(), []), enabled);
}

export function useBatches(enabled = true): ResourceState<Batch[]> {
  return useInstitutionResource(useCallback(() => listBatches(), []), enabled);
}

export function useSections(departmentId?: string, enabled = true): ResourceState<Section[]> {
  return useInstitutionResource(
    useCallback(() => listSections(departmentId ? { department_id: departmentId } : {}), [departmentId]),
    enabled,
  );
}


/** Server-side search and paging.
 *
 *  Filtering the whole roster in the browser is fine at 400 students and
 *  unusable at a deemed university with 30,000 -- and it ships every student's
 *  record to the browser to answer a question about one person. */
export function useStudentsPaged(
  params: ListStudentsParams = {},
  enabled = true,
): ResourceState<Paged<Student>> {
  const {
    skip, limit, q, status, department_id, batch_year, without_section, section_id,
  } = params;
  return useInstitutionResource(
    useCallback(
      () =>
        listStudents({
          skip, limit, q, status, department_id, batch_year, without_section, section_id,
        }),
      [skip, limit, q, status, department_id, batch_year, without_section, section_id],
    ),
    enabled,
  );
}

/** The caller's OWN student record, rather than "the first row of the roster
 *  and trust the server scoped it to one". */
export function useMyStudentProfile(enabled = true): ResourceState<Student | null> {
  return useInstitutionResource(
    useCallback(() => getMyStudentProfile(), []), enabled);
}

/** Whether this college is currently writable, and which features are on --
 *  knowable BEFORE the user loses work to a refused write. */
export function useInstitutionContext(enabled = true): ResourceState<InstitutionContext> {
  return useInstitutionResource(
    useCallback(() => getInstitutionContext(), []), enabled);
}

/** College staff, so a human can PICK a faculty member instead of typing an
 *  internal account id that no screen displays. */
export function useMembers(
  role?: 'cpo' | 'hod' | 'faculty' | 'student',
  enabled = true,
): ResourceState<MemberRecord[]> {
  return useInstitutionResource(useCallback(() => listMembers(role), [role]), enabled);
}

/** A student's readiness score with the working behind it.
 *
 *  Same permission as their progress -- the number is a sum of rows the caller
 *  can already read. */
export function useStudentReadiness(
  studentId: string | null | undefined,
  enabled = true,
): ResourceState<Readiness> {
  return useInstitutionResource(
    useCallback(() => getStudentReadiness(studentId as string), [studentId]),
    enabled && Boolean(studentId),
    studentId ?? null,
  );
}

/** Where the caller comes in their own year group. */
export function useMyStanding(enabled = true): ResourceState<Standing> {
  return useInstitutionResource(useCallback(() => getMyStanding(), []), enabled);
}

/** The top of the caller's cohort. */
export function useLeaderboard(limit = 10, enabled = true): ResourceState<Leaderboard> {
  return useInstitutionResource(
    useCallback(() => getLeaderboard(limit), [limit]), enabled);
}

/** Department-by-department averages. Aggregates only, never a student. */
export function useCohortComparison(enabled = true): ResourceState<CohortComparison> {
  return useInstitutionResource(
    useCallback(() => getCohortComparison(), []), enabled);
}

/** The college's seats and sign-up counts (placement officer only). */
export function useSeatOverview(enabled = true): ResourceState<SeatOverview> {
  return useInstitutionResource(
    useCallback(() => getSeatOverview(), []), enabled);
}

/** Every visible student with their readiness, for the officer's report. */
export function useRosterReport(enabled = true): ResourceState<RosterReport> {
  return useInstitutionResource(
    useCallback(() => getRosterReport(), []), enabled);
}

/** Each faculty member's assigned count and average readiness (CPO/HOD). */
export function useFacultyReport(enabled = true): ResourceState<FacultyReport> {
  return useInstitutionResource(
    useCallback(() => getFacultyReport(), []), enabled);
}

/** The caller's faculty, HOD and placement officers. */
export function useMyPeople(enabled = true): ResourceState<MyPeople> {
  return useInstitutionResource(useCallback(() => getMyPeople(), []), enabled);
}

/** The caller's own tasks. */
export function useMyTasks(enabled = true): ResourceState<StudentTask[]> {
  return useInstitutionResource(useCallback(() => listMyTasks(), []), enabled);
}

/** One student's tasks, for staff. */
export function useStudentTasks(
  studentId: string | null | undefined, enabled = true,
): ResourceState<StudentTask[]> {
  return useInstitutionResource(
    useCallback(() => listStudentTasks(studentId as string), [studentId]),
    enabled && Boolean(studentId),
  );
}

export function useStudentProgress(
  studentId: string | null | undefined,
  enabled = true,
): ResourceState<ProgressRecord[]> {
  return useInstitutionResource(
    useCallback(() => listStudentProgress(studentId as string), [studentId]),
    enabled && Boolean(studentId),
    studentId ?? null,
  );
}

/** The seat renewal page (CPO only). Pass enabled=false for any other role. */
export function useRenewal(enabled = true): ResourceState<RenewalOverview> {
  return useInstitutionResource(useCallback(() => getRenewal(), []), enabled);
}
