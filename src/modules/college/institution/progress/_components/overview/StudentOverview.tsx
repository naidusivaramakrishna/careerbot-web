'use client';

import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  useCohortComparison,
  useInstitutionContext,
  useLeaderboard,
  useMyStanding,
  useMyStudentProfile,
  useStudentProgress,
  useStudentReadiness,
} from '@/hooks/useInstitutionResource';
import { activityLabel } from '@/lib/institutionMessages';
import { ACTIVITY_TYPES, type ProgressRecord } from '@/types/institution';
import { EmptyState } from '@/app/institution/_components/EmptyState';
import { ErrorNotice } from '@/app/institution/_components/ErrorNotice';
import { Caption, MicroLabel, PageHeader, SectionTitle } from '@/app/institution/_components/Typography';
import { CardListSkeleton, LoadingAnnouncement } from '@/app/institution/_components/Skeletons';
import { ProgressStatusPill, ScoreCell } from '@/app/institution/_components/StatusPill';
import { ComparisonCard } from '@/app/institution/_components/ComparisonCard';
import { EnabledFeaturesCard } from '@/app/institution/_components/EnabledFeaturesCard';
import { LeaderboardCard } from '@/app/institution/_components/LeaderboardCard';
import { LeaderboardConsentToggle } from '@/modules/college/institution/progress/_components/LeaderboardConsentToggle';
import { ReadinessCard } from '@/app/institution/_components/ReadinessCard';
import { StandingCard } from '@/app/institution/_components/StandingCard';
import { CARD } from '@/app/institution/_components/tokens';

// Bug report: the per-activity list showed a score but never a date, for
// every activity type -- not something specific to mock tests, just never
// implemented. This shows the record's created date (ProgressRecord.created_at),
// not a completion date: ProgressRecord has no completion timestamp. It only
// formats it for display, so a missing/unparsable value renders nothing
// rather than "Invalid Date".
export const formatRecordDate = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

// The row shows that date labelled "Created date" so nobody reads a bare
// date as the completion date (for an in-progress record created_at is when
// it started). Empty when there is no usable date, so no dangling label.
export const RECORD_DATE_LABEL = 'Created date';
export const formatRecordDateLabel = (iso?: string): string => {
  const date = formatRecordDate(iso);
  return date ? `${RECORD_DATE_LABEL}: ${date}` : '';
};

/**
 * How many of the five ACTIVITIES the student has completed at least once.
 *
 * AB#3192: this used to count progress RECORDS over records, so five
 * completed attempts at two activities read "Completed: 5 of 5" right above a
 * readiness card that said "Based on 2 of 5 activities". Both now count
 * activities out of the same five. A withdrawn (voided) row does not count,
 * matching the readiness computation on the server.
 *
 * Only the activities this page knows (ACTIVITY_TYPES, the denominator). A
 * newer API may send a sixth type first, and counting it would read "6 of 5".
 */
export const completedActivityCount = (rows: ProgressRecord[]): number =>
  new Set(
    rows
      .filter(
        (r) =>
          ACTIVITY_TYPES.includes(r.activity_type) &&
          r.status?.toLowerCase() === 'completed' &&
          !r.voided_at,
      )
      .map((r) => r.activity_type),
  ).size;

/**
 * The student's own record.
 *
 * One person looking at themselves, so this is a calm column of cards rather
 * than a table: a table is a tool for comparing many rows, and there is only
 * one person here. Copy is second-person and forward-looking — a student
 * reading "0 records" feels judged; "nothing recorded yet" is just a fact with
 * a next step.
 *
 * CONTRACT NOTE: there is no `GET /students/me`. A student's `GET /students` is
 * ASKS FOR ITS OWN RECORD, not for the roster.
 *
 * This used to call the roster endpoint and take the first row, assuming the
 * server had scoped it to one. It failed outright the first time a real
 * student opened it: students are not permitted to read the roster at all, so
 * the screen showed "role student may not perform read_students" instead of
 * their progress.
 *
 * Even with permission it was wrong in a quieter way -- if that call ever
 * returned more than one row, a student would silently be shown somebody
 * else's record. /students/me answers the question this screen is actually
 * asking, and refuses rather than guessing when an account resolves to more
 * than one student.
 */
