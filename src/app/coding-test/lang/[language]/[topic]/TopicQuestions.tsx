'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Breadcrumb from '@/components/coding-test/Breadcrumb';
import DifficultyFilterTabs from '@/components/coding-test/DifficultyFilterTabs';
import PaginationBar from '@/components/coding-test/PaginationBar';
import QuestionRow from '@/components/coding-test/QuestionRow';
import PracticeBanner from '../../../_components/PracticeBanner';
import PracticeDataMessage from '../../../_components/PracticeDataMessage';
import { QuestionsTableSkeleton } from '../../../_components/PracticeLoadingSkeleton';
import { fetchDifficultyCount, fetchTopicQuestions } from '@/modules/assessment-runner/coding/api';
import type { CodingTestDifficulty, LanguageConfig } from '@/modules/assessment-runner/coding/types';
import { usePracticeData } from '@/modules/assessment-runner/coding/usePracticeData';

type DifficultyFilter = 'all' | CodingTestDifficulty;
const PAGE_SIZE = 8;

export default function TopicQuestions({
  config,
  topicName,
  query,
}: {
  config: LanguageConfig;
  topicName: string;
  query: Record<string, string | string[] | undefined>;
}) {
  const router = useRouter();
  const base = `/coding-test/lang/${config.slug}`;
  const topicSegment = encodeURIComponent(topicName);

  const rawDiff = typeof query.difficulty === 'string' ? query.difficulty : 'all';
  const activeDifficulty: DifficultyFilter =
    rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'hard' ? rawDiff : 'all';
  const rawPage = typeof query.page === 'string' ? Number(query.page) : 1;
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const loadQuestions = useCallback(
    (signal: AbortSignal) =>
      fetchTopicQuestions(
        config.slug,
        topicName,
        activeDifficulty === 'all' ? undefined : activeDifficulty,
        page,
        PAGE_SIZE,
        signal,
      ),
    [config.slug, topicName, activeDifficulty, page],
  );
  const { state: questionsState, retry } = usePracticeData(loadQuestions);

  const loadCounts = useCallback(
    (signal: AbortSignal) =>
      Promise.all(
        (['easy', 'medium', 'hard'] as const).map((d) =>
          fetchDifficultyCount(config.slug, topicName, d, signal),
        ),
      ).then(([easy, medium, hard]) => ({ easy, medium, hard })),
    [config.slug, topicName],
  );
  const { state: countsState } = usePracticeData(loadCounts);

  const questions = questionsState.status === 'ready' ? questionsState.data : null;
  const totalPages = questions ? Math.ceil(questions.total / PAGE_SIZE) : 0;

  const difficultyCounts: Partial<Record<DifficultyFilter, number>> = {};
  if (countsState.status === 'ready') {
    const { easy, medium, hard } = countsState.data;
    difficultyCounts.easy = easy;
    difficultyCounts.medium = medium;
    difficultyCounts.hard = hard;
    difficultyCounts.all = easy + medium + hard;
  } else if (questionsState.status === 'ready' && activeDifficulty === 'all') {
    difficultyCounts.all = questionsState.data.total;
  }

  function navigate(newDifficulty: DifficultyFilter, newPage = 1) {
    const params = new URLSearchParams();
    if (newDifficulty !== 'all') params.set('difficulty', newDifficulty);
    if (newPage > 1) params.set('page', String(newPage));
    const qs = params.toString();
    router.push(`${base}/${topicSegment}${qs ? `?${qs}` : ''}`, { scroll: false });
  }

  return (
    <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <Breadcrumb items={[
        { label: 'Home', href: '/dashboard' },
        { label: 'Coding Practice', href: '/coding-test' },
        { label: config.displayName, href: base },
        { label: topicName },
        { label: 'Questions' },
      ]} />
      <PracticeBanner
        title={`${config.displayName} – ${topicName}`}
        description={`Practice ${config.displayName} ${topicName} problems and strengthen your coding skills.`}
        logo={config.logoSrc}
        compact
      />

      <section aria-label="Questions">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <DifficultyFilterTabs
            active={activeDifficulty}
            counts={difficultyCounts}
            onChange={(diff) => navigate(diff)}
          />
        </div>

        {questionsState.status === 'loading' && <QuestionsTableSkeleton rows={PAGE_SIZE} />}
        {questionsState.status === 'error' && (
          <PracticeDataMessage message={questionsState.message} retry={retry} />
        )}
        {questions && (
          questions.items.length ? (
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
                  {questions.items.map((question, i) => (
                    <QuestionRow
                      key={question.slug}
                      index={(page - 1) * PAGE_SIZE + i + 1}
                      question={question}
                      href={`/coding-test/${encodeURIComponent(question.slug)}?language=${config.slug}`}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <PracticeDataMessage message="No questions found for this difficulty." />
          )
        )}

        {questions && totalPages > 1 && (
          <div className="mt-3">
            <PaginationBar page={page} totalPages={totalPages} onChange={(p) => navigate(activeDifficulty, p)} />
          </div>
        )}
        {questions && questions.total > 0 && (page - 1) * PAGE_SIZE < questions.total && (
          <p className="mt-1 text-center text-xs text-slate-500">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, questions.total)} of {questions.total} questions
          </p>
        )}
      </section>
    </main>
  );
}
