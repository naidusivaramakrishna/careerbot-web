import { PracticeRouteLoading } from './_components/PracticeLoadingSkeleton';
import { LanguageHomeSkeleton } from './lang/[language]/loading';
import { TopicQuestionsSkeleton } from './lang/[language]/[topic]/loading';

// This boundary covers every /coding-test/* route and sits outside the dashboard chrome (the hub page and lang/layout.tsx mount
// it), so a skeleton keeps the chrome's content offset: it is where that page's content will be once the chrome is back.
export default function CodingPracticeLoading() {
  return (
    <PracticeRouteLoading chromeOffset hub={<HubSkeleton />} language={<LanguageHomeSkeleton />} topic={<TopicQuestionsSkeleton />} />
  );
}

function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} aria-hidden />;
}

function HubSkeleton() {
  return (
    <div className="bg-[#f8fbff]">
      <main className="mx-auto max-w-[1480px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {/* Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-6 shadow-md">
          <Bone className="h-7 w-56 bg-white/20" />
          <Bone className="mt-2 h-4 w-96 max-w-full bg-white/15" />
          <div className="mt-4 flex gap-3">
            <Bone className="h-9 w-36 bg-white/20" />
            <Bone className="h-9 w-32 bg-white/15" />
          </div>
        </div>

        {/* Language cards */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <Bone className="h-6 w-64" />
            <Bone className="h-4 w-28" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-xl border border-blue-100 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <Bone className="size-10 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Bone className="h-5 w-20" />
                    <Bone className="h-3 w-28" />
                  </div>
                </div>
                <Bone className="mt-4 h-3 w-full" />
                <Bone className="mt-1.5 h-3 w-4/5" />
                <Bone className="mt-4 h-9 w-full rounded-lg" />
              </div>
            ))}
          </div>
        </section>

        {/* Progress + Quick Access */}
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
            <Bone className="mb-4 h-6 w-44" />
            <div className="flex flex-wrap gap-y-3 divide-x divide-blue-100">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex min-w-24 flex-1 flex-col items-center gap-2 px-2">
                  <Bone className="size-6 rounded-full" />
                  <Bone className="h-5 w-10" />
                  <Bone className="h-3 w-16" />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
            <Bone className="mb-3 h-6 w-32" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Bone key={i} className="h-20 rounded-lg" />
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
