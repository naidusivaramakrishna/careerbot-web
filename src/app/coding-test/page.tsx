'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Code2, GraduationCap, Layers3, Play, Trophy } from 'lucide-react';
import ClientLayout from '@/app/_wiring/DashboardClientLayout';
import LanguageCard from '@/components/coding-test/LanguageCard';
import OnboardingModal from '@/modules/assessment-runner/kit/OnboardingModal';
import ProgressStatsStrip from '@/components/coding-test/ProgressStatsStrip';
import { useCodingProgress } from '@/hooks/useCodingProgress';
import PracticeBanner from './_components/PracticeBanner';
import PracticeDataMessage from './_components/PracticeDataMessage';
import PracticePlaceholderLink from './_components/PracticePlaceholderLink';
import { fetchQuota } from '@/modules/assessment-runner/coding/gradingApi';
import { LANGUAGE_CONFIGS, SUPPORTED_LANGUAGE_SLUGS } from '@/modules/assessment-runner/coding/languageConfig';
import type { QuotaResponse } from '@/modules/assessment-runner/coding/types';

const ONBOARDING_KEY = 'coding_test_onboarded';
const quickAccess = [
  { label: 'Learning Path', icon: Layers3, color: 'bg-sky-50 text-sky-900' },
  { label: 'Contests', icon: Trophy, color: 'bg-violet-50 text-violet-900' },
  { label: 'Skill Assessment', icon: GraduationCap, color: 'bg-emerald-50 text-emerald-900' },
  { label: 'Code Playground', icon: Code2, color: 'bg-amber-50 text-amber-900', href: '/coding-test/playground' },
];

export default function CodingPracticeHubPage() {
  return <ClientLayout><CodingPracticeHub /></ClientLayout>;
}

function CodingPracticeHub() {
  const { state, retry } = useCodingProgress();
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    setShowOnboarding(!localStorage.getItem(ONBOARDING_KEY));
    let active = true;
    let requestId = 0;
    const refreshQuota = () => {
      const currentRequest = ++requestId;
      fetchQuota().then((result) => {
        if (active && currentRequest === requestId) setQuota(result);
      }).catch(() => {});
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshQuota();
    };

    refreshQuota();
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, []);

  const data = state.status === 'ready' ? state.data : null;

  return (
    <div className="bg-[#f8fbff]">
      {showOnboarding && <OnboardingModal onDismiss={() => {
        localStorage.setItem(ONBOARDING_KEY, '1');
        setShowOnboarding(false);
      }} />}
      {quota && !quota.practice_mode_free && quota.submissions_remaining < 5 && (
        <div className="sticky top-14 z-10 border-b border-amber-200 bg-amber-50 px-6 py-2 text-center text-sm text-amber-800">
          <span className="font-semibold">{quota.submissions_remaining}</span> AI grading credits remaining.{' '}
          <Link href="/payments" className="font-semibold underline hover:text-amber-900">Upgrade</Link>
        </div>
      )}

      <main className="mx-auto max-w-[1480px] space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        <PracticeBanner title="Coding Practice" description="Improve your coding skills, prepare for interviews, and get job ready with structured practice.">
          <Link href="/coding-test/problems" className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            <Code2 size={17} aria-hidden="true" /> Start Practicing
          </Link>
          <PracticePlaceholderLink className="inline-flex items-center gap-2 rounded-lg border border-blue-500 bg-white px-3.5 py-2 text-sm font-semibold text-slate-950">
            <Play size={16} className="text-blue-700" aria-hidden="true" /> How It Works
          </PracticePlaceholderLink>
        </PracticeBanner>

        <section aria-labelledby="practice-languages">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="practice-languages" className="text-xl font-bold tracking-tight text-slate-950">Choose a Programming Language</h2>
            <PracticePlaceholderLink className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700">
              View All Languages <ArrowRight size={15} aria-hidden="true" />
            </PracticePlaceholderLink>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SUPPORTED_LANGUAGE_SLUGS.map((slug) => (
              <LanguageCard key={slug} config={LANGUAGE_CONFIGS[slug]}
                problemCount={data?.languages.find(({ language }) => language === slug)?.total_problems ?? null}
              />
            ))}
          </div>
        </section>

        <div className="grid items-stretch gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm" aria-labelledby="overall-practice-progress">
            <h2 id="overall-practice-progress" className="mb-4 text-lg font-bold tracking-tight text-slate-950">Your Practice Progress</h2>
            {data && <ProgressStatsStrip stats={data.overall_stats} />}
            {state.status === 'loading' && <PracticeDataMessage message="Loading your practice progress…" />}
            {state.status === 'error' && <PracticeDataMessage message={state.message} retry={retry} />}
          </section>
          <section className="rounded-xl border border-blue-100 bg-white p-4 shadow-sm" aria-labelledby="practice-quick-access">
            <h2 id="practice-quick-access" className="mb-3 text-lg font-bold tracking-tight text-slate-950">Quick Access</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {quickAccess.map(({ label, icon: Icon, color, href }) => {
                const tile = 'flex h-full min-h-20 flex-col items-center justify-center gap-2 rounded-lg px-2 py-3 text-center text-xs font-semibold ' + color;
                const content = <><Icon size={22} aria-hidden="true" />{label}</>;
                return <li key={label}>{href
                  ? <Link href={href} className={tile + ' hover:ring-1 hover:ring-blue-400'}>{content}</Link>
                  : <span aria-disabled="true" title="Destination pending confirmation" className={tile}>{content}</span>}
                </li>;
              })}
            </ul>
          </section>
        </div>

        <nav aria-label="More Coding Practice options" className="flex flex-wrap gap-4 text-sm font-semibold text-blue-700">
          <Link className="hover:underline" href="/coding-test/problems">Browse Problems</Link>
          <Link className="hover:underline" href="/coding-test/history">Submission History</Link>
        </nav>
      </main>
    </div>
  );
}
