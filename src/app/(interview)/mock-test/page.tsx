'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, LogOut } from 'lucide-react';
import {
  ActiveSession,
  getActiveSession,
  getCompanyAttempts,
  getMockTestCompanies,
  MockTestCompany,
} from '@/modules/candidate-features/practice/mockTestApi';
import {
  collapseByCompany,
  companyRowAttempts,
  isSameCompany,
  resolveCompanyId,
  resolveCompanyInfo,
  resolveResumeRoute,
  sectionConfigFor,
  STANDARD_SECTIONS,
  STANDARD_TEST_TOTALS,
} from '@/modules/candidate-features/practice/mockTestConstants';
import { getProfile } from '@/modules/candidate-features/profile/userApi';

const assessmentFacts = [
  { label: 'Sections', value: String(STANDARD_TEST_TOTALS.sections) },
  { label: 'Questions', value: String(STANDARD_TEST_TOTALS.questions) },
  { label: 'Duration', value: `${STANDARD_TEST_TOTALS.minutes} min` },
];

const setupChecks = [
  'Questions are generated when you start a section',
  'Camera access is required for this proctored test',
  'Each section has its own timer',
  'A submitted section cannot be reopened',
];

interface CompanyOption {
  /** Canonical company id: stays the same if the listed row behind it changes. */
  key: string;
  id: string;
  name: string;
}

const rowId = (company: MockTestCompany): string => company.company_id || company.id || '';

/** One option per company, picked by the same rule as the Browse page. */
function toCompanyOptions(companies: MockTestCompany[], attempts: Record<string, number>): CompanyOption[] {
  const withId = companies.filter((company) => rowId(company) !== '');
  return collapseByCompany(withId, rowId, (company) => companyRowAttempts(company, attempts)).map((company) => {
    const id = rowId(company);
    const info = resolveCompanyInfo(id);
    return { key: resolveCompanyId(id), id, name: info.logoPath ? info.name : company.company_name || company.name || id };
  });
}

/** Up to three initials of a company name: "Zoho Corp" -> "ZC", "Zoho" -> "ZO". */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words.map((word) => word[0]).join('') : words[0].slice(0, 2);
  return letters.slice(0, 3).toUpperCase();
}

/** Decorative: the company name is always printed beside it. Falls back to initials. */
function CompanyLogo({ companyId, name }: { readonly companyId: string; readonly name: string }) {
  const info = resolveCompanyInfo(companyId);
  const { logoPath, color } = info;
  // A company with no entry of its own gets initials from the name shown here.
  const initials = logoPath ? info.initials : initialsOf(name);
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(logoPath) && !failed;

  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 text-[10px] font-black text-white"
      style={{ background: showImage ? '#fff' : color }}
    >
      {showImage ? (
        <Image src={logoPath} alt="" width={28} height={28} className="h-7 w-7 object-contain" onError={() => setFailed(true)} />
      ) : (
        initials
      )}
    </span>
  );
}

const cardClass = 'rounded-2xl border border-slate-200 bg-white shadow-[0_16px_40px_rgba(15,23,42,0.05)]';
const fieldLabelClass = 'block text-[11px] font-black uppercase tracking-[0.18em] text-slate-500';
const linkClass = 'text-xs font-bold text-[#2557a7] hover:underline';

