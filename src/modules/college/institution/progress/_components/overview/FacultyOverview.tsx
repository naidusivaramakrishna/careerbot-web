'use client';

import React from 'react';
import Link from 'next/link';
import { ClipboardPen, Users } from 'lucide-react';
import { Button } from '@/modules/foundation/ui/doors/Button';
import { useInstitution } from '../../../context/InstitutionContext';
import { useStudentsPaged } from '../../../hooks/useInstitutionResource';
import { useStructureNames } from '@/modules/candidate-features/resume-core/doors/useStructureNames';
import { claimStatusLabel, READ_ONLY_CONTROL_HINT } from '../../../lib/institutionMessages';
import type { Student } from '../../../types/institution';
import { DataTable, OptionalCell, StackedCell } from '@/modules/college/app-shell/doors/DataTable';
import { EmptyState } from '@/modules/college/app-shell/doors/EmptyState';
import { ErrorNotice } from '../../../_components/ErrorNotice';
import { PageHeader } from '@/modules/foundation/ui/doors/Typography';
import { LoadingAnnouncement, TableSkeleton } from '@/modules/college/app-shell/doors/Skeletons';
import { StudentStatusPill } from '@/modules/college/app-shell/doors/StatusPill';
import { LastActivityCell, ReadinessCell, useRosterIndex } from '../StaffReadiness';
import { WriteGuard } from '../../../_components/WriteGuard';

/**
 * The faculty screen.
 *
 * A faculty member has a short list and one job, so this is deliberately NOT a
 * control panel: no stat tiles, no coverage figures, nothing to scan past. The
 * list is the page, and "Record progress" is the only primary action — they do
 * it many times in a row, so it is one click from here and one click from every
 * student row.
 *
 * `GET /students` already returns only their assigned students (the server
 * resolves the assignment set per request), so there is no client-side filter
 * to get wrong.
 *
 * READINESS AND LAST ACTIVITY come from ONE GET /reports/roster, scoped the
 * same way (their assigned students only), joined by id -- not a request per
 * row. The score is the owner-approved 25/25/20/20/10 readiness (2026-10-26).
 */
const ROSTER_LIMIT = 200;

export function FacultyOverview() {
  const { sectionName } = useStructureNames();
  const { readOnlyReason } = useInstitution();
  // 200 is the route's maximum page. A faculty roster is tens of students, so
  // one page is the whole thing -- but `total` is read rather than assumed, so
  // a roster that outgrows a page says so instead of quietly ending at 50,
  // which is where the default left it.
  const students = useStudentsPaged({ limit: ROSTER_LIMIT });
  const rows = students.data?.items;
  const total = students.data?.total ?? 0;
  const truncated = total > (rows?.length ?? 0);
  const { report: roster, index: rosterIndex } = useRosterIndex(true);

  const recordButton = (
    <Link href="/institution/progress" tabIndex={readOnlyReason ? -1 : undefined}>
      <Button variant="default" size="sm" disabled={Boolean(readOnlyReason)}>
        <ClipboardPen className="mr-1.5 h-4 w-4" aria-hidden />
        Record progress
      </Button>
    </Link>
  );

  return (
    <>
      <PageHeader
        title="My students"
        description="The students assigned to you. Record what they have completed as you go."
        actions={
          rows && rows.length > 0 ? (
            readOnlyReason ? (
              <WriteGuard active hint={READ_ONLY_CONTROL_HINT[readOnlyReason]}>
                {recordButton}
              </WriteGuard>
            ) : (
              recordButton
            )
          ) : null
        }
      />

      {students.error ? (
        <ErrorNotice error={students.error} onRetry={students.refetch} className="mb-4" />
      ) : null}
      {roster.error ? (
        <ErrorNotice error={roster.error} onRetry={roster.refetch} className="mb-4" />
      ) : null}

      {truncated ? (
        <p className="mb-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-[13px] leading-5 text-[#475569]">
          Showing {rows?.length} of {total}. Use the roster to search the rest.
        </p>
      ) : null}

      {students.isLoading && !rows ? (
        <>
          <TableSkeleton rows={6} columns={4} />
          <LoadingAnnouncement label="Loading your students" />
        </>
      ) : rows && rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students assigned to you yet"
          body="Your head of department or placement officer decides which students you monitor. Once they assign them, the students appear here and you can start recording progress."
        />
      ) : rows ? (
        <DataTable<Student>
          caption="Students assigned to you"
          rows={rows}
          rowKey={(s) => s.id}
          rowHref={(s) => `/institution/students/${s.id}`}
          columns={[
            {
              key: 'name',
              header: 'Student',
              render: (s) => (
                <StackedCell primary={s.full_name} secondary={s.admission_number ?? undefined} />
              ),
            },
            {
              key: 'section',
              header: 'Section',
              secondary: true,
              render: (s) => <OptionalCell value={sectionName(s.section_id)} />,
            },
            {
              key: 'batch',
              header: 'Batch',
              align: 'right',
              width: 'w-[90px]',
              render: (s) =>
                s.batch_year ? (
                  <span className="tabular-nums">{s.batch_year}</span>
                ) : (
                  <span className="text-[#94a3b8]">—</span>
                ),
            },
            {
              key: 'readiness',
              header: 'Readiness',
              align: 'right',
              width: 'w-[120px]',
              render: (s) => (
                <ReadinessCell row={rosterIndex.get(s.id)} loading={roster.isLoading} />
              ),
            },
            {
              key: 'last',
              header: 'Last activity',
              width: 'w-[130px]',
              render: (s) => (
                <LastActivityCell row={rosterIndex.get(s.id)} loading={roster.isLoading} />
              ),
            },
            {
              // "Who has not signed up yet" is the question a faculty member is
              // asked to chase. Enrolled (the next column) does not answer it.
              key: 'signup',
              header: 'Sign-up',
              width: 'w-[150px]',
              render: (s) => (
                <span
                  className={
                    s.claim_status === 'claimed'
                      ? 'text-[12px] text-[#166534]'
                      : 'text-[12px] text-[#92400e]'
                  }
                >
                  {claimStatusLabel(s.claim_status)}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              width: 'w-[130px]',
              secondary: true,
              render: (s) => <StudentStatusPill status={s.status} />,
            },
            {
              // Recording progress was a separate page reached from the nav,
              // where the faculty then had to find the same student again in a
              // dropdown. The row already knows who it is.
              key: 'mark',
              header: '',
              align: 'right',
              width: 'w-[86px]',
              render: (s) => (
                <Link
                  href={`/institution/progress?student=${encodeURIComponent(s.id)}`}
                  // The row itself is a link to the student. Without this the
                  // click bubbles and the faculty lands on the profile instead
                  // of the form.
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-md border border-[#cbd5e1] px-2 py-1 text-[12px] font-medium text-[#334155] hover:bg-[#f8fafc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2557a7]"
                >
                  <ClipboardPen className="h-3.5 w-3.5" aria-hidden />
                  Mark
                </Link>
              ),
            },
          ]}
        />
      ) : null}
    </>
  );
}
