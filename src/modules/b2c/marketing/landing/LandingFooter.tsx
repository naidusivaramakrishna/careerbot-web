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

const linkClass = 'whitespace-nowrap text-sm font-medium leading-5 text-white underline-offset-4 transition-opacity hover:underline focus-visible:underline';
// Link-group links are a notch smaller than the bottom bar text.
const columnLinkClass = 'whitespace-nowrap text-[13px] font-medium leading-5 text-white underline-offset-4 hover:underline focus-visible:underline';

// `cta` is optional: pages with their own call-to-action (jobs, ATS, cover letter, blog) pass one and get a slim
// banner above the footer; the landing page and builder don't, matching the design.
export default function LandingFooter({ cta }: { cta?: FooterCta }) {
  return (
    <footer className="bg-[#2557a7] text-white">
      <div className="mx-auto max-w-[1536px] px-5 pb-7 pt-10 sm:px-8 lg:pt-8 xl:px-[100px]">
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

        <div className="grid gap-10 lg:grid-cols-[39.8%_minmax(0,1fr)] lg:gap-x-0">
          <div>
            <Link href="/" aria-label="CareerBOT home" className="inline-block">
              {/* White disc: the logo's brand-blue disc would not show on this brand-blue footer. */}
              <BrandLogo tone="light" disc="white" iconSize={35} textClassName="text-[30px] sm:text-4xl" />
            </Link>
            <p className="mt-5 max-w-[380px] pl-[5px] text-sm font-normal leading-[1.4]">
              Resume-ready, job-ready, and interview-ready career workflows for job seekers worldwide.
            </p>
            <ul className="mt-[30px] flex flex-col gap-[7px] pl-[15px]">
              {proofItems.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-[9px] text-sm font-medium leading-5">
                  <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-x-6 gap-y-9 lg:grid-cols-[repeat(4,max-content)] lg:justify-between lg:gap-y-[29px] lg:pt-6"
          >
            {columns.map((column) => (
              <div key={column.heading}>
                <h3 className="mb-5 text-base font-semibold leading-6">{column.heading}</h3>
                <ul className="flex flex-col gap-[9px] text-sm leading-5">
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

        <div className="mt-10 flex flex-col items-center gap-3 border-t border-white/50 pt-[13px] text-sm font-medium leading-5 lg:mt-[33px] lg:flex-row lg:justify-between">
          <p>Copyright 2026 CareerBot. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-[25px] gap-y-2">
            <Link href="/terms-of-service" className={linkClass}>
              Terms of Service
            </Link>
            <span aria-hidden="true" className="h-[15px] w-px bg-white" />
            <Link href="/privacy-policy" className={linkClass}>
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="h-[15px] w-px bg-white" />
            <a href="mailto:support@careerbot.com" className={linkClass}>
              support@careerbot.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
