'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ClipboardPen, Users } from 'lucide-react';
import {
  useStudentProgress,
  useStudentReadiness,
  useStudentsPaged,
} from '@/modules/college/institution/hooks/useInstitutionResource';
import { activityLabel } from '@/modules/college/institution/lib/institutionMessages';
import type { ProgressRecord } from '@/modules/college/institution/types/institution';
import { DataTable, OptionalCell } from '@/modules/college/app-shell/_components/DataTable';
import { EmptyState } from '@/modules/college/app-shell/_components/EmptyState';
import { ErrorNotice } from '@/modules/college/institution/_components/ErrorNotice';
import { RecordProgressForm } from '@/modules/college/institution/progress/_components/RecordProgressForm';
import { RoleGuard } from '@/modules/college/institution/_components/RoleGuard';
import { CardListSkeleton, TableSkeleton } from '@/modules/college/app-shell/_components/Skeletons';
import { ProgressStatusPill, ScoreCell } from '@/modules/college/app-shell/_components/StatusPill';
import { CurrentReadiness } from '@/modules/college/institution/progress/_components/StaffReadiness';
import { PageHeader, SectionTitle } from '@/modules/foundation/ui/Typography';

/**
 * The faculty's data-entry screen.
 *
 * Two columns on a laptop: the form on the left, and what has already been
 * recorded for the selected student on the right — so a faculty member can see
 * they are not about to log the same mock test twice. The contract has no
 * "all recent progress" route, only per-student, so the right column follows
 * the form's selection (see report).
 */
const ROSTER_LIMIT = 200;

function RecordProgress() {
  // The picker must offer every student this faculty member may write for. The
  // default page was fifty, so anyone past that was simply not in the list --
  // and an absent student looks exactly like one who was never assigned.
  const students = useStudentsPaged({ limit: ROSTER_LIMIT });
  // Arriving from [Mark] on a faculty roster row. Read once and used to seed
  // the form, NOT held as the source of truth -- the faculty can change the
  // selection, and the URL should not fight them for it.
  const fromRoster = useSearchParams()?.get('student') ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(fromRoster);

  // The right-hand panel follows the form. When the page opens with a student
  // already chosen, that panel has to know without waiting for a change event
  // that will never fire.
  useEffect(() => {
    if (fromRoster) setSelectedId(fromRoster);
  }, [fromRoster]);
  const progress = useStudentProgress(selectedId, Boolean(selectedId));
  // The selected student's readiness, refreshed after each entry so the
  // faculty member sees the entry move the number (or not, if it was not their
  // best attempt).
  const readiness = useStudentReadiness(selectedId, Boolean(selectedId));

  const refetchProgress = useCallback(() => {
    void progress.refetch();
    void readiness.refetch();
  }, [progress, readiness]);

  const rows = students.data?.items;
  const total = students.data?.total ?? 0;
  const truncated = total > (rows?.length ?? 0);

  return (
    <>
      <PageHeader
        title="Record progress"
        description="Log what a student has completed. Entries appear on their record straight away."
      />

      {students.error ? (
        <ErrorNotice error={students.error} onRetry={students.refetch} className="mb-4" />
      ) : null}

      {truncated ? (
        <p className="mb-3 rounded-lg border border-[#fcd34d] bg-[#fffbeb] px-3 py-2 text-[13px] leading-5 text-[#78350f]">
          This form lists {rows?.length} of your {total} students. Record
          progress for the rest from their own record on the roster.
        </p>
      ) : null}

      {students.isLoading && !rows ? (
        <CardListSkeleton items={2} />
      ) : rows && rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No students assigned to you yet"
          body="Progress is recorded against the students assigned to you. Your head of department or placement officer assigns them; once they do, they appear in this form."
        />
      ) : rows ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <div>
            <RecordProgressForm
              students={rows}
              initialStudentId={fromRoster ?? undefined}
              onStudentChange={setSelectedId}
              onRecorded={refetchProgress}
            />
          </div>

          <section className="min-w-0">
            {selectedId && readiness.data && readiness.data.student_id === selectedId ? (
              <div className="mb-4">
                <CurrentReadiness readiness={readiness.data} />
              </div>
            ) : null}
            <SectionTitle className="mb-2.5">Already recorded</SectionTitle>

            {!selectedId ? (
              <EmptyState
                icon={ClipboardPen}
                title="Pick a student to see their entries"
                body="Once you choose someone in the form, everything already logged for them shows up here — so you do not record the same activity twice."
              />
            ) : progress.error ? (
              <ErrorNotice error={progress.error} onRetry={progress.refetch} />
            ) : progress.isLoading && !progress.data ? (
              <TableSkeleton rows={4} columns={4} />
            ) : progress.data && progress.data.length === 0 ? (
              <EmptyState
                icon={ClipboardPen}
                title="Nothing logged for them yet"
                body="This will be their first entry."
              />
            ) : progress.data ? (
              <DataTable<ProgressRecord>
                caption="Progress already recorded for the selected student"
                rows={progress.data}
                rowKey={(r) => r.id ?? `${r.activity_type}-${r.status}-${r.score ?? 'x'}`}
                maxHeightClass="max-h-[420px]"
                columns={[
                  {
                    key: 'activity',
                    header: 'Activity',
                    render: (r) => (
                      <span className="font-medium text-[#0f172a]">
                        {activityLabel(r.activity_type)}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Result',
                    width: 'w-[140px]',
                    render: (r) => <ProgressStatusPill status={r.status} />,
                  },
                  {
                    key: 'score',
                    header: 'Score',
                    align: 'right',
                    width: 'w-[120px]',
                    render: (r) => <ScoreCell score={r.score} maxScore={r.max_score} />,
                  },
                  {
                    key: 'ref',
                    header: 'Reference',
                    secondary: true,
                    render: (r) => <OptionalCell value={r.activity_ref} />,
                  },
                ]}
              />
            ) : null}
          </section>
        </div>
      ) : null}
    </>
  );
}

export default function RecordProgressPage() {
  return (
    <RoleGuard capability="write_progress">
      <RecordProgress />
    </RoleGuard>
  );
}
