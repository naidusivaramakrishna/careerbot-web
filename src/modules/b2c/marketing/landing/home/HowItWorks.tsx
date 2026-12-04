'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { isAuthenticated } from '@/modules/foundation/auth/doors/isAuthenticated';

function Connector() {
  return <div aria-hidden="true" className="flex w-11 shrink-0 items-center justify-center max-[760px]:h-[30px] max-[760px]:w-full"><svg className="max-[760px]:rotate-90" width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M5 12h14M12 5l7 7-7 7" stroke="#2557A7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></div>;
}

function StepIcon({ number, children }: { number: string; children: ReactNode }) {
  return <div className="relative mb-[18px] grid h-[58px] w-[58px] shrink-0 place-items-center rounded-[14px] bg-[#eff6ff]"><span aria-hidden="true">{children}</span><span className="absolute -right-[9px] -top-[9px] grid h-[23px] min-w-[23px] place-items-center rounded-full border-2 border-white bg-[#2557a7] px-[5px] text-[10.5px] font-bold leading-none text-white">{number}</span></div>;
}

function StepCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <article className="flex flex-col items-center rounded-2xl border border-[#dce6f2] bg-white px-[26px] pb-7 pt-[30px] text-center shadow-[0_4px_14px_-8px_rgba(18,46,92,.12)]"><>{children}</><h3 className="mb-[9px] text-[18.08px] font-extrabold leading-[1.35] text-[#0e2242]">{title}</h3><p className="text-[15.04px] leading-[1.5] text-[#3d4b5f]">{description}</p></article>;
}

export default function HowItWorks({ onRequireLogin }: { onRequireLogin: (next: string) => void }) {
  const router = useRouter();
  const [checkingLogin, setCheckingLogin] = useState(false);

  const startJourney = async () => {
    if (checkingLogin) return;
    setCheckingLogin(true);
    try {
      if (await isAuthenticated({ skipAuthRedirect: true })) router.push('/dashboard');
      else onRequireLogin('/dashboard');
    } finally {
      setCheckingLogin(false);
    }
  };

  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-20 bg-white px-5 py-16 sm:px-6 lg:py-[88px]">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto mb-9 max-w-[700px] text-center">
          <h2 id="how-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Your Career Journey, Made Simple</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Get started with CareerBOT in three simple steps.</p>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-stretch gap-[18px] max-[760px]:grid-cols-1 max-[760px]:gap-4">
          <StepCard title="Choose Your Tool" description="Select the right tool for your career goal.">
            <StepIcon number="01"><svg width="26" height="26" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="7" height="7" rx="1.5" stroke="#2557A7" strokeWidth="1.9" /><rect x="14" y="3" width="7" height="7" rx="1.5" stroke="#2557A7" strokeWidth="1.9" /><rect x="14" y="14" width="7" height="7" rx="1.5" stroke="#2557A7" strokeWidth="1.9" /><rect x="3" y="14" width="7" height="7" rx="1.5" stroke="#2557A7" strokeWidth="1.9" /></svg></StepIcon>
          </StepCard>
          <Connector />
          <StepCard title="Build &amp; Practice" description="Create your resume, improve skills and practice.">
            <StepIcon number="02"><svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" stroke="#2557A7" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /><path d="m15 5 4 4" stroke="#2557A7" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg></StepIcon>
          </StepCard>
          <Connector />
          <StepCard title="Move Forward" description="Prepare confidently for your next career step.">
            <StepIcon number="03"><svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="m22 7-8.5 8.5-5-5L2 17M16 7h6v6" stroke="#2557A7" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg></StepIcon>
          </StepCard>
        </div>
        <div className="mt-[46px] text-center">
          <button type="button" onClick={startJourney} disabled={checkingLogin} className="inline-flex min-h-[52px] items-center justify-center rounded-[10px] border border-[#2557a7] bg-[#2557a7] px-7 py-[15px] text-base font-bold leading-[1.2] text-white transition-colors hover:border-[#1b4486] hover:bg-[#1b4486] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[1px] focus-visible:outline-[#7d9fd5] disabled:cursor-wait disabled:opacity-70">
            {checkingLogin ? 'Checking...' : 'Start Your Journey'}
          </button>
        </div>
      </div>
    </section>
  );
}
