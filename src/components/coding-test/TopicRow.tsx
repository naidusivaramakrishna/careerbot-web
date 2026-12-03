import Link from 'next/link';
import { ArrowRight, Code2 } from 'lucide-react';
import type { Topic } from '@/modules/assessment-runner/coding/types';
import { normalizeScore } from '@/modules/assessment-runner/coding/ui';

export default function TopicRow({ topic, href }: { topic: Topic; href: string }) {
  const completion = normalizeScore(topic.completionPct) ?? 0;

  return (
    <Link href={href} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm hover:border-blue-400 hover:bg-blue-50 md:grid-cols-[minmax(0,1.3fr)_auto_minmax(5rem,1fr)_auto]">
      <span className="flex min-w-0 items-center gap-2 font-semibold text-slate-950">
        <Code2 size={17} className="shrink-0 text-blue-700" aria-hidden="true" />
        <span className="min-w-0 break-words">{topic.name}</span>
      </span>
      <span className="whitespace-nowrap text-xs text-slate-600">{topic.problemCount} Problems</span>
      <span className="flex items-center gap-2">
        <progress aria-label={`${topic.name} completion`} value={completion} max={100}
          className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-blue-100 [&::-webkit-progress-bar]:bg-blue-100 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-blue-600 [&::-moz-progress-bar]:bg-blue-600" />
        <span className="min-w-9 text-right text-xs font-semibold tabular-nums">{completion}%</span>
      </span>
      <ArrowRight size={15} className="justify-self-end text-blue-700" aria-hidden="true" />
    </Link>
  );
}
