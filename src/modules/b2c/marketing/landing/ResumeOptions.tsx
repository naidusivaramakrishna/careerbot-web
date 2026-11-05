import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import BuildResumeButton from './BuildResumeButton';

const options = [
  {
    icon: { src: '/assets/landing/icons/create-from-scratch.svg', width: 22, height: 27, offset: 'mt-[7px]' },
    title: 'Create a resume from scratch',
    description: 'Start with a blank resume and build it step by step.',
  },
  {
    icon: { src: '/assets/landing/icons/enhance-existing-resume.svg', width: 25, height: 25, offset: 'mt-[9px]' },
    title: 'Enhance an existing resume',
    description: 'Upload your resume to review its score and identify areas to improve.',
  },
];

const cardClass = 'flex min-h-[368px] flex-col overflow-hidden rounded-lg border';

// Same container as HeroSection and TrustStats. The two columns are proportional to it (measured from the
// Figma frame: copy 37.3% / card 29.4% / card 29.4% with a 1.9% gutter), so cards line up with the hero image edge.
export default function ResumeOptions({ onRequireLogin }: { onRequireLogin: (next: string) => void }) {
  return (
    <section aria-labelledby="resume-options-heading" className="bg-white">
      <div className="mx-auto max-w-[1536px] px-5 pb-16 sm:px-8 lg:pb-[84px] xl:px-[100px]">
        <div className="grid items-stretch gap-10 lg:grid-cols-[minmax(0,1fr)_29.4%_29.4%] lg:gap-x-[1.935%] lg:gap-y-0">
          <div className="self-center">
            <h2 id="resume-options-heading" className="text-[26px] font-bold leading-[1.4] text-black sm:text-[32px] lg:text-[34px]">
              Your Resume, Your Way
            </h2>
            <p className="mt-2.5 max-w-[445px] text-sm font-medium leading-[22px] text-gray-800">
              Start with a new resume or uploading an existing one to explore the tools that fits your needs.
            </p>

            <ul className="mt-[38px] flex flex-col gap-6">
              {options.map((option) => (
                <li key={option.title} className="flex items-start gap-[17px]">
                  <span className={`flex w-[22px] shrink-0 justify-center ${option.icon.offset}`}>
                    <Image src={option.icon.src} alt="" width={option.icon.width} height={option.icon.height} className="max-w-none" />
                  </span>
                  <div className="max-w-[365px]">
                    <h3 className="text-sm font-semibold leading-[22px] text-gray-900">{option.title}</h3>
                    <p className="text-sm font-medium leading-[22px] text-gray-800">{option.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <article className={`${cardClass} border-[#dfe6f3] bg-gradient-to-b from-[#e8eefa] to-[#f7f9fd]`}>
            <div className="px-[33px] pb-4 pt-5">
              <h3 className="text-[22px] font-bold leading-7 text-gray-900">Resume Builder</h3>
              <p className="mt-2 text-sm font-medium leading-[22px] text-gray-900">
                Create a professional resume step by step with guided editing.
              </p>
            </div>
            <div className="relative mt-auto h-[189px] shrink-0 overflow-hidden">
              <Image
                src="/assets/landing/images/resume-builder-templates.png"
                alt="Two resume templates side by side"
                width={1019}
                height={916}
                sizes="(min-width: 1024px) 22vw, 256px"
                className="absolute left-1/2 top-0 h-auto w-[256px] max-w-none -translate-x-1/2"
              />
            </div>
            <BuildResumeButton
              onRequireLogin={onRequireLogin}
              className="mx-[16.6px] mb-3.5 inline-flex h-[39px] shrink-0 items-center justify-center gap-1.5 rounded bg-[#2557a7] text-[15px] font-semibold text-white transition-colors hover:bg-[#1e4a94]"
            >
              Build from scratch
              <ArrowRight size={20} strokeWidth={1.6} aria-hidden="true" />
            </BuildResumeButton>
          </article>

          <article className={`${cardClass} border-[#e3e8f1] bg-white`}>
            <div className="px-[33px] pb-4 pt-5">
              <h3 className="text-[22px] font-bold leading-7 text-gray-900">Resume Enhancer</h3>
              <p className="mt-1.5 text-sm font-medium leading-[22px] text-gray-900">
                Upload your existing resume to review its score and get personalized improvement suggestions.
              </p>
            </div>
            <div className="relative mt-auto h-[175px] shrink-0 overflow-hidden">
              <Image
                src="/assets/landing/images/resume-enhancer-score.webp"
                alt="Uploaded resume next to an 86% resume score ring marked Good Match"
                width={1052}
                height={684}
                sizes="(min-width: 1024px) 19vw, 233px"
                className="absolute left-[14.5%] top-0 h-auto w-[233px] max-w-none"
              />
            </div>
            <Link
              href="/ats"
              className="mx-[16.6px] mb-3.5 inline-flex h-[39px] shrink-0 items-center justify-center gap-1.5 rounded bg-[#e4eaf5] text-[15px] font-semibold text-[#2557a7] transition-colors hover:bg-[#d8e1f1]"
            >
              Upload Resume
              <ArrowRight size={20} strokeWidth={1.6} aria-hidden="true" />
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}
