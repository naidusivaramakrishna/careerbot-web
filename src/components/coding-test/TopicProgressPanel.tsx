import type { TopicProgressSummary } from '@/modules/assessment-runner/coding/types';
import { normalizeScore } from '@/modules/assessment-runner/coding/ui';

export default function TopicProgressPanel({ progress }: { progress: TopicProgressSummary }) {
  const completion = progress.total > 0
    ? normalizeScore((progress.completed / progress.total) * 100) ?? 0
    : 0;
  const metrics = [
    { label: 'Completed', value: progress.completed, color: 'bg-blue-700' },
    { label: 'In Progress', value: progress.inProgress, color: 'bg-blue-400' },
    { label: 'Not Started', value: progress.notStarted, color: 'bg-blue-100' },
  ];

  return (
    <section className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
      <h2 className="font-bold text-slate-950">Your Topic Progress</h2>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <div style={{ background: `conic-gradient(#0052cc ${completion}%, #dbeafe 0)` }}
          className="grid size-20 shrink-0 place-items-center rounded-full p-1.5">
          <div className="grid size-full place-content-center rounded-full bg-white text-center">
            <strong className="text-lg tabular-nums text-slate-950">{completion}%</strong>
            <span className="text-xs text-slate-600">Complete</span>
          </div>
        </div>
        <div className="min-w-28 flex-1">
          <p className="text-sm font-semibold text-slate-950">{progress.completed} of {progress.total} Topics Completed</p>
          <dl className="mt-2 space-y-1 text-xs text-slate-700">
            {metrics.map(({ label, value, color }) => (
              <div key={label} className="flex items-center gap-2">
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-sm ${color}`} />
                <dt className="flex-1">{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
