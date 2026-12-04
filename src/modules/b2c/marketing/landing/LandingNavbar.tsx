'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronDown, Menu, ShieldCheck, X } from 'lucide-react';
import BrandLogo from './BrandLogo';

interface LandingNavbarProps {
  onOpenSignup?: () => void;
  onOpenSignin?: () => void;
  authMode?: 'guest' | 'authenticated';
}

interface MenuItem {
  /** File name under /assets/header and its intrinsic size. */
  icon: { src: string; width: number; height: number };
  title: string;
  description: string;
  cta: string;
  href: string;
  /** Render the CTA as a filled button instead of a text link. */
  ctaButton?: boolean;
}

interface MenuGroup {
  id: string;
  label: string;
  /** Row-major: items fill the three columns left to right, then wrap. */
  items: MenuItem[];
}

const icon = (name: string, width: number, height: number) => ({
  src: `/assets/header/${name}.svg`,
  width,
  height,
});

/* ─── Nav data ───────────────────────────────────────────────────────── */

// Exported for the /ats landing header, which shows the same menus.
export const navGroups: MenuGroup[] = [
  {
    id: 'resume',
    label: 'Resume Tools',
    items: [
      {
        icon: icon('resume-builder', 22, 25),
        title: 'Resume Builder',
        description: 'Create a professional, ATS-friendly resume in minutes.',
        cta: 'Build Resume',
        href: '/builder',
      },
      {
        icon: icon('resume-enhancer', 25, 25),
        // The enhancer has no page of its own: improving an existing resume starts from the ATS scan.
        title: 'Resume Enhancer',
        description: 'Improve your existing resume with AI-powered suggestions and content enhancements.',
        cta: 'Check Resume',
        href: '/ats',
      },
      {
        icon: icon('ats-scanner', 25, 25),
        title: 'ATS Scanner',
        description: 'Check your resume score and get improvement tips.',
        cta: 'Check Resume',
        href: '/ats',
      },
      {
        icon: icon('templates', 25, 25),
        title: 'Templates',
        description: 'Explore professionally designed resume templates.',
        cta: 'Browse Templates',
        href: '/browse-templates',
      },
    ],
  },
  {
    id: 'mock-interview',
    label: 'Mock Interview',
    items: [
      {
        icon: icon('technical-round', 24, 23),
        title: 'Technical Round',
        description: 'Practice core technical questions, DSA, and subject concepts.',
        cta: 'Start Technical Round',
        href: '/prep/technical',
      },
      {
        icon: icon('managerial-round', 25, 23),
        title: 'Managerial Round',
        description: 'Prepare for leadership, decision making, and problem-solving questions.',
        cta: 'Start Managerial Round',
        href: '/prep/managerial',
      },
      {
        icon: icon('hr-round', 25, 23),
        title: 'HR Round',
        description: 'Practice common HR questions like strengths, weaknesses, and more.',
        cta: 'Start HR Round',
        href: '/prep/hr',
      },
      {
        icon: icon('technical-coding', 25, 23),
        title: 'Technical + Coding Round',
        description: 'A full technical interview with conceptual and live coding questions.',
        cta: 'Start Tech + Coding',
        href: '/mock-interview',
      },
      {
        icon: icon('interview-notes', 21, 22),
        title: 'Interview Notes',
        description: 'Study key interview topics, common questions, and tips for quick revision.',
        cta: 'Browse Interview Notes',
        href: '/prep/notes',
      },
    ],
  },
  {
    id: 'mock-test',
    label: 'Mock Test',
    // The category items open the mock test browse page, where the visitor picks the test.
    items: [
      {
        icon: icon('arithmetic', 20, 24),
        title: 'Arithmetic',
        description: 'Practice numerical ability with real exam questions',
        cta: 'Start Practice',
        href: '/mock-test/browse',
      },
      {
        icon: icon('aptitude', 25, 25),
        title: 'Aptitude',
        description: 'Test your aptitude and problem-solving skills',
        cta: 'Start Practice',
        href: '/mock-test/browse',
      },
      {
        icon: icon('communication', 24, 24),
        title: 'Communication Assessments',
        description: 'Evaluate your verbal and written communication skills',
        cta: 'Start Practice',
        href: '/communication',
      },
      {
        icon: icon('reasoning', 24, 24),
        title: 'Reasoning',
        description: 'Sharpen your logical and analytical skills',
        cta: 'Start Practice',
        href: '/mock-test/browse',
      },
      {
        icon: icon('technical', 30, 25),
        title: 'Technical',
        description: 'Be ready with subject-wise technical tests',
        cta: 'Start Practice',
        href: '/mock-test/browse',
      },
    ],
  },
  {
    id: 'coding-practice',
    label: 'Coding Practice',
    items: [
      {
        icon: icon('python', 23, 22),
        title: 'Python',
        description: 'Practice Python coding problems from basics to advanced levels.',
        cta: 'Practice Python',
        href: '/coding-test/problems?language=python',
      },
      {
        icon: icon('java', 23, 31),
        title: 'Java',
        description: 'Practice Java coding problems and prepare for interviews with real-world questions.',
        cta: 'Practice Java',
        href: '/coding-test/problems?language=java',
      },
      {
        icon: icon('c', 20, 22),
        title: 'C',
        description: 'Improve your problem-solving skills with C programming exercises.',
        cta: 'Practice C',
        href: '/coding-test/problems?language=c',
      },
      {
        icon: icon('cpp', 20, 22),
        title: 'C++',
        description: 'Solve coding problems and strengthen your C++ concepts with practice.',
        cta: 'Practice C++',
        href: '/coding-test/problems?language=cpp',
      },
    ],
  },
  {
    id: 'cover-letter',
    label: 'Cover Letter',
    items: [
      {
        icon: icon('ai-cover-letter', 23, 23),
        title: 'AI Cover Letter Writer',
        description: 'Generate a personalized, job-specific cover letter with AI in seconds.',
        cta: 'Write Cover Letter',
        href: '/cover-letter/new',
      },
      {
        icon: icon('cover-letter-templates', 23, 21),
        title: 'Cover Letter Templates',
        description: 'Explore professionally designed cover letter templates for different roles.',
        cta: 'Browse Templates',
        href: '/cover-letter#templates',
      },
    ],
  },
  {
    id: 'jobs',
    label: 'Jobs',
    items: [
      {
        icon: icon('job-search', 18, 18),
        title: 'Job Search',
        description: 'Explore the latest job opportunities from top companies.',
        cta: 'Explore Jobs',
        href: '/jobs',
      },
      {
        icon: icon('job-match', 25, 23),
        title: 'Job Match',
        description: 'Get personalized job matches based on your profile and skills.',
        cta: 'Find Your Matches',
        href: '/jobmatch',
      },
      {
        icon: icon('find-next-opportunity', 18, 23),
        title: 'Find Your Next Opportunity',
        description: 'Discover roles that match your career goals and take the next step.',
        cta: 'Explore All Jobs',
        href: '/jobs',
        ctaButton: true,
      },
    ],
  },
];