export default function MockTestPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loadingEmail, setLoadingEmail] = useState(true);
  const [rows, setRows] = useState<MockTestCompany[]>([]);
  const [attempts, setAttempts] = useState<Record<string, number>>({});
  const [companiesState, setCompaniesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pickedKey, setPickedKey] = useState('');
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);

  const companies = useMemo(() => toCompanyOptions(rows, attempts), [rows, attempts]);
  const selected = companies.find((company) => company.key === pickedKey) ?? companies[0];
  const activeTestName = companies.find((company) => isSameCompany(company.id, activeSession?.company_id))?.name ?? 'Test';
  // A session with no company can only be set up again in the custom builder.
  const activeIsCustom = !activeSession?.company_id || activeSession.company_id === 'custom';

  useEffect(() => {
    getProfile()
      .then((profile) => setEmail(profile.email ?? ''))
      .catch(() => setEmail(''))
      .finally(() => setLoadingEmail(false));
  }, []);

  const loadCompanies = useCallback(() => {
    setCompaniesState('loading');
    getMockTestCompanies()
      .then((companyRows) => {
        setRows(companyRows);
        setCompaniesState('ready');
      })
      .catch(() => setCompaniesState('error'));
  }, []);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  // Neither call may hold up the company list; both only add to it.
  useEffect(() => {
    getCompanyAttempts().then(setAttempts).catch(() => {});
    getActiveSession().then(setActiveSession).catch(() => {});
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selected) router.push(`/mock-test/company/${selected.id}`);
  };

  return (
    // Small text uses <span>/<div>: globals.css fixes the size and colour of every <p> under [data-mock-test].
    <div className="flex min-h-screen flex-col bg-slate-50 font-sans">
      <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-slate-200 bg-white px-4">
        <div className="flex min-w-0 items-center">
          <Image src="/assets/icons/Logo.png" alt="CareerBot" width={50} height={50} className="object-contain" />
          <div className="-ml-1.5 min-w-0">
            <span className="block text-base font-black leading-none tracking-tight text-slate-950">CareerBot</span>
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 sm:block">Live assessment</span>
          </div>
        </div>
        <div className="hidden rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-slate-500 sm:block">
          Mock Test
        </div>
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="col-start-3 flex items-center gap-1.5 justify-self-end rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          Exit
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-6">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="block text-[10px] font-black uppercase tracking-[0.22em] text-[#2557a7]">Assessment setup</span>
            <h1 className="mt-1.5">Mock Test</h1>
            <span className="mt-1 block max-w-2xl text-sm font-medium leading-5 text-slate-600">
              Confirm the account, choose a company, and start a fresh test attempt.
            </span>
          </div>

          <dl className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
            {assessmentFacts.map((fact) => (
              <div key={fact.label} className="flex min-w-[86px] flex-col-reverse rounded-lg bg-slate-50 px-3 py-2 text-center">
                <dt className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{fact.label}</dt>
                <dd className="text-base font-black leading-none text-[#2557a7]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
          <section className={`${cardClass} overflow-hidden`}>
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 style={{ fontSize: '1rem' }}>Attempt Details</h2>
              <span className="mt-0.5 block text-xs font-semibold text-slate-500">These settings apply only to the new test.</span>
            </div>

            <div className="space-y-4 px-5 py-5">
              {activeSession && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                  <span className="text-xs font-semibold leading-5 text-amber-900">
                    {activeIsCustom
                      ? 'You have a test in progress. It cannot be reopened here, and starting a new one ends it.'
                      : 'You have a test in progress. Restarting begins again from section 1.'}
                  </span>
                  {/* "Restart", not "Resume": the runner cannot restore section progress. */}
                  <button
                    type="button"
                    onClick={() => router.push(resolveResumeRoute(activeSession.company_id))}
                    className="rounded-lg border border-amber-700 bg-white px-3 py-1.5 text-xs font-black text-amber-800 hover:bg-amber-100"
                  >
                    {activeIsCustom ? 'Set up a new custom test' : `Restart — ${activeTestName}`}
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="account-email" className={`${fieldLabelClass} mb-2`}>Account Email</label>
                <input
                  id="account-email"
                  type="email"
                  value={email}
                  readOnly
                  className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900"
                  placeholder={loadingEmail ? 'Fetching your email...' : 'Email not available'}
                />
                <span className="mt-1 block text-xs font-semibold text-slate-400">
                  {loadingEmail ? 'Loading from your profile...' : 'Authenticated CareerBot account'}
                </span>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span id="company-label" className={fieldLabelClass}>Company</span>
                  <span className="text-xs font-bold text-slate-400">Required</span>
                </div>
                {companiesState === 'loading' && (
                  <span role="status" className="block text-sm font-semibold text-slate-500">Loading companies...</span>
                )}
                {companiesState === 'error' && (
                  <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
                    Could not load companies.
                    <button type="button" onClick={loadCompanies} className="font-black underline">Retry</button>
                  </div>
                )}
                {companiesState === 'ready' && companies.length === 0 && (
                  <span className="block text-sm font-semibold text-slate-500">No company tests are available yet.</span>
                )}
                {companiesState === 'ready' && companies.length > 0 && (
                  <div role="radiogroup" aria-labelledby="company-label" className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {companies.map((company) => (
                      <label
                        key={company.key}
                        className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm font-black transition-colors ${
                          selected?.key === company.key
                            ? 'border-[#2557a7] bg-[#2557a7]/5 text-[#2557a7] shadow-sm'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="company"
                          value={company.key}
                          checked={selected?.key === company.key}
                          onChange={() => setPickedKey(company.key)}
                          className="sr-only"
                        />
                        <CompanyLogo companyId={company.id} name={company.name} />
                        <span className="min-w-0">{company.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <span id="sections-label" className={`${fieldLabelClass} mb-2`}>Test Sections</span>
                <ol aria-labelledby="sections-label" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {STANDARD_SECTIONS.map((section, index) => {
                    const { questions, minutes } = sectionConfigFor(section);
                    return (
                      <li key={section} className="rounded-lg bg-slate-50 px-3 py-2">
                        <span className="block text-xs font-black capitalize text-slate-800">{index + 1}. {section}</span>
                        <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                          {questions} Qs · {minutes} min
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4">
                <Link href="/mock-test/custom" className={linkClass}>Custom build</Link>
                <Link href="/mock-test/browse" className={linkClass}>Browse all tests</Link>
                <Link href="/mock-test/history" className={linkClass}>Test history</Link>
              </div>
            </div>
          </section>

          <aside className="space-y-4">
            <section className={`${cardClass} p-4`}>
              <h2 style={{ fontSize: '0.875rem' }}>Before continuing</h2>
              <ul className="mt-3 space-y-2">
                {setupChecks.map((item) => (
                  <li key={item} className="flex gap-2.5 text-xs font-semibold leading-5 text-slate-700">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700">
                      <Check className="h-2.5 w-2.5" strokeWidth={4} aria-hidden />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <button
              type="submit"
              disabled={companiesState !== 'ready' || !selected}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2557a7] px-5 py-3 text-sm font-black text-white shadow-lg shadow-[#2557a7]/15 transition-colors hover:bg-[#1e4a94] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              Continue to Test
              <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          </aside>
        </form>
      </div>
    </div>
  );
}
