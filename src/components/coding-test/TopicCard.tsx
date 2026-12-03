import Link from 'next/link';
import { ArrowRight, Code2 } from 'lucide-react';
import type { TopicConfig } from '@/modules/assessment-runner/coding/types';

export default function TopicCard({ topic, href }: { topic: Pick<TopicConfig, 'displayName'>; href: string }) {
  return (
    <Link href={href} className="flex min-w-0 items-center gap-3 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm font-semibold text-slate-950 hover:border-blue-400 hover:bg-blue-50">
      <span className="rounded-md bg-blue-100 p-1.5 text-blue-700"><Code2 size={16} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1 break-words">{topic.displayName}</span>
      <ArrowRight size={15} className="shrink-0 text-blue-700" aria-hidden="true" />
    </Link>
  );
}
