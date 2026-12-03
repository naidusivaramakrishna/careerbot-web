import { PracticeRouteLoading } from '../../_components/PracticeLoadingSkeleton';
import { TopicQuestionsSkeleton } from './[topic]/loading';

export default function LanguageHomeLoading() {
  return <PracticeRouteLoading language={<LanguageHomeSkeleton />} topic={<TopicQuestionsSkeleton />} />;
}

function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} aria-hidden />;
}

export function LanguageHomeSkeleton() {
  return (
    <div className="bg-[#f8fbff]">
      <main className="mx-auto max-w-[1480px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5">
          <Bone className="h-3 w-16" />
          <Bone className="h-3 w-2" />
          <Bone className="h-3 w-28" />
          <Bone className="h-3 w-2" />
          <Bone className="h-3 w-20" />
        </div>

        {/* Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-6 shadow-md">
          <div className="flex items-center gap-3">
            <Bone className="size-12 shrink-0 rounded-full bg-white/20" />
            <div className="space-y-1.5">
              <Bone className="h-7 w-32 bg-white/20" />
              <Bone className="h-4 w-72 max-w-full bg-white/15" />
            </div>
          </div>
        </div>

        {/* Stats strip */}
        <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
          <Bone className="mb-3 h-5 w-36" />
          <div className="flex flex-wrap gap-y-3 divide-x divide-blue-100">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex min-w-24 flex-1 flex-col items-center gap-2 px-2">
                <Bone className="size-5 rounded-full" />
                <Bone className="h-5 w-10" />
                <Bone className="h-3 w-16" />
              </div>
            ))}
          </div>
        </div>

        {/* Topic rows */}
        <section>
          <Bone className="mb-3 h-6 w-40" />
          <ul className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <li key={i} className="flex animate-pulse items-center gap-4 rounded-xl border border-blue-100 bg-white px-5 py-4 shadow-sm">
                <Bone className="size-9 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <Bone className="h-4 w-40" />
                  <Bone className="h-3 w-24" />
                </div>
                <Bone className="h-5 w-16 rounded-full" />
                <Bone className="h-5 w-12" />
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
