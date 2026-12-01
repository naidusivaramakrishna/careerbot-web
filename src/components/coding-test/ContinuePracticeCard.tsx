import Link from 'next/link';
import { Play } from 'lucide-react';
import type { RecentProblem } from '@/modules/assessment-runner/coding/types';
import DifficultyBadge from './DifficultyBadge';

export default function ContinuePracticeCard({ problem, href }: { problem: RecentProblem; href: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-100 bg-white p-3">
      <span className="rounded-full bg-blue-100 p-2 text-blue-700"><Play size={16} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold text-slate-950">{problem.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span>{problem.tag}</span>
          <DifficultyBadge difficulty={problem.difficulty} />
        </div>
      </div>
      <Link href={href} aria-label={`Continue ${problem.title}`}
        className="rounded-md border border-blue-500 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-700 hover:text-white">
        Continue
      </Link>
    </div>
  );
}
