import Link from 'next/link';
import { FileText, Globe, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import BrandLogo from './BrandLogo';

interface FooterCta {
  title: string;
  description: string;
  href: string;
  label: string;
  onClick?: () => void;
}

// Link groups, in the same order as the header menu: on desktop the first four fill the top row and the rest the row below. Both rows
// share one set of columns (each as wide as its longest line) with the spare width split evenly between them.
// Routes match the navbar's menus.
const columns = [
  {
    heading: 'Resume Tools',
    links: [
      { label: 'Resume Builder', href: '/builder' },
      { label: 'Resume Enhancer', href: '/ats' },
      { label: 'ATS Scanner', href: '/ats' },
      { label: 'Resume Templates', href: '/browse-templates' },
    ],
  },
  {
    heading: 'Mock Interview',
    links: [
      { label: 'Technical Round', href: '/prep/technical' },
      { label: 'Managerial Round', href: '/prep/managerial' },
      { label: 'HR Round', href: '/prep/hr' },
      { label: 'Technical + Coding Round', href: '/mock-interview' },
      { label: 'Interview Notes', href: '/prep/notes' },
    ],
  },
  {
    heading: 'Mock Test',
    links: [
      { label: 'Arithmetic', href: '/mock-test/browse' },
      { label: 'Aptitude', href: '/mock-test/browse' },
      { label: 'Communication', href: '/communication' },
      { label: 'Reasoning', href: '/mock-test/browse' },
      { label: 'Technical', href: '/mock-test/browse' },
      { label: 'All Mock Tests', href: '/mock-test' },
    ],
  },
  {
    heading: 'Coding Practice',
    links: [
      { label: 'Python', href: '/coding-test/problems?language=python' },
      { label: 'Java', href: '/coding-test/problems?language=java' },
      { label: 'C', href: '/coding-test/problems?language=c' },
      { label: 'C++', href: '/coding-test/problems?language=cpp' },
    ],
  },
  {
    heading: 'Cover Letter',
    links: [
      { label: 'AI Cover Letter Writer', href: '/cover-letter/new' },
      { label: 'Cover Letter Templates', href: '/cover-letter#templates' },
    ],
  },
  {
    heading: 'Jobs',
    links: [
      { label: 'Job Search', href: '/jobs' },
      { label: 'Job Match', href: '/jobmatch' },
    ],
  },
  {
    heading: 'Explore',
    // Blog and Pricing have no place in the six header menus, so they live here.
    links: [
      { label: 'Blog', href: '/blog' },
      { label: 'Pricing', href: '/payments' },
      { label: 'Contact Us', href: 'mailto:support@careerbot.com' },
    ],
  },
];

const proofItems: { icon: LucideIcon; label: string }[] = [
  { icon: FileText, label: '70+ resume templates' },
  { icon: ShieldCheck, label: 'ATS-friendly workflows' },
  { icon: Globe, label: 'Global job search tools' },
];

const linkClass = 'whitespace-nowrap text-[14.88px] font-semibold leading-[1.65] text-white underline-offset-4 hover:underline focus-visible:underline';
const columnLinkClass = 'text-[14.88px] font-medium leading-[1.65] text-white/[.88] underline-offset-4 hover:text-white hover:underline focus-visible:underline';

// `cta` is optional: pages with their own call-to-action (jobs, ATS, cover letter, blog) pass one and get a slim
// banner above the footer; the landing page and builder don't, matching the design.
export default function LandingFooter({ cta }: { cta?: FooterCta }) {
  return (
    <footer className="bg-[#2557a7] pt-12 text-white min-[621px]:pt-16">
      <div className="mx-auto max-w-[1180px] px-6">
        {cta && (
          <div className="mb-10 flex flex-col gap-4 rounded-lg bg-white/10 px-6 py-5 ring-1 ring-white/25 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold leading-snug">{cta.title}</h2>
              <p className="mt-1 text-sm font-medium text-white/85">{cta.description}</p>
            </div>
            {cta.onClick ? (
              <button
                type="button"
                onClick={cta.onClick}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded bg-white px-5 text-sm font-semibold text-[#2557a7] transition-colors hover:bg-[#eef5ff]"
              >
                {cta.label}
              </button>
            ) : (
              <Link
                href={cta.href}
                className="inline-flex h-10 shrink-0 items-center justify-center rounded bg-white px-5 text-sm font-semibold text-[#2557a7] transition-colors hover:bg-[#eef5ff]"
              >
                {cta.label}
              </Link>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-x-6 gap-y-9 min-[621px]:grid-cols-3 min-[621px]:gap-x-9 min-[621px]:gap-y-12 min-[1021px]:grid-cols-[1.5fr_1fr_1.15fr_.95fr_1fr]">
          <div className="col-span-full min-[1021px]:col-span-1 min-[1021px]:row-span-2">
            <Link href="/" aria-label="CareerBOT home" className="inline-block">
              {/* White disc: the logo's brand-blue disc would not show on this brand-blue footer. */}
              <BrandLogo tone="light" disc="white" iconSize={46} textClassName="text-[24.8px] font-extrabold tracking-[-.02em]" />
            </Link>
            <p className="mt-5 max-w-[300px] text-[15.68px] leading-[1.6] text-white/[.92]">
              Resume-ready, job-ready, and interview-ready career workflows for job seekers worldwide.
            </p>
            <ul className="mt-[26px] grid list-none gap-[13px] p-0 text-[15.2px] font-semibold">
              {proofItems.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-[11px]">
                  <Icon size={19} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          {/* A real box (not display: contents, which some browsers drop from the accessibility tree with the
              Footer landmark): it takes the four columns beside the brand block, both of its rows, and repeats
              those columns and gaps, so the link groups sit where they did. */}
          <nav
            aria-label="Footer"
            className="col-span-full grid grid-cols-2 gap-x-6 gap-y-9 min-[621px]:grid-cols-3 min-[621px]:gap-x-9 min-[621px]:gap-y-12 min-[1021px]:col-span-4 min-[1021px]:row-span-2 min-[1021px]:grid-cols-[1fr_1.15fr_.95fr_1fr]"
          >
            {columns.map((column) => (
              <div key={column.heading}>
                <h3 className="mb-[18px] text-[16.32px] font-bold leading-[1.18]">{column.heading}</h3>
                <ul className="grid list-none gap-3 p-0">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      {link.href.startsWith('mailto:') ? (
                        <a href={link.href} className={columnLinkClass}>
                          {link.label}
                        </a>
                      ) : (
                        <Link href={link.href} className={columnLinkClass}>
                          {link.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-11 flex flex-col flex-wrap items-start justify-between gap-x-[22px] gap-y-[14px] border-t border-white/35 pb-[26px] pt-[22px] text-[14.88px] font-semibold text-white min-[621px]:mt-14 min-[621px]:flex-row min-[621px]:items-center">
          <p>Copyright 2026 CareerBOT. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-[18px]">
            <Link href="/terms-of-service" className={linkClass}>
              Terms of Service
            </Link>
            <span aria-hidden="true" className="h-4 w-px bg-white/45" />
            <Link href="/privacy-policy" className={linkClass}>
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="h-4 w-px bg-white/45" />
            <a href="mailto:support@careerbot.com" className={linkClass}>
              support@careerbot.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
