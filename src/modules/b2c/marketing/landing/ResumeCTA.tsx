import Image from 'next/image';
import BuildResumeButton from './BuildResumeButton';

interface ResumeCTAProps {
  onRequireLogin: (next: string) => void;
}

// Same container as the other redesigned sections. The artwork is anchored to the card's inside bottom-right corner
// and is 43.2% of its width (measured from the Figma frame); the copy sits on the left.
export default function ResumeCTA({ onRequireLogin }: ResumeCTAProps) {
  return (
    <section aria-labelledby="resume-cta-heading" className="bg-white">
      <div className="mx-auto max-w-[1536px] px-5 py-12 sm:px-8 lg:pb-[68px] lg:pt-[59px] xl:px-[70px]">
        <div className="relative overflow-hidden rounded-xl border-2 border-[#e4ecf8] bg-white lg:min-h-[318px]">
          <div className="px-6 pt-10 sm:px-8 lg:pb-8 lg:pt-14">
            <div className="lg:max-w-[540px]">
              <h2 id="resume-cta-heading" className="text-[26px] font-bold leading-[1.25] text-black sm:text-[30px] xl:text-[34px]">
                Build a stronger resume and unlock better opportunities
              </h2>
              <p className="mt-[19px] text-sm font-medium leading-[22px] text-gray-800">
                Create a new resume or enhance your existing one with AI-powered tools and take a step close to your dream job.
              </p>
              <BuildResumeButton
                onRequireLogin={onRequireLogin}
                className="mt-[26px] inline-flex h-[39px] items-center justify-center rounded bg-[#2557a7] px-[17px] text-base font-semibold text-white transition-colors hover:bg-[#1e4a94]"
              >
                Build Your Resume
              </BuildResumeButton>
            </div>
          </div>

          <Image
            src="/assets/landing/images/final-cta.webp"
            alt="Sample resumes beside a smiling job seeker thinking about her next role"
            width={1200}
            height={623}
            sizes="(min-width: 1024px) 43vw, 80vw"
            className="mt-8 ml-auto block h-auto w-[85%] max-w-[440px] lg:absolute lg:bottom-0 lg:right-0 lg:mt-0 lg:w-[43.2%] lg:max-w-none"
          />
        </div>
      </div>
    </section>
  );
}
