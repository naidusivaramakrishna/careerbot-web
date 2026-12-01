import { CircleCheck, CircleDashed, Play } from 'lucide-react';
import type { ProblemStatus } from '@/modules/assessment-runner/coding/types';

const statuses = {
  solved: { label: 'Solved', icon: CircleCheck, color: 'bg-emerald-50 text-emerald-700' },
  attempted: { label: 'Attempted', icon: CircleDashed, color: 'bg-amber-50 text-amber-800' },
  not_started: { label: 'Not Started', icon: Play, color: 'bg-slate-100 text-slate-700' },
};

export default function StatusBadge({ status }: { status: ProblemStatus }) {
  const { label, icon: Icon, color } = statuses[status];

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>
      <Icon size={13} aria-hidden="true" />
      {label}
    </span>
  );
}
