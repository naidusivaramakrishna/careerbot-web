import Link from 'next/link';
import { BarChart3, BriefcaseBusiness, CheckCircle2, Code2, FileText, SearchCheck, UserRound, Video } from 'lucide-react';
import BrandLogo from '../BrandLogo';

const navigationItems = [
  { label: 'Dashboard', icon: BarChart3, active: true },
  { label: 'Resume Builder', icon: FileText },
  { label: 'ATS Scanner', icon: SearchCheck },
  { label: 'Job Match', icon: BarChart3 },
  { label: 'Mock Interview', icon: Video },
  { label: 'Mock Test', icon: CheckCircle2 },
  { label: 'Coding Practice', icon: Code2 },
  { label: 'Cover Letter', icon: FileText },
  { label: 'Jobs', icon: BriefcaseBusiness },
];

const careerOperations = [
  { title: 'Resume Builder', description: 'Create, parse, and maintain your resume workspace', value: '15 used', icon: FileText },
  { title: 'ATS Scan', description: 'Check screening compatibility before applying', value: '71.3 best', icon: SearchCheck },
  { title: 'Job Match', description: 'Compare roles against your resume and profile', value: '5 matches', icon: BriefcaseBusiness },
];

const activity = [
  { title: 'Resume Analyzed', time: '2m ago', icon: FileText },
  { title: 'Job Matches Updated', time: '10m ago', icon: BriefcaseBusiness },
  { title: 'Mock Interview Completed', time: '1h ago', icon: Video },
];

function DashboardPreview() {
  return (
    <div aria-hidden="true" className="pointer-events-none relative mx-auto max-w-[710px] overflow-hidden rounded-[18px] border border-[#dce6f2] bg-white shadow-[0_18px_44px_-18px_rgba(18,46,92,0.22),0_4px_14px_-6px_rgba(18,46,92,0.1)]">
      <div className="flex h-[49px] items-center border-b border-[#e7eef7] px-4">
        <BrandLogo iconSize={27} textClassName="text-[15px]" />
        <span className="ml-auto grid h-[30px] w-[30px] place-items-center rounded-full border border-[#e7eef7] bg-[#eef4fc] text-[#2557a7]"><UserRound className="h-4 w-4" /></span>
      </div>

      <div className="grid min-h-[430px] grid-cols-[150px_minmax(0,1fr)]">
        <aside className="border-r border-[#e7eef7] bg-white px-2.5 py-3">
          {navigationItems.map(({ label, icon: Icon, active }) => (
            <div key={label} className={`flex min-h-8 items-center gap-2 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold sm:text-[12.5px] ${active ? 'bg-[#eef4fc] text-[#2557a7]' : 'text-[#3d4b5f]'}`}>
              <Icon className="h-[15px] w-[15px] shrink-0" />
              <span className="truncate">{label}</span>
            </div>
          ))}
        </aside>

        <div className="min-w-0 bg-white px-4 py-3.5 sm:px-4 sm:py-3.5">
          <h2 className="text-[15px] font-extrabold leading-[1.3] text-[#0e2242]">Career Operations</h2>
          <div className="mt-1.5 divide-y divide-[#e7eef7]">
            {careerOperations.map(({ title, description, value, icon: Icon }) => (
              <div key={title} className="flex items-center gap-2.5 py-2.5 sm:gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#eef4fc] text-[#2557a7]"><Icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-bold leading-[1.35] text-[#0e2242] sm:text-[13.5px]">{title}</span>
                  <span className="block truncate text-[10px] leading-[1.45] text-[#6b7a8f] sm:text-[12.5px]">{description}</span>
                </span>
                <span className="shrink-0 text-[10px] font-extrabold text-[#0e2242] sm:text-[13.5px]">{value}</span>
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-extrabold leading-[1.3] text-[#0e2242]">Recent Activity</h3>
            <span className="rounded-lg bg-[#eef4fc] px-2.5 py-1.5 text-[10px] font-bold text-[#2557a7] sm:text-xs">View All</span>
          </div>
          <div className="mt-1.5 space-y-2">
            {activity.map(({ title, time, icon: Icon }) => (
              <div key={title} className="flex h-11 items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#eef4fc] text-[#2557a7]"><Icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0"><span className="block truncate text-[11px] font-bold leading-[1.35] text-[#0e2242] sm:text-[13.5px]">{title}</span><span className="block text-[10px] leading-[1.45] text-[#6b7a8f] sm:text-[12.5px]">{time}</span></span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomeHero({ onOpenSignup }: { onOpenSignup: () => void }) {
  return (
    <section id="top" aria-labelledby="homepage-hero-heading" className="overflow-hidden bg-white">
      <div className="mx-auto grid max-w-[1300px] items-center gap-[30px] px-5 py-12 sm:px-6 lg:pb-[84px] lg:pt-[72px] min-[961px]:grid-cols-[0.88fr_1.22fr] xl:px-6">
        <div>
          <h1 id="homepage-hero-heading" className="max-w-[560px] text-[34px] font-extrabold leading-[1.18] tracking-[-0.025em] text-[#0e2242] sm:text-[42px] lg:text-[53.5px]">
            Everything You Need to Build Your Career with <span className="text-[#2557a7]">Confidence.</span>
          </h1>
          <p className="mt-5 max-w-[520px] text-base leading-[1.65] text-[#3d4b5f] sm:text-[16.96px]">
            From building your resume to preparing for interviews, CareerBOT brings all the tools you need to move forward in your career.
          </p>
          <div className="mt-8 flex flex-wrap gap-3.5">
            <button type="button" onClick={onOpenSignup} className="inline-flex min-h-[52px] items-center justify-center rounded-[10px] border border-[#2557a7] bg-[#2557a7] px-7 text-base font-bold text-white transition-colors hover:border-[#1b4486] hover:bg-[#1b4486] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557a7]">
              Get Started Free
            </button>
            <Link href="#features" className="inline-flex min-h-[52px] items-center justify-center rounded-[10px] border border-[#dce6f2] bg-white px-7 text-base font-bold text-[#2557a7] transition-colors hover:bg-[#eef4fc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2557a7]">
              Explore Features
            </Link>
          </div>
        </div>
        <div className="py-1.5"><DashboardPreview /></div>
      </div>
    </section>
  );
}
