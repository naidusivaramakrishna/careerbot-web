import { Briefcase, Crown, FileUp, GraduationCap, Repeat, ScanSearch, Send } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const steps: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: FileUp,
    title: 'Upload or build your resume',
    description: 'Start from scratch with a template or upload the resume you already have.',
  },
  {
    icon: ScanSearch,
    title: 'Scan and tailor for each job',
    description: 'Paste a job description, see your match score and fix what is missing.',
  },
  {
    icon: Send,
    title: 'Practice, apply and track',
    description: 'Generate a cover letter, rehearse the interview and apply with confidence.',
  },
];

const segments: { icon: LucideIcon; title: string; description: string }[] = [
  { icon: GraduationCap, title: 'Freshers & Students', description: 'No experience? Build a standout resume and practice for campus tests and interviews.' },
  { icon: Briefcase, title: 'Experienced Professionals', description: 'Highlight your impact, tailor your resume in seconds and find better-fit roles.' },
  { icon: Repeat, title: 'Career Switchers', description: 'Rewrite your experience for a new role and get ready for a different interview.' },
  { icon: Crown, title: 'Senior & Executive', description: 'Present leadership and results with a polished resume and a sharp cover letter.' },
];

export default function HowItWorks() {
  return (
    <>
      <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-20 bg-[#f5f8fd]">
        <div className="mx-auto max-w-[1536px] px-5 py-14 sm:px-8 lg:py-[84px] xl:px-[100px]">
          <div className="mx-auto max-w-[680px] text-center">
            <h2 id="how-heading" className="text-[26px] font-bold leading-[1.3] text-black sm:text-[32px] lg:text-[34px]">
              Get hired in 3 simple steps
            </h2>
            <p className="mt-3 text-sm font-medium leading-[22px] text-gray-700">
              A clear path from a first draft to an accepted offer.
            </p>
          </div>

          <div className="relative mt-12">
            <span aria-hidden="true" className="absolute left-[16.5%] right-[16.5%] top-9 hidden border-t-2 border-dashed border-[#c5d5ec] md:block" />
            <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step, i) => (
                <li key={step.title} className="flex flex-col items-center text-center">
                  <span className="relative flex h-[72px] w-[72px] items-center justify-center rounded-full bg-white text-[#2557a7] shadow-[0_10px_28px_rgba(37,87,167,0.16)] ring-1 ring-[#dbe5f4]">
                    <step.icon size={28} strokeWidth={1.7} aria-hidden="true" />
                    <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#2557a7] text-xs font-bold text-white">
                      {i + 1}
                    </span>
                  </span>
                  <h3 className="mt-5 text-[18px] font-bold leading-6 text-gray-900">{step.title}</h3>
                  <p className="mt-2 max-w-[290px] text-sm font-medium leading-[22px] text-gray-700">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section aria-labelledby="segments-heading" className="bg-white">
        <div className="mx-auto max-w-[1536px] px-5 py-14 sm:px-8 lg:py-[84px] xl:px-[100px]">
          <div className="mx-auto max-w-[680px] text-center">
            <h2 id="segments-heading" className="text-[26px] font-bold leading-[1.3] text-black sm:text-[32px] lg:text-[34px]">
              Built for every stage of your career
            </h2>
          </div>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {segments.map((segment) => (
              <li key={segment.title} className="rounded-lg border border-[#e3e8f1] bg-white p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#eef4fc] text-[#2557a7]">
                  <segment.icon size={24} strokeWidth={1.7} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-[18px] font-bold leading-6 text-gray-900">{segment.title}</h3>
                {/* Left-aligned: these four columns are too narrow for justified text without wide gaps. */}
                <p className="mt-1.5 text-sm font-medium leading-[22px] text-gray-700">{segment.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