/* ─── Sub-components ─────────────────────────────────────────────────── */

function MenuIcon({ item }: { item: MenuItem }) {
  return (
    <Image
      src={item.icon.src}
      alt=""
      width={item.icon.width}
      height={item.icon.height}
      aria-hidden="true"
      className="shrink-0"
    />
  );
}

function MegaMenuItem({ item, onClick }: { item: MenuItem; onClick: () => void }) {
  return (
    <div className="flex items-start gap-4">
      <div className="flex w-[30px] shrink-0 justify-center pt-0.5">
        <MenuIcon item={item} />
      </div>
      <div className="min-w-0">
        <p className="text-base font-semibold leading-snug text-gray-900">{item.title}</p>
        {/* Two reserved lines so every CTA in a row sits on the same baseline. */}
        <p className="mt-1 min-h-[38px] max-w-[330px] text-sm font-medium leading-[19px] text-gray-500">
          {item.description}
        </p>
        {item.ctaButton ? (
          <Link
            href={item.href}
            onClick={onClick}
            className="mt-3.5 inline-flex h-9 items-center gap-1.5 rounded bg-[#2557a7] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1e4a94]"
          >
            {item.cta}
            <ArrowRight size={14} />
          </Link>
        ) : (
          <Link
            href={item.href}
            onClick={onClick}
            className="group mt-4 inline-flex h-[22px] items-center gap-2 text-sm font-semibold text-[#2557a7] hover:underline"
          >
            {item.cta}
            <Image
              src="/assets/header/arrow.svg"
              alt=""
              width={25}
              height={11}
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        )}
      </div>
    </div>
  );
}

