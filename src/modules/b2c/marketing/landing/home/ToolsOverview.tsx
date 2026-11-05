import Image from 'next/image';
import { ArrowRight } from 'lucide-react';

// One card per header menu, in the same order. Each links down to its section on this page.
const tools = [
  {
    href: '#resume-tools',
    icon: 'resume-builder',
    title: 'Resume Tools',
    description: 'Build, enhance and ATS-scan your resume with AI suggestions and professional templates.',
  },
  {
    href: '#mock-interview',
    icon: 'technical-round',
    title: 'Mock Interview',
    description: 'Practice technical, managerial and HR rounds and get instant AI feedback.',
  },
  {
    href: '#mock-test',
    icon: 'aptitude',
    title: 'Mock Test',
    description: 'Timed arithmetic, aptitude, reasoning, communication and technical tests.',
  },
  {
    href: '#coding-practice',
    icon: 'technical-coding',
    title: 'Coding Practice',
    description: 'Solve problems in Python, Java, C and C++ and run them against test cases.',
  },
  {
    href: '#cover-letter',
    icon: 'ai-cover-letter',
    title: 'Cover Letter',
    description: 'Generate a personalized, job-specific cover letter in seconds.',
  },
  {
    href: '#jobs',
    icon: 'job-search',
    title: 'Jobs',
    description: 'Search the latest openings and get matches based on your profile and skills.',
  },
];

export default function ToolsOverview() {
  return (
    <section id="tools" aria-labelledby="tools-heading" className="scroll-mt-20 bg-[#f5f8fd]">
      <div className="mx-auto max-w-[1536px] px-5 py-14 sm:px-8 lg:py-[84px] xl:px-[100px]">
        <div className="mx-auto max-w-[720px] text-center">
          <h2 id="tools-heading" className="text-[26px] font-bold leading-[1.3] text-black sm:text-[32px] lg:text-[34px]">
            One platform for every step of your job search
          </h2>
          <p className="mt-3 text-sm font-medium leading-[22px] text-gray-700">
            From the first draft of your resume to the final interview, CareerBOT keeps your whole preparation connected.
          </p>
        </div>

        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <li key={tool.title}>
              <a
                href={tool.href}
                className="group flex h-full flex-col rounded-lg border border-[#e3e8f1] bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-[#bcd0ea] hover:shadow-[0_14px_34px_rgba(37,87,167,0.12)] sm:p-6"
              >
                {/* Icon beside the title on phones (keeps six stacked cards short), above it from sm up. */}
                <div className="flex items-center gap-4 sm:block">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#eef4fc]">
                    <Image src={`/assets/header/${tool.icon}.svg`} alt="" width={26} height={26} className="h-[26px] w-[26px] object-contain" />
                  </span>
                  <h3 className="text-[20px] font-bold leading-7 text-gray-900 sm:mt-5">{tool.title}</h3>
                </div>
                <p className="mt-3 text-justify text-sm font-medium leading-[22px] text-gray-700 sm:mt-1.5">{tool.description}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-semibold text-[#2557a7]">
                  Learn more
                  <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
