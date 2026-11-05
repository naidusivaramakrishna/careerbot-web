import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { HeroCodeCard, HeroInterviewCard, HeroJobCard, HeroScoreCard } from './mockups';

const stats = [
  { value: '10K+', label: 'Resumes created' },
  { value: '8K+', label: 'Job seekers' },
  { value: '90%', label: 'ATS readability' },
];

// Same container as the rest of the pre-login pages. The right side is a staggered collage of product cards (resume
// score, mock interview, coding practice, job match), one per area of the platform.
export default function HomeHero({ onOpenSignup }: { onOpenSignup: () => void }) {
  return (
    <section className="overflow-x-clip bg-white">
      <div className="mx-auto grid max-w-[1536px] items-center gap-12 px-5 pb-14 pt-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10 lg:pb-[84px] lg:pt-[64px] xl:px-[100px]">
        <div className="relative z-10">
          <p className="mb-5 flex items-center gap-3 text-base font-medium text-gray-900">
            <Sparkles size={26} className="shrink-0 fill-[#2557a7] text-[#2557a7]" aria-hidden="true" />
            AI - Powered career platform
          </p>

          <h1 className="max-w-[9.5em] text-[36px] font-bold leading-[1.1] text-black sm:text-[44px] xl:text-[50px]">
            Everything you need to land your next job
          </h1>

          <p className="mt-6 max-w-[470px] text-justify text-lg font-normal leading-[26px] text-gray-900">
            Build an ATS-friendly resume, practice interviews and mock tests, sharpen your coding, write cover letters and
            find matching jobs - all in one place.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenSignup}
              className="inline-flex h-12 items-center justify-center rounded-lg bg-[#2557a7] px-8 text-lg font-semibold text-white transition-colors hover:bg-[#1e4a94]"
            >
              Get Started Free
            </button>
            <Link
              href="#tools"
              className="inline-flex h-12 items-center justify-center rounded-lg bg-[#e4eaf5] px-8 text-lg font-semibold text-[#2557a7] transition-colors hover:bg-[#d8e1f1]"
            >
              Explore Tools
            </Link>
          </div>

          <dl className="mt-10 grid grid-cols-3 gap-x-5 gap-y-4 sm:flex sm:gap-x-10">
            {stats.map((s) => (
              <div key={s.label}>
                <dd className="text-[28px] font-semibold leading-tight text-[#2557a7]">{s.value}</dd>
                <dt className="text-[13px] font-medium text-gray-700">{s.label}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs font-medium text-gray-500">Figures shown are illustrative.</p>
        </div>

        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute inset-x-[-6%] inset-y-[-8%] rounded-[40px] bg-[radial-gradient(circle_at_50%_45%,#e6effb_0%,#f4f8fe_55%,transparent_75%)]"
          />
          <div className="relative mx-auto grid max-w-[640px] grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-4">
              <HeroScoreCard />
              <HeroCodeCard />
            </div>
            <div className="flex flex-col gap-4 sm:mt-10">
              <HeroInterviewCard />
              <HeroJobCard />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