function DesktopMenu({
  group,
  active,
  onOpen,
  onScheduleClose,
  onClose,
  onToggle,
}: {
  group: MenuGroup;
  active: boolean;
  onOpen: () => void;
  onScheduleClose: () => void;
  onClose: () => void;
  onToggle: () => void;
}) {
  return (
    // Not `relative`: the panel is positioned against the sticky <header> so it spans the full width.
    <div
      className="flex h-full items-center"
      // Hover opens the menu for a mouse or pen only. A finger tap also sends a compatibility mouseenter right before the
      // click, which used to open the menu and let the click close it again, so a touch screen could never open it.
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') onOpen();
      }}
      onMouseLeave={onScheduleClose}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onClose();
      }}
    >
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={active}
        aria-controls={`menu-${group.id}`}
        onClick={onToggle}
        className={`flex min-h-[44px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-[9px] py-2 text-[14.88px] font-semibold transition-colors ${
          active ? 'text-[#2557a7]' : 'text-gray-600 hover:text-[#2557a7]'
        }`}
      >
        {group.label}
        <ChevronDown size={14} className={`transition-transform duration-150 ${active ? 'rotate-180' : ''}`} />
      </button>

      <div
        id={`menu-${group.id}`}
        className={`absolute inset-x-0 top-full border-b border-slate-200 bg-white shadow-[0_14px_28px_rgba(15,23,42,0.08)] transition-all duration-150 ${
          active ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'
        }`}
      >
        <div className="mx-auto max-w-[1320px] px-10 pb-9 pt-9">
          <div className="grid grid-cols-3 gap-x-10 gap-y-7">
            {group.items.map((item) => (
              <MegaMenuItem key={item.title} item={item} onClick={onClose} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function MobileAccordion({
  group,
  isOpen,
  onToggle,
  onLinkClick,
}: {
  group: MenuGroup;
  isOpen: boolean;
  onToggle: () => void;
  onLinkClick: () => void;
}) {
  return (
    <div className="border-b border-gray-200 last:border-0">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-gray-900 transition-colors hover:bg-gray-50"
        aria-expanded={isOpen}
      >
        <span className={isOpen ? 'text-[#2557a7]' : ''}>{group.label}</span>
        <ChevronDown
          size={15}
          className={`text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {isOpen && (
        <div className="space-y-1 px-2 pb-3">
          {group.items.map((item) => (
            <Link
              key={item.title}
              href={item.href}
              onClick={onLinkClick}
              className="flex items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-gray-50"
            >
              <div className="flex w-[26px] shrink-0 justify-center pt-0.5">
                <MenuIcon item={item} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900">{item.title}</p>
                <p className="mt-0.5 text-xs leading-snug text-gray-500">{item.description}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Root component ─────────────────────────────────────────────────── */

export default function LandingNavbar({
  onOpenSignup,
  onOpenSignin,
  authMode = 'guest',
}: LandingNavbarProps) {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<string | null>('resume');
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The menu that hovering opened and no click has confirmed yet.
  const hoverOpenedId = useRef<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveMenu(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  const closeMobile = () => {
    setMobileOpen(false);
    setMobileExpanded('resume');
  };

  const openMenu = (id: string) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (activeMenu !== id) hoverOpenedId.current = id;
    setActiveMenu(id);
  };

  // A click on a label. If hovering just opened that menu, the click keeps it open (a mouse user who clicks the label
  // they are pointing at expects it to stay); otherwise it toggles, which is how touch and the keyboard open and close it.
  const toggleMenu = (id: string) => {
    // Cancel a pending close from the pointer leaving another label: a tap on a new label sends that leave first.
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (activeMenu !== id) {
      hoverOpenedId.current = null;
      setActiveMenu(id);
    } else if (hoverOpenedId.current === id) {
      hoverOpenedId.current = null;
    } else {
      setActiveMenu(null);
    }
  };

  const scheduleClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setActiveMenu(null), 140);
  };

  const handleSignin = () => {
    closeMobile();
    if (onOpenSignin) onOpenSignin();
    else onOpenSignup?.();
  };

  const authButtonClass =
    'inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[10px] bg-[#2557a7] px-5 text-[14.88px] font-bold text-white transition-colors hover:bg-[#1e4a94]';

  return (
    <>
      <header
        className={`sticky top-0 z-50 border-b border-slate-200 bg-white transition-shadow duration-200 ${
          scrolled && !activeMenu ? 'shadow-[0_4px_16px_rgba(15,23,42,0.06)]' : ''
        }`}
      >
        <nav
          aria-label="Main"
          className="mx-auto flex h-[72px] max-w-[1320px] items-center gap-[22px] px-6"
        >
          {/* Logo */}
          <Link
            href="/"
            aria-label="CareerBOT home"
            onMouseEnter={scheduleClose}
            className="shrink-0 transition-opacity hover:opacity-80"
          >
            <BrandLogo />
          </Link>

          {/* Desktop nav: from xl only. With the larger labels, tap targets and Sign In/Dashboard button the row needs
              about 1,100px, more than the 976px a 1024px (lg) screen leaves, so lg widths use the menu drawer. */}
          <div className="ml-auto hidden h-full min-w-0 items-center gap-0.5 xl:flex">
            {navGroups.map((group) => (
              <DesktopMenu
                key={group.id}
                group={group}
                active={activeMenu === group.id}
                onOpen={() => openMenu(group.id)}
                onScheduleClose={scheduleClose}
                onClose={() => setActiveMenu(null)}
                onToggle={() => toggleMenu(group.id)}
              />
            ))}
          </div>

          {/* Auth button */}
          <div className="ml-auto flex shrink-0 items-center gap-2 xl:ml-0" onMouseEnter={scheduleClose}>
            <div className="hidden items-center xl:flex">
              {authMode === 'authenticated' ? (
                <Link href="/dashboard" onClick={() => setActiveMenu(null)} className={authButtonClass}>
                  <ShieldCheck size={16} />
                  Dashboard
                </Link>
              ) : (
                <button type="button" onClick={handleSignin} className={authButtonClass}>
                  Sign In
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-blue-50 hover:text-[#2557a7] xl:hidden"
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile drawer — same order as navGroups */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[60] xl:hidden">
          <div className="absolute inset-0 bg-black/30" onClick={closeMobile} aria-hidden="true" />
          <div className="absolute right-0 top-0 flex h-full w-[min(88vw,340px)] flex-col bg-white shadow-xl">
            <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-gray-200 px-4">
              <Link href="/" onClick={closeMobile} aria-label="CareerBOT home" className="transition-opacity hover:opacity-80">
                <BrandLogo />
              </Link>
              <button
                type="button"
                onClick={closeMobile}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-50"
                aria-label="Close menu"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {navGroups.map((group) => (
                <MobileAccordion
                  key={group.id}
                  group={group}
                  isOpen={mobileExpanded === group.id}
                  onToggle={() => setMobileExpanded((prev) => (prev === group.id ? null : group.id))}
                  onLinkClick={closeMobile}
                />
              ))}
            </div>

            <div className="shrink-0 border-t border-gray-200 px-4 py-4">
              {authMode === 'authenticated' ? (
                <Link href="/dashboard" onClick={closeMobile} className={`${authButtonClass} h-10 w-full`}>
                  <ShieldCheck size={16} />
                  Dashboard
                </Link>
              ) : (
                <button type="button" onClick={handleSignin} className={`${authButtonClass} h-10 w-full`}>
                  Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
