'use client';

import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { usePathname } from 'next/navigation';

/**
 * A loading.tsx is the fallback for its own page AND every route below it, and which one Next shows depends on the
 * navigation (the shared segment's when nothing is prefetched, else the first one in the new part of the tree). So every
 * Coding Practice loading.tsx renders this: it shows the skeleton of the page being opened (usePathname is already that
 * page), and a plain spinner for a page that has no skeleton (problems, history, playground, the editor, a problem).
 * `chromeOffset`: this boundary is outside the dashboard chrome (header + sidebar are not drawn while it shows), so a skeleton of
 * a page that has the chrome keeps the chrome's content offset; the spinner of a full-viewport page does not.
 */
export function PracticeRouteLoading({ hub, language, topic, chromeOffset = false }: {
  hub?: ReactNode;
  language?: ReactNode;
  topic?: ReactNode;
  chromeOffset?: boolean;
}) {
  const parts = (usePathname() ?? '').split('/').filter(Boolean);
  if (parts[0] !== 'coding-test') return null;
  const page =
    parts.length === 1 ? 'hub'
    : parts[1] !== 'lang' ? null
    : parts.length === 3 ? 'language'
    : parts.length === 4 ? (parts[3] === 'topics' ? 'topics' : 'topic')
    : null;
  const skeletons = { hub, language, topic, topics: <TopicsPageSkeleton /> };
  const labels = { hub: 'Loading Coding Practice…', language: 'Loading language…', topic: 'Loading questions…', topics: 'Loading topics…' };
  const skeleton = page && skeletons[page];
  const label = page && skeleton ? labels[page] : 'Loading…';
  if (skeleton && chromeOffset) {
    return (
      <div className="pt-14" style={{ marginLeft: 'var(--sidebar-width, 56px)' }}>
        <div role="status" aria-busy="true" aria-label={label}>{skeleton}</div>
      </div>
    );
  }
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      {skeleton ?? (
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 size={32} className="animate-spin text-blue-700" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

/** All Topics page skeleton: banner, stats strip and topic rows. */
function TopicsPageSkeleton() {
  return (
    <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6 lg:px-8">
      <SkeletonBlock className="h-28 rounded-xl" />
      {/* one status for the page (PracticeRouteLoading's): the parts' own statuses are hidden */}
      <div aria-hidden="true" className="space-y-4">
        <StatsStripSkeleton />
        <TopicRowsSkeleton rows={8} />
      </div>
    </main>
  );
}

function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} aria-hidden />;
}

/** Four-column stats strip skeleton — matches ProgressStatsStrip height. */
export function StatsStripSkeleton() {
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      role="status"
      aria-label="Loading statistics…"
    >
      {[0, 1, 2, 3].map((i) => <SkeletonBlock key={i} className="h-14" />)}
    </div>
  );
}

/** Stacked card skeletons — matches TopicCard / TopicRow height. */
export function TopicRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul
      className="space-y-2"
      role="status"
      aria-label="Loading topics…"
    >
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i}>
          <SkeletonBlock className="h-16 rounded-xl" />
        </li>
      ))}
    </ul>
  );
}

/** Two-panel workspace skeleton — mirrors the problem statement + editor layout. */
export function WorkspaceSkeleton() {
  return (
    <div
      className="flex overflow-hidden"
      style={{ height: 'calc(100vh - 56px)' }}
      role="status"
      aria-label="Loading problem…"
    >
      {/* Left: problem statement */}
      <div className="w-2/5 shrink-0 overflow-hidden border-r border-slate-200 bg-white p-6">
        <div className="flex items-center gap-1.5">
          <SkeletonBlock className="h-3 w-10" />
          <SkeletonBlock className="h-3 w-2" />
          <SkeletonBlock className="h-3 w-16" />
          <SkeletonBlock className="h-3 w-2" />
          <SkeletonBlock className="h-3 w-20" />
          <SkeletonBlock className="h-3 w-2" />
          <SkeletonBlock className="h-3 w-24" />
          <SkeletonBlock className="h-3 w-2" />
          <SkeletonBlock className="h-3 w-28" />
        </div>
        <div className="mt-5 flex items-start gap-3">
          <SkeletonBlock className="h-7 flex-1" />
          <SkeletonBlock className="h-5 w-14 shrink-0 rounded-full" />
        </div>
        <SkeletonBlock className="mt-2 h-3 w-20" />
        <div className="mt-5 space-y-2.5">
          <SkeletonBlock className="h-3 w-full" />
          <SkeletonBlock className="h-3 w-full" />
          <SkeletonBlock className="h-3 w-4/5" />
          <SkeletonBlock className="h-3 w-full" />
          <SkeletonBlock className="h-3 w-3/4" />
        </div>
        <SkeletonBlock className="mt-6 h-20" />
      </div>

      {/* Right: editor */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-700 bg-[#252526] px-4 py-2">
          <div className="h-5 w-14 animate-pulse rounded bg-slate-600" aria-hidden />
          <div className="ml-auto flex items-center gap-2">
            <div className="h-6 w-14 animate-pulse rounded-md bg-slate-600" aria-hidden />
            <div className="h-6 w-14 animate-pulse rounded-md bg-slate-600" aria-hidden />
            <div className="h-6 w-7 animate-pulse rounded-md bg-slate-600" aria-hidden />
            <div className="h-6 w-16 animate-pulse rounded-md bg-slate-600" aria-hidden />
            <div className="h-6 w-16 animate-pulse rounded-md bg-indigo-900/60" aria-hidden />
          </div>
        </div>
        <div className="h-1/2 bg-[#1e1e1e]" aria-hidden />
        <div className="flex shrink-0 border-t border-slate-700 bg-[#252526] px-1 py-1">
          <div className="h-6 w-24 animate-pulse rounded-sm bg-slate-700/60" aria-hidden />
          <div className="ml-1 h-6 w-20 animate-pulse rounded-sm bg-slate-700/40" aria-hidden />
        </div>
        <div className="flex-1 bg-white" aria-hidden />
      </div>
    </div>
  );
}

/** Questions table skeleton — matches the loaded table structure. */
export function QuestionsTableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div
      className="overflow-x-auto rounded-xl border border-blue-100 bg-white shadow-sm"
      role="status"
      aria-label="Loading questions…"
    >
      <div className="h-9 animate-pulse bg-blue-50" />
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex animate-pulse items-center gap-3 border-t border-slate-100 px-4 py-3"
        >
          <SkeletonBlock className="h-3 w-6" />
          <SkeletonBlock className="h-3 flex-1" />
          <SkeletonBlock className="h-5 w-14" />
          <SkeletonBlock className="h-5 w-20" />
          <SkeletonBlock className="h-5 w-16" />
        </div>
      ))}
    </div>
  );
}
