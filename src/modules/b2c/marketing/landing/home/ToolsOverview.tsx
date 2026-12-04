import Image from 'next/image';
import BrandLogo from '../BrandLogo';

type HubGroup = {
  title: string;
  position: string;
  align?: 'left' | 'right' | 'center';
  items: Array<{ label: string; icon: string }>;
};

const groups: HubGroup[] = [
  {
    title: 'Resume & Profile',
    position: 'min-[1024px]:col-start-1 min-[1024px]:row-start-1',
    items: [
      { label: 'Resume Builder', icon: 'document-resume.svg' },
      { label: 'Resume Enhancer', icon: 'sparkle-resume-enhancer.svg' },
      { label: 'ATS Scanner', icon: 'scan-check.svg' },
      { label: 'Resume Templates', icon: 'grid-resume-templates.svg' },
    ],
  },
  {
    title: 'Interview Preparation',
    position: 'min-[1024px]:col-start-3 min-[1024px]:row-start-1',
    align: 'right',
    items: [
      { label: 'AI Mock Interview', icon: 'video-outline.svg' },
      { label: 'Technical Interview', icon: 'code-technical-interview.svg' },
      { label: 'HR Interview', icon: 'profile-hr-interview.svg' },
      { label: 'Managerial Interview', icon: 'briefcase-managerial-interview.svg' },
    ],
  },
  {
    title: 'Skills & Assessment',
    position: 'min-[1024px]:col-start-1 min-[1024px]:row-start-2',
    items: [
      { label: 'Mock Tests', icon: 'clipboard-mock-tests.svg' },
      { label: 'Aptitude', icon: 'calculator-aptitude.svg' },
      { label: 'Communication', icon: 'chat-communication.svg' },
      { label: 'Coding Practice', icon: 'terminal-coding-practice.svg' },
    ],
  },
  {
    title: 'Jobs',
    position: 'min-[1024px]:col-start-3 min-[1024px]:row-start-2',
    align: 'right',
    items: [
      { label: 'Job Search', icon: 'search-job-search.svg' },
      { label: 'Job Match', icon: 'target-job-match.svg' },
    ],
  },
  {
    title: 'Career Documents',
    position: 'min-[1024px]:col-start-2 min-[1024px]:row-start-3 min-[1024px]:mx-auto min-[1024px]:w-[330px]',
    align: 'center',
    items: [
      { label: 'Cover Letter', icon: 'envelope-cover-letter.svg' },
      { label: 'Interview Notes', icon: 'document-resume.svg' },
    ],
  },
];

function HubGroupCard({ group }: { group: HubGroup }) {
  const labelAlignment = group.align === 'right' ? 'min-[1024px]:text-right' : group.align === 'center' ? 'text-center' : 'text-left';

  return (
    <section className={group.position} aria-label={group.title}>
      <h3 className={`mb-3.5 text-[12.5px] font-bold uppercase leading-[1.4] tracking-[0.13em] text-[#6b7a8f] ${labelAlignment}`}>{group.title}</h3>
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {group.items.map((item) => (
          <li key={item.label} className="flex min-h-[58px] items-center gap-2.5 rounded-xl border border-[#dce6f2] bg-white px-3 py-2.5 text-[13.5px] font-semibold leading-[1.3] text-[#1e2a3a] shadow-[0_4px_14px_-8px_rgba(18,46,92,0.14)]">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#eef4fc]">
              <Image src={`/assets/homepage/hub/${item.icon}`} alt="" width={15} height={15} className="h-[15px] w-[15px] object-contain" />
            </span>
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}

function HubConnectors() {
  return (
    <Image src="/assets/homepage/hub/hub-connectors-graphic.svg" alt="" width={1132} height={460} className="pointer-events-none absolute inset-0 hidden h-full w-full min-[1024px]:block" />
  );
}

export default function ToolsOverview() {
  return (
    <section id="tools" aria-labelledby="career-hub-heading" className="scroll-mt-20 bg-white px-5 py-16 sm:px-6 lg:py-[88px] xl:px-6">
      <div className="mx-auto max-w-[1180px]">
        <div className="mx-auto max-w-[700px] text-center">
          <h2 id="career-hub-heading" className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.025em] text-[#0e2242] sm:text-[34px] lg:text-[40px]">Your Complete Career Growth Hub</h2>
          <p className="mt-3.5 text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">Multiple tools. One powerful platform.</p>
        </div>

        <div className="relative mt-12 grid gap-8 min-[1024px]:grid-cols-[330px_minmax(0,1fr)_330px] min-[1024px]:items-start min-[1024px]:gap-x-[30px] min-[1024px]:gap-y-[26px]">
          <HubConnectors />
          <div className="order-first flex min-h-[190px] items-center justify-center min-[1024px]:order-none min-[1024px]:col-start-2 min-[1024px]:row-span-2 min-[1024px]:min-h-[342px]">
            <div className="relative z-10 flex h-[218px] w-[218px] flex-col items-center justify-center gap-[6px] rounded-full border border-[#dce6f2] bg-white text-center shadow-[0_0_0_22px_#f6f9fd,0_0_0_23px_#e7eef7,0_0_0_44px_#fff,0_0_0_45px_#e7eef7,0_18px_44px_-18px_rgba(18,46,92,0.22)]">
              <BrandLogo iconSize={72} textClassName="hidden" />
              <span className="text-[20.8px] font-extrabold leading-none tracking-[-0.02em] text-[#2557a7]">CareerBOT</span>
            </div>
          </div>
          {groups.map((group) => <HubGroupCard key={group.title} group={group} />)}
        </div>
      </div>
    </section>
  );
}
