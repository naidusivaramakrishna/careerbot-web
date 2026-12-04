import type { ReactNode } from 'react';

type CtaFeature = {
  title: string;
  description: string;
  icon: ReactNode;
};

const features: CtaFeature[] = [
  {
    title: 'Build Skills',
    description: 'Grow your expertise',
    icon: <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2Z" /></svg>,
  },
  {
    title: 'Get Prepared',
    description: 'Ace your interviews',
    icon: <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="2" fill="currentColor" /><path d="M9 8V6a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="14" r="1.8" fill="white" /></svg>,
  },
  {
    title: 'Achieve Your Goals',
    description: 'Build the career you deserve',
    icon: <svg width="21" height="21" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3.5h12V5h3.5v2.5A5.5 5.5 0 0 1 16 13a4.5 4.5 0 0 1-2.5 1.4V16h2.8v2.5H7.7V16H10.5v-1.6A4.5 4.5 0 0 1 8 13 5.5 5.5 0 0 1 2.5 7.5V5H6V3.5Z" /></svg>,
  },
];

export default function HomeCTA({ onOpenSignup }: { onOpenSignup: () => void }) {
  return (
    <section id="final-cta" aria-labelledby="home-cta-heading" className="scroll-mt-20 bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="overflow-hidden rounded-[24px] border border-[#dce6f2] bg-white px-6 pt-14 text-center shadow-[0_8px_24px_-12px_rgba(18,46,92,.18)] sm:px-8 sm:pt-[76px]">
          <h2 id="home-cta-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">
            Your Next Career Move<br />Starts Here.
          </h2>
          <p className="mx-auto mt-[18px] max-w-[620px] text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">
            Take the next step towards your career goals with CareerBOT. Start building, learning and preparing today.
          </p>
          <button type="button" onClick={onOpenSignup} className="mt-[30px] inline-flex min-h-[52px] items-center justify-center rounded-[10px] border border-[#2557a7] bg-[#2557a7] px-[34px] py-4 text-[16.32px] font-bold leading-[1.2] text-white transition-colors hover:border-[#1b4486] hover:bg-[#1b4486] focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#2557a773]">
            Get Started Free
          </button>

          <div className="mx-auto mt-[52px] grid max-w-[900px] grid-cols-1 gap-4 border-t border-[#e7eef7] py-[26px] sm:grid-cols-3 sm:py-8">
            {features.map((feature) => (
              <div key={feature.title} className="flex items-center justify-center gap-[13px] text-left sm:justify-start">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#eef4fc] text-[#2557a7]">{feature.icon}</span>
                <div>
                  <b className="block text-[15.04px] leading-[1.3] text-[#0e2242]">{feature.title}</b>
                  <span className="text-[15.04px] leading-[1.4] text-[#6b7a8f]">{feature.description}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
