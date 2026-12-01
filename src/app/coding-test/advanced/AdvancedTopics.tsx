'use client';

import { useCallback } from 'react';
import Breadcrumb from '@/components/coding-test/Breadcrumb';
import TopicProgressPanel from '@/components/coding-test/TopicProgressPanel';
import TopicRow from '@/components/coding-test/TopicRow';
import PracticeDataMessage from '../_components/PracticeDataMessage';
import { TopicRowsSkeleton } from '../_components/PracticeLoadingSkeleton';
import { fetchAdvancedPracticeTopics } from '@/modules/assessment-runner/coding/api';
import { usePracticeData } from '@/modules/assessment-runner/coding/usePracticeData';

const statuses = {
  completed: 'solved',
  in_progress: 'attempted',
  not_started: 'not_started',
} as const;

const BASE = '/coding-test/advanced';

export default function AdvancedTopics() {
  const load = useCallback((signal: AbortSignal) => fetchAdvancedPracticeTopics(signal), []);
  const { state, retry } = usePracticeData(load);
  const data = state.status === 'ready' ? state.data : null;
  const summary = data?.summary;

  return (
    <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <Breadcrumb items={[
        { label: 'Home', href: '/dashboard' },
        { label: 'Coding Practice', href: '/coding-test' },
        { label: 'Advanced Practice' },
      ]} />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Advanced Practice</h1>
          <p className="mt-1 text-sm text-gray-500">
            500 problems across all four languages — sharpen your skills beyond the learning path.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <section aria-label="Topics">
          {state.status === 'loading' && <TopicRowsSkeleton rows={8} />}
          {state.status === 'error' && <PracticeDataMessage message={state.message} retry={retry} />}
          {data && (data.topics.length ? (
            <ul className="space-y-2">
              {data.topics.map((topic) => {
                const segment = encodeURIComponent(topic.name);
                return (
                  <li key={topic.name}>
                    <TopicRow
                      href={`${BASE}/${segment}`}
                      topic={{
                        slug: segment,
                        name: topic.name,
                        category: topic.category,
                        problemCount: topic.problem_count,
                        completionPct: topic.completion_pct,
                        status: statuses[topic.status],
                      }}
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <PracticeDataMessage message="No topics found." />
          ))}
        </section>

        <aside aria-label="Topic progress">
          {summary && (
            <TopicProgressPanel progress={{
              total: summary.total_topics,
              completed: summary.completed,
              inProgress: summary.in_progress,
              notStarted: summary.not_started,
            }} />
          )}
        </aside>
      </div>
    </main>
  );
}
