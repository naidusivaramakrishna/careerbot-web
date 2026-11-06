import Image from 'next/image';
import BuildResumeButton from './BuildResumeButton';

function SparkleIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M12 4c.6 5.6 2.4 8.1 8 9-5.6.9-7.4 3.4-8 9-.6-5.6-2.4-8.1-8-9 5.6-.9 7.4-3.4 8-9Z"
        fill="#2557a7"
      />
      <path d="M21.5 2c.3 2.6 1.1 3.7 3.7 4.2-2.6.4-3.4 1.6-3.7 4.2-.3-2.6-1.1-3.8-3.7-4.2 2.6-.5 3.4-1.6 3.7-4.2Z" fill="#2557a7" />
    </svg>
  );
}

export default function HeroSection({ onRequireLogin }: { onRequireLogin: (next: string) => void }) {
  return (
    <section className="overflow-x-clip bg-white">
      <div className="mx-auto grid max-w-[1536px] items-center gap-10 px-5 pb-14 pt-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8 lg:pb-[80px] lg:pt-[72px] xl:px-[100px]">
        <div className="relative z-10">
          <p className="mb-5 flex items-center gap-3 text-base font-medium text-gray-900">
            <SparkleIcon />
            AI - Powered resume builder
          </p>

          <h1 className="max-w-[8em] text-[36px] font-bold leading-[1.1] text-black sm:text-[44px] xl:text-[50px]">
            Build a resume that gets you noticed
          </h1>

          <p className="mt-6 max-w-[430px] text-justify text-lg font-normal leading-[26px] text-gray-900">
            Create a professional, ATS-friendly resume with guided editing, AI-powered writing suggestions, and easy
            customization - all in one place.
          </p>

          <BuildResumeButton
            onRequireLogin={onRequireLogin}
            className="mt-8 inline-flex h-12 items-center justify-center rounded-lg bg-[#2557a7] px-8 text-lg font-semibold text-white transition-colors hover:bg-[#1e4a94]"
          >
            Build Your Resume
          </BuildResumeButton>
        </div>

        <div className="relative lg:pt-2">
          {/* next.config.ts serves images unoptimized, so this file is what loads first: a 1920px webp (~150 KB) covers
              the ~1000px slot at 2x. */}
          <Image
            src="/assets/landing/images/hero-resume-dashboard.webp"
            alt="CareerBOT resume editor with resume score, AI writing assistant and design mode panels"
            width={1920}
            height={1206}
            priority
            sizes="(min-width: 1024px) 58vw, 100vw"
            className="h-auto w-full max-w-none lg:-ml-[45px] lg:w-[calc(100%+87px)]"
          />
        </div>
      </div>
    </section>
  );
}
