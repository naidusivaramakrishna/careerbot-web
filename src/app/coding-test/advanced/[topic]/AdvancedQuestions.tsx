'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Breadcrumb from '@/components/coding-test/Breadcrumb';
import DifficultyFilterTabs from '@/components/coding-test/DifficultyFilterTabs';
import PaginationBar from '@/components/coding-test/PaginationBar';
import QuestionRow from '@/components/coding-test/QuestionRow';
import PracticeDataMessage from '../../_components/PracticeDataMessage';
import { QuestionsTableSkeleton } from '../../_components/PracticeLoadingSkeleton';
import { fetchAdvancedPracticeProblems } from '@/modules/assessment-runner/coding/api';
import type { CodingTestDifficulty } from '@/modules/assessment-runner/coding/types';
import { usePracticeData } from '@/modules/assessment-runner/coding/usePracticeData';

type DifficultyFilter = 'all' | CodingTestDifficulty;
const PAGE_SIZE = 20;
const BASE = '/coding-test/advanced';

export default function AdvancedQuestions({
  topicName,
  query,
}: {
  topicName: string;
  query: Record<string, string | string[] | undefined>;
}) {
  const router = useRouter();
  const topicSegment = encodeURIComponent(topicName);

  const rawDiff = typeof query.difficulty === 'string' ? query.difficulty : 'all';
  const activeDifficulty: DifficultyFilter =
    rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'hard' ? rawDiff : 'all';
  const rawPage = typeof query.page === 'string' ? Number(query.page) : 1;
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const loadProblems = useCallback(
    (signal: AbortSignal) =>
      fetchAdvancedPracticeProblems(
        topicName,
        activeDifficulty === 'all' ? undefined : activeDifficulty,
        page,
        PAGE_SIZE,
        signal,
      ),
    [topicName, activeDifficulty, page],
  );
  const { state, retry } = usePracticeData(loadProblems);

  const data = state.status === 'ready' ? state.data : null;
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;

  const difficultyCounts: Partial<Record<DifficultyFilter, number>> =
    data && activeDifficulty === 'all' ? { all: data.total } : {};

  function navigate(newDifficulty: DifficultyFilter, newPage = 1) {
    const params = new URLSearchParams();
    if (newDifficulty !== 'all') params.set('difficulty', newDifficulty);
    if (newPage > 1) params.set('page', String(newPage));
    const qs = params.toString();
    router.push(`${BASE}/${topicSegment}${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  return (
    <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <Breadcrumb items={[
        { label: 'Home', href: '/dashboard' },
        { label: 'Coding Practice', href: '/coding-test' },
        { label: 'Advanced Practice', href: BASE },
        { label: topicName },
      ]} />

      <div>
        <h1 className="text-2xl font-bold text-gray-900">{topicName}</h1>
        <p className="mt-1 text-sm text-gray-500">
          Advanced Practice — all four languages supported.
        </p>
      </div>

      <section aria-label="Questions">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <DifficultyFilterTabs
            active={activeDifficulty}
            counts={difficultyCounts}
            onChange={(diff) => navigate(diff)}
          />
        </div>

        {state.status === 'loading' && <QuestionsTableSkeleton rows={PAGE_SIZE} />}
        {state.status === 'error' && (
          <PracticeDataMessage message={state.message} retry={retry} />
        )}

        {data && (
          data.problems.length ? (
            <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-blue-100 bg-blue-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-3 py-2.5">#</th>
                    <th scope="col" className="px-3 py-2.5">Title</th>
                    <th scope="col" className="px-3 py-2.5">Difficulty</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5">Practice</th>
                  </tr>
                </thead>
                <tbody>
                  {data.problems.map((problem, i) => (
                    <QuestionRow
                      key={problem.slug}
                      index={(page - 1) * PAGE_SIZE + i + 1}
                      question={{
                        id: problem.slug,
                        slug: problem.slug,
                        title: problem.title,
                        difficulty: problem.difficulty,
                        status: problem.user_status === 'accepted' ? 'solved'
                          : problem.user_status === 'attempted' ? 'attempted'
                          : 'not_started',
                      }}
                      href={`${BASE}/${topicSegment}/${encodeURIComponent(problem.slug)}`}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <PracticeDataMessage message="No questions found for this difficulty." />
          )
        )}

        {data && totalPages > 1 && (
          <div className="mt-3">
            <PaginationBar
              page={page}
              totalPages={totalPages}
              onChange={(p) => navigate(activeDifficulty, p)}
            />
          </div>
        )}
        {data && data.total > 0 && (page - 1) * PAGE_SIZE < data.total && (
          <p className="mt-1 text-center text-xs text-slate-500">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, data.total)} of {data.total} questions
          </p>
        )}
      </section>
    </main>
  );
}
