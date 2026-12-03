import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, BarChart3 } from 'lucide-react';
import type { LanguageConfig } from '@/modules/assessment-runner/coding/types';

export default function LanguageCard({
  config,
  problemCount,
}: {
  config: LanguageConfig;
  problemCount: number | null;
}) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-blue-100 bg-white p-4 shadow-sm transition-colors hover:border-blue-400 hover:bg-blue-50">
      <Image src={config.logoSrc} alt="" width={48} height={48} className="mx-auto h-12 w-12 object-contain" />
      <h3 className="mt-2 text-center text-xl font-bold text-slate-950">{config.displayName}</h3>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        {problemCount !== null && (
          <span className="inline-flex items-center gap-1 text-slate-700">
            <BarChart3 size={15} className="text-blue-600" aria-hidden="true" />
            {problemCount.toLocaleString('en-US')} Problems
          </span>
        )}
        {problemCount !== null && problemCount > 0 ? (
          <Link
            href={`/coding-test/lang/${config.slug}`}
            aria-label={`Practice ${config.displayName}`}
            className="inline-flex items-center gap-1 rounded-md border border-blue-500 px-2.5 py-1.5 text-blue-700 hover:bg-blue-700 hover:text-white"
          >
            Practice <ArrowRight size={13} aria-hidden="true" />
          </Link>
        ) : problemCount === 0 ? (
          <span className="text-slate-500">Coming Soon</span>
        ) : (
          <span className="text-slate-500">Count unavailable</span>
        )}
      </div>
    </article>
  );
}
