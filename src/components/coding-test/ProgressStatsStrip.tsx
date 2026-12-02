import { BarChart3, Code2, Flame, Target } from 'lucide-react';
import type { DashboardOverallStats, LanguageStats } from '@/modules/assessment-runner/coding/types';
import { normalizeScore } from '@/modules/assessment-runner/coding/ui';

export default function ProgressStatsStrip({ stats }: { stats: DashboardOverallStats | LanguageStats }) {
  const languageStats = 'topicCount' in stats ? stats : null;
  const overallStats = 'topics_covered' in stats ? stats : null;
  const completion = normalizeScore(languageStats?.completionPct);
  const streak = languageStats?.streak ?? overallStats?.streak_days ?? 0;
  const metrics = [
    languageStats
      ? { label: 'Problems', value: languageStats.totalProblems, icon: BarChart3 }
      : { label: 'Problems Solved', value: overallStats?.problems_solved, icon: Code2 },
    { label: languageStats ? 'Topics' : 'Topics Covered', value: languageStats?.topicCount ?? overallStats?.topics_covered, icon: Target },
    { label: 'Current Streak', value: `${streak} ${streak === 1 ? 'day' : 'days'}`, icon: Flame },
  ];

  return (
    <dl className="flex flex-wrap gap-y-3 divide-x divide-blue-100">
      {metrics.map(({ label, value, icon: Icon }) => (
        <div key={label} className="flex min-w-24 flex-1 flex-col items-center gap-1 px-2 text-center">
          <Icon size={21} aria-hidden="true" className={label === 'Current Streak' ? 'text-orange-600' : 'text-blue-700'} />
          <dt className="order-last text-xs text-slate-600">{label}</dt>
          <dd className="text-lg font-bold tabular-nums text-slate-950">{typeof value === 'number' ? value.toLocaleString('en-US') : value}</dd>
        </div>
      ))}
      {languageStats && (
        <div className="flex min-w-44 flex-1 items-center justify-center gap-3 px-3 text-slate-950">
          {completion !== null && (
            <div aria-label={`${completion}% complete`}
              style={{ background: `conic-gradient(#0052cc ${completion}%, #dbeafe 0)` }}
              className="grid size-14 shrink-0 place-items-center rounded-full p-1">
              <span className="grid size-full place-items-center rounded-full bg-white text-sm font-bold tabular-nums">{completion}%</span>
            </div>
          )}
          <div>
            <dt className="text-sm font-bold">Your Progress</dt>
            <dd className="text-xs text-slate-600">{languageStats.solvedCount.toLocaleString('en-US')} Problems Solved</dd>
          </div>
        </div>
      )}
    </dl>
  );
}
