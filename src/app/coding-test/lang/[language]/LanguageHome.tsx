'use client';

import Link from 'next/link';
import { ArrowRight, BookOpen, Code2 } from 'lucide-react';
import Breadcrumb from '@/components/coding-test/Breadcrumb';
import ContinuePracticeCard from '@/components/coding-test/ContinuePracticeCard';
import ProgressStatsStrip from '@/components/coding-test/ProgressStatsStrip';
import PracticeBanner from '../../_components/PracticeBanner';
import PracticeDataMessage from '../../_components/PracticeDataMessage';
import { StatsStripSkeleton, TopicRowsSkeleton } from '../../_components/PracticeLoadingSkeleton';
import PracticePlaceholderLink from '../../_components/PracticePlaceholderLink';
import { CANONICAL_TOPIC_NAMES, topicHref } from '@/modules/assessment-runner/coding/languageConfig';
import type { LanguageConfig } from '@/modules/assessment-runner/coding/types';
import { toLanguageStats, useLanguageHome } from '@/modules/assessment-runner/coding/useLanguageHome';

export default function LanguageHome({ config }: { config: LanguageConfig }) {
  const { state, retry } = useLanguageHome(config.slug);
  const base = `/coding-test/lang/${config.slug}`;

  return (
    <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <Breadcrumb items={[
        { label: 'Home', href: '/dashboard' },
        { label: 'Coding Practice', href: '/coding-test' },
        { label: config.displayName },
      ]} />
      <PracticeBanner title={config.displayName} description={config.description} logo={config.logoSrc}>
        <Link href={`/coding-test/problems?language=${config.slug}`} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-800">
          <Code2 size={17} aria-hidden="true" /> Start Practice
        </Link>
        {config.hasLearningPath && (
          <PracticePlaceholderLink className="inline-flex items-center gap-2 rounded-lg border border-blue-500 bg-white px-3.5 py-2 text-sm font-semibold text-slate-950">
            <BookOpen size={16} className="text-blue-700" aria-hidden="true" /> View Learning Path
          </PracticePlaceholderLink>
        )}
      </PracticeBanner>

      {state.status === 'loading' && <StatsStripSkeleton />}
      {state.status === 'error' && <PracticeDataMessage message={state.message} retry={retry} />}
      {state.status === 'ready' && (
        <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
          <ProgressStatsStrip stats={toLanguageStats(state.data)} />
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section aria-labelledby="practice-by-topic">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="practice-by-topic" className="text-xl font-bold text-slate-950">Practice by Topic</h2>
            <Link href={`${base}/topics`} className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:underline">
              View All Topics <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
          {state.status === 'loading' && <TopicRowsSkeleton rows={6} />}
          {state.status === 'ready' && (
            state.data.top_topics.length ? (
              <ul className="divide-y divide-slate-100">
                {state.data.top_topics.slice(0, 6).map((topic) => {
                  return (
                    <li key={topic.name}>
                      <Link
                        href={topicHref(config.slug, topic.name)}
                        aria-label={topic.name}
                        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 transition hover:bg-slate-50"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 text-sm font-bold">
                          {topic.name[0]}
                        </span>
                        <span className="flex-1 text-sm font-semibold text-slate-800">{topic.name}</span>
                        <span className="text-xs text-slate-400">{topic.problem_count} problems</span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <PracticeDataMessage message="No topics are available for this language yet." />
          )}
        </section>
        {state.status === 'ready' && state.data.continue_practice.length > 0 && (
          <section aria-labelledby="continue-practice">
            <h2 id="continue-practice" className="mb-3 text-xl font-bold text-slate-950">Continue Practice</h2>
            <ul className="space-y-2">
              {state.data.continue_practice.slice(0, 5).map((problem) => (
                <li key={problem.slug}>
                  <ContinuePracticeCard problem={problem}
                    href={CANONICAL_TOPIC_NAMES.has(problem.tag)
                      ? `${base}/${encodeURIComponent(problem.tag)}/${encodeURIComponent(problem.slug)}`
                      // a legacy tag has no topic route: its problems open in the legacy workspace (languageConfig.ts)
                      : `/coding-test/${encodeURIComponent(problem.slug)}?language=${config.slug}`}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
