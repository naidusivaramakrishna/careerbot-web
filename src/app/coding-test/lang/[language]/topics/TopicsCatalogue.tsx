'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Code2 } from 'lucide-react';
import Breadcrumb from '@/components/coding-test/Breadcrumb';
import LearningPathPanel from '@/components/coding-test/LearningPathPanel';
import PaginationBar from '@/components/coding-test/PaginationBar';
import ProgressStatsStrip from '@/components/coding-test/ProgressStatsStrip';
import SortControl from '@/components/coding-test/SortControl';
import TopicFilterTabs from '@/components/coding-test/TopicFilterTabs';
import TopicProgressPanel from '@/components/coding-test/TopicProgressPanel';
import TopicRow from '@/components/coding-test/TopicRow';
import PracticeBanner from '../../../_components/PracticeBanner';
import PracticeDataMessage from '../../../_components/PracticeDataMessage';
import { StatsStripSkeleton, TopicRowsSkeleton } from '../../../_components/PracticeLoadingSkeleton';
import { fetchLanguageTopics, type TopicCategoryFilter, type TopicSort } from '@/modules/assessment-runner/coding/api';
import { topicHref } from '@/modules/assessment-runner/coding/languageConfig';
import type { LanguageConfig, TopicProgressItem } from '@/modules/assessment-runner/coding/types';
import { toLanguageStats, useLanguageHome } from '@/modules/assessment-runner/coding/useLanguageHome';
import { usePracticeData } from '@/modules/assessment-runner/coding/usePracticeData';

const sortOptions = [
  { value: 'popular', label: 'Popular' },
  { value: 'alphabetical', label: 'Alphabetical' },
  { value: 'completion_asc', label: 'Completion Low to High' },
  { value: 'completion_desc', label: 'Completion High to Low' },
] satisfies { value: TopicSort; label: string }[];

const categoryLabels = {
  all: 'All',
  basics: 'Basics',
  data_structures: 'Data Structures',
  algorithms: 'Algorithms',
  advanced: 'Advanced',
  company: 'Company',
} satisfies Record<TopicCategoryFilter, string>;
const categories = Object.keys(categoryLabels) as TopicCategoryFilter[];

const statuses = {
  completed: 'solved',
  in_progress: 'attempted',
  not_started: 'not_started',
} as const satisfies Record<TopicProgressItem['status'], 'solved' | 'attempted' | 'not_started'>;

const pageSize = 20;

export default function TopicsCatalogue({
  config,
  query,
}: {
  config: LanguageConfig;
  query: Record<string, string | string[] | undefined>;
}) {
  const router = useRouter();
  const languages = useLanguageHome(config.slug);
  const base = `/coding-test/lang/${config.slug}`;
  const sort = sortOptions.find(({ value }) => value === query.sort)?.value ?? 'popular';
  const category = categories.find((value) => value === query.category) ?? 'all';
  const requestedPage = typeof query.page === 'string' ? Number(query.page) : 1;
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

  const load = useCallback(
    (signal: AbortSignal) => fetchLanguageTopics(config.slug, category, sort, page, pageSize, signal),
    [config.slug, category, sort, page],
  );
  const { state, retry } = usePracticeData(load);
  const data = state.status === 'ready' ? state.data : null;
  const summary = data?.summary;

  function navigate(newSort: TopicSort, newPage = 1, newCategory = category) {
    const params = new URLSearchParams({ sort: newSort });
    if (newCategory !== 'all') params.set('category', newCategory);
    if (newPage > 1) params.set('page', String(newPage));
    router.push(`${base}/topics?${params}`, { scroll: false });
  }

  return (
    <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <Breadcrumb items={[
        { label: 'Home', href: '/dashboard' },
        { label: 'Coding Practice', href: '/coding-test' },
        { label: config.displayName, href: base },
        { label: 'All Topics' },
      ]} />
      <PracticeBanner title={`${config.displayName} – All Topics`}
        description={`Explore all ${config.displayName} topics, practice problems, and strengthen your coding skills.`}
        logo={config.logoSrc} compact />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
        <div className="min-w-0 flex-1">
          {languages.state.status === 'ready' && <ProgressStatsStrip stats={toLanguageStats(languages.state.data)} />}
          {languages.state.status === 'loading' && <StatsStripSkeleton />}
          {languages.state.status === 'error' && <PracticeDataMessage message={languages.state.message} retry={languages.retry} />}
        </div>
        <Link href={`/coding-test/problems?language=${config.slug}`} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-800">
          <Code2 size={17} aria-hidden="true" /> Start Practice
        </Link>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
        <section aria-label="Topics" className="min-w-0 space-y-3">
          <TopicFilterTabs categories={categories} active={category} labels={categoryLabels} counts={{}}
            onChange={(value) => navigate(sort, 1, value)} />
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">
              {categoryLabels[category]} Topics{data ? ` (${data.total})` : ''}
            </span>
            <SortControl options={sortOptions} active={sort} onChange={(value) => navigate(value)} />
          </div>
          {state.status === 'loading' && <TopicRowsSkeleton rows={8} />}
          {state.status === 'error' && <PracticeDataMessage message={state.message} retry={retry} />}
          {data && (data.topics.length ? (
            <ul className="space-y-2">
              {data.topics.map((topic) => {
                const segment = encodeURIComponent(topic.name);
                return (
                  <li key={topic.name}>
                    <TopicRow href={topicHref(config.slug, topic.name)} topic={{
                      slug: segment,
                      name: topic.name,
                      category: topic.category,
                      problemCount: topic.problem_count,
                      completionPct: topic.completion_pct,
                      status: statuses[topic.status],
                    }} />
                  </li>
                );
              })}
            </ul>
          ) : <PracticeDataMessage message="No topics were found." />)}
          {data && <PaginationBar page={page} totalPages={Math.ceil(data.total / pageSize)}
            onChange={(value) => navigate(sort, value)} />}
        </section>
        <aside aria-label="Topic progress and learning path" className="space-y-3">
          {summary && <TopicProgressPanel progress={{
            total: summary.total_topics,
            completed: summary.completed,
            inProgress: summary.in_progress,
            notStarted: summary.not_started,
          }} />}
          <LearningPathPanel language={config.displayName} hasPath={config.hasLearningPath} />
        </aside>
      </div>
    </main>
  );
}
