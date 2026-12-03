import { PracticeRouteLoading } from '../../../_components/PracticeLoadingSkeleton';

export default function TopicQuestionsLoading() {
  return <PracticeRouteLoading topic={<TopicQuestionsSkeleton />} />;
}

function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className}`} aria-hidden />;
}

export function TopicQuestionsSkeleton() {
  return (
    <div className="bg-[#f8fbff]">
      <main className="mx-auto max-w-[1480px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5">
          <Bone className="h-3 w-16" />
          <Bone className="h-3 w-2" />
          <Bone className="h-3 w-24" />
          <Bone className="h-3 w-2" />
          <Bone className="h-3 w-28" />
          <Bone className="h-3 w-2" />
          <Bone className="h-3 w-32" />
        </div>

        {/* Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-700 to-indigo-700 p-6 shadow-md">
          <Bone className="h-7 w-56 bg-white/20" />
          <Bone className="mt-2 h-4 w-80 max-w-full bg-white/15" />
        </div>

        {/* Difficulty filter tabs */}
        <div className="flex gap-2">
          {['All', 'Easy', 'Medium', 'Hard'].map((d) => (
            <Bone key={d} className="h-8 w-16 rounded-full" />
          ))}
        </div>

        {/* Questions table */}
        <div className="overflow-x-auto rounded-xl border border-blue-100 bg-white shadow-sm">
          <div className="h-10 animate-pulse bg-blue-50" />
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex animate-pulse items-center gap-4 border-t border-slate-100 px-5 py-3.5">
              <Bone className="h-3 w-6 shrink-0" />
              <Bone className="h-3 flex-1" />
              <Bone className="h-5 w-14 rounded-full" />
              <Bone className="h-5 w-20 rounded-full" />
              <Bone className="h-7 w-16 rounded-lg" />
            </div>
          ))}
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between">
          <Bone className="h-4 w-32" />
          <div className="flex gap-2">
            <Bone className="h-8 w-8 rounded-lg" />
            <Bone className="h-8 w-8 rounded-lg" />
            <Bone className="h-8 w-8 rounded-lg" />
          </div>
        </div>
      </main>
    </div>
  );
}