export function StudentOverview() {
  const self = useMyStudentProfile();
  const student = self.data ?? null;
  const progress = useStudentProgress(student?.id, Boolean(student));
  // "me", not student.id. A student's scope reaches only their own record, so
  // the server resolves it -- and passing the id would be a request naming a
  // subject on a route where the subject is never the caller's to choose.
  const readiness = useStudentReadiness('me', Boolean(student));
  const context = useInstitutionContext(Boolean(student));
  const standing = useMyStanding(Boolean(student));
  const board = useLeaderboard(10, Boolean(student));
  const comparison = useCohortComparison(Boolean(student));
  // Tasks and My people are their own screens now (/institution/me/tasks,
  // /institution/me/people), reached from the college group in the Sidebar.

  /**
   * Group by activity so the five activity types each get a place, including
   * the ones with nothing recorded. Showing only what exists would hide from a
   * student that a whole activity is still ahead of them.
   */
  const byActivity = useMemo(() => {
    const map = new Map<string, ProgressRecord[]>();
    (progress.data ?? []).forEach((row) => {
      const list = map.get(row.activity_type) ?? [];
      list.push(row);
      map.set(row.activity_type, list);
    });
    return map;
  }, [progress.data]);

  const total = progress.data?.length ?? 0;
  const completed = completedActivityCount(progress.data ?? []);

  if (self.error) {
    return (
      <>
        <PageHeader title="My progress" />
        <ErrorNotice error={self.error} onRetry={self.refetch} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        // AB#2870: the full name, not its first word -- "Pranav Hegde" was
        // greeted as "Pranav" here while the dashboard showed the whole name.
        // A long unbroken name must wrap rather than run off a phone screen.
        // Local to this greeting: PageTitle is used for headings everywhere.
        title={
          student ? (
            <span data-testid="student-greeting" className="break-words [overflow-wrap:anywhere]">
              {`Hello, ${student.full_name}`}
            </span>
          ) : (
            'My progress'
          )
        }
        description={
          student
            ? 'Everything your college has recorded for you so far.'
            : undefined
        }
      />

      {self.isLoading && !student ? (
        <>
          <CardListSkeleton items={3} />
          <LoadingAnnouncement label="Loading your record" />
        </>
      ) : null}

      {student ? (
        <>
          <div className={`${CARD} mb-5 flex flex-wrap items-center gap-x-8 gap-y-3 p-4`}>
            <div>
              <MicroLabel as="div">Admission number</MicroLabel>
              <p className="mt-1 text-[13px] font-medium tabular-nums text-[#0f172a]">
                {student.admission_number ?? '—'}
              </p>
            </div>
            <div>
              <MicroLabel as="div">Department</MicroLabel>
              <p className="mt-1 text-[13px] font-medium text-[#0f172a]">{student.department_name ?? student.department_id}</p>
            </div>
            {/* SECTION. Locked in the wireframe alongside department, batch
                and admission number, and the only one of the four that was
                missing -- a student could see their department but not which
                class group they are in, which is the thing their timetable and
                their faculty are organised by.

                Rendered even when absent, unlike batch above: "not in a class
                group yet" is a real state a student should be able to see,
                because it is why no faculty member has them on a roster. */}
            <div>
              <MicroLabel as="div">Section</MicroLabel>
              <p className="mt-1 text-[13px] font-medium text-[#0f172a]">
                {student.section_name ??
                  (student.section_id ? (
                    'Assigned'
                  ) : (
                    <span className="font-normal text-[#94a3b8]">
                      Not assigned yet
                    </span>
                  ))}
              </p>
            </div>
            {student.batch_year ? (
              <div>
                <MicroLabel as="div">Batch</MicroLabel>
                <p className="mt-1 text-[13px] font-medium tabular-nums text-[#0f172a]">
                  {student.batch_year}
                </p>
              </div>
            ) : null}
            <div>
              <MicroLabel as="div">Activities completed</MicroLabel>
              <p
                data-testid="activities-completed"
                className="mt-1 text-[13px] font-medium tabular-nums text-[#0f172a]"
              >
                {completed}
                <span className="font-normal text-[#94a3b8]">{` of ${ACTIVITY_TYPES.length}`}</span>
              </p>
            </div>
          </div>

          {/* READINESS FIRST, above the per-activity detail.
              It is the one number a student is actually looking for, and the
              breakdown inside it doubles as the to-do list -- the rows with
              nothing scored are exactly what to do next. Putting the raw
              activity log first would make them assemble that themselves.

              Its own failure is NOT allowed to take down the progress list
              below: the two are separate requests, and a readiness call that
              fails is a missing summary, not a missing record. */}
          {readiness.data ? (
            <div className="mb-5">
              <ReadinessCard readiness={readiness.data} />
            </div>
          ) : null}

          {/* POSITION AND BOARD SIDE BY SIDE. "Where am I" and "who is at the
              top" are the same glance for a student, and separating them onto
              different screens is how a number becomes discouraging rather
              than motivating -- the owner's reason for opening the board to
              students at all.

              Each renders only on success. Four independent requests back
              this screen, and one failing must not blank the others: a
              missing position is not a missing progress list. */}
          <div className="mb-5 grid gap-5 lg:grid-cols-2">
            {standing.data ? <StandingCard standing={standing.data} /> : null}
            {/* The CONSENT SWITCH sits with the board it controls, and is
                shown even when the board failed to load: a student must be
                able to take their name down whatever else is broken. */}
            <div className="space-y-5">
              {/* A FAILED RELOAD HIDES THE OLD BOARD. The hook keeps the last
                  list when a refetch fails, so after a withdrawal the student's
                  own name would stay on screen beside a switch that says Off.
                  Say it could not be refreshed instead of showing that list. */}
              {board.data && board.error ? (
                <section className={`${CARD} p-5`} role="alert">
                  <Caption>
                    The leaderboard could not be refreshed, so it is not shown
                    here. Your choice below is saved separately.
                  </Caption>
                  <Button variant="outline" size="sm" className="mt-3" onClick={board.refetch}>
                    Try again
                  </Button>
                </section>
              ) : board.data ? <LeaderboardCard board={board.data} /> : null}
              <LeaderboardConsentToggle
                optIn={student.leaderboard_opt_in === true}
                onChanged={board.refetch}
              />
            </div>
          </div>

          {comparison.data ? (
            <div className="mb-5">
              <ComparisonCard
                comparison={comparison.data}
                highlight={student.department_id}
              />
            </div>
          ) : null}

          {context.data ? (
            <div className="mb-5">
              <EnabledFeaturesCard context={context.data} />
            </div>
          ) : null}

          {progress.error ? (
            <ErrorNotice error={progress.error} onRetry={progress.refetch} className="mb-4" />
          ) : null}

          {progress.isLoading && !progress.data ? (
            <CardListSkeleton items={4} />
          ) : total === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Nothing recorded yet"
              body="Finish a mock test, a coding test, a mock interview or an English assessment and the result appears here on its own. Your faculty can also add a record by hand."
            />
          ) : (
            <div className="space-y-2">
              {ACTIVITY_TYPES.map((activity) => {
                const records = byActivity.get(activity) ?? [];
                return (
                  <section key={activity} className={`${CARD} p-4`}>
                    <div className="flex items-center justify-between gap-3">
                      <SectionTitle as="h3">{activityLabel(activity)}</SectionTitle>
                      {records.length === 0 ? (
                        <Caption>Not recorded yet</Caption>
                      ) : (
                        <Caption>
                          {records.length} {records.length === 1 ? 'entry' : 'entries'}
                        </Caption>
                      )}
                    </div>

                    {records.length > 0 ? (
                      <ul className="mt-3 space-y-2">
                        {records.map((record, i) => (
                          <li
                            key={record.id ?? `${record.activity_type}-${i}`}
                            className="flex items-center justify-between gap-4 rounded-lg bg-[#f8fafc] px-3 py-2"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <ProgressStatusPill status={record.status} />
                              {record.activity_ref ? (
                                <span className="truncate text-[12px] text-[#64748b]">
                                  {record.activity_ref}
                                </span>
                              ) : null}
                            </span>
                            <span className="flex items-center gap-3 shrink-0">
                              <Caption>{formatRecordDateLabel(record.created_at)}</Caption>
                              <ScoreCell score={record.score} maxScore={record.max_score} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                );
              })}
            </div>
          )}
        </>
      ) : !self.isLoading ? (
        <EmptyState
          icon={Sparkles}
          title="Your college record is not set up yet"
          body="Your placement office creates your student record before progress can be tracked. Once they do, everything you complete shows up on this page."
        />
      ) : null}
    </>
  );
}
