'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Trophy, Target, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, Minus, Zap, Search, Info } from 'lucide-react';
import HighlightBox from '../_components/HighlightBox';
import { motion } from 'framer-motion';
import {
  getMockTestCompanies,
  getCompanyAttempts,
  getActiveSession,
  getLeaderboard,
  getProgressAnalytics,
  getWeakAreasAnalytics,
  getMockTestHistory,
  MockTestCompany,
  ActiveSession,
  Leaderboard,
  ProgressAnalytics,
  WeakAreasAnalytics,
  HistoryRecord,
} from '@/modules/candidate-features/practice/mockTestApi';
import { resolveCompanyInfo, resolveCompanyId, isSameCompany, STANDARD_TEST_TOTALS, resolveResumeRoute } from '@/lib/mockTestConstants';

function formatRelTime(iso?: string): string {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return 'just now';
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  const wk = Math.floor(day / 7);
  if (wk < 4) return `${wk} wk${wk === 1 ? '' : 's'} ago`;
  const mo = Math.floor(day / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(day / 365)}y ago`;
}

interface MockTest {
  id: string;
  company: string;
  logoPath: string;
  initials: string;
  color: string;
  categories: string[];
  questions: number;
  duration: number;
  sections: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  attempts: number;
  tier: 1 | 2;
  yourBest?: number;
}

const TIER_MAP: Record<string, 1 | 2> = {
  tcs: 1, infosys: 1, cognizant: 1, accenture: 1, wipro: 2, capgemini: 2,
};

const fallbackTests: MockTest[] = [
  { id: 'tcs',       company: 'TCS NQT',            logoPath: '/assets/company_logos/Tata_Consultancy_Services.svg', initials: 'TCS', color: '#003366', categories: ['ARITH','APT','REAS','TECH'], questions: STANDARD_TEST_TOTALS.questions, duration: STANDARD_TEST_TOTALS.minutes, sections: STANDARD_TEST_TOTALS.sections, difficulty: 'Hard',   attempts: 0, tier: 1 },
  { id: 'infosys',   company: 'Infosys',            logoPath: '/assets/company_logos/infosys.svg',                  initials: 'INF', color: '#007cc2', categories: ['ARITH','APT','READ','TECH'], questions: STANDARD_TEST_TOTALS.questions, duration: STANDARD_TEST_TOTALS.minutes, sections: STANDARD_TEST_TOTALS.sections, difficulty: 'Medium', attempts: 0, tier: 1 },
  { id: 'cognizant', company: 'Cognizant GenC',     logoPath: '/assets/company_logos/cognizant.svg',                initials: 'COG', color: '#1a4398', categories: ['ARITH','APT','READ','TECH'], questions: STANDARD_TEST_TOTALS.questions, duration: STANDARD_TEST_TOTALS.minutes, sections: STANDARD_TEST_TOTALS.sections, difficulty: 'Medium', attempts: 0, tier: 1 },
  { id: 'accenture', company: 'Accenture',          logoPath: '/assets/company_logos/Accenture-Logo.wine.svg',      initials: 'ACC', color: '#a100ff', categories: ['ARITH','APT','REAS','TECH'], questions: STANDARD_TEST_TOTALS.questions, duration: STANDARD_TEST_TOTALS.minutes, sections: STANDARD_TEST_TOTALS.sections, difficulty: 'Medium', attempts: 0, tier: 1 },
  { id: 'wipro',     company: 'Wipro NLTH',         logoPath: '/assets/company_logos/wipro-1.svg',                  initials: 'WIP', color: '#341c5c', categories: ['ARITH','APT','READ','TECH'], questions: STANDARD_TEST_TOTALS.questions, duration: STANDARD_TEST_TOTALS.minutes, sections: STANDARD_TEST_TOTALS.sections, difficulty: 'Easy',   attempts: 0, tier: 2 },
  { id: 'capgemini', company: 'Capgemini Exceller', logoPath: '/assets/company_logos/capgemini.png',                initials: 'CAP', color: '#0070ad', categories: ['ARITH','APT','REAS','TECH'], questions: STANDARD_TEST_TOTALS.questions, duration: STANDARD_TEST_TOTALS.minutes, sections: STANDARD_TEST_TOTALS.sections, difficulty: 'Medium', attempts: 0, tier: 2 },
];

// Brand palette — solid colors, no gradients.
// blue-700  #1e3a8a  → headings / button backgrounds
// gray-700  #2d2d2d  → body text
// black             → sub-headings, section names, button text on light surfaces
const BRAND_BLUE = '#1e3a8a';

function fmtAttempts(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace('.0', '')}k`;
  return String(n);
}

// Weak-area topics come straight from the backend's own slug/label, which for
// this one topic reads as a bare "OOPs" — ambiguous next to the other, fuller
// topic names in the same list ("Ratio and Proportion", etc). Display-only fix.
function displayTopicLabel(topic: string): string {
  return /^oops?\s*(concepts?)?$/i.test(topic.trim()) ? 'Technical - OOPs Concepts' : topic;
}

// Convert a hex color to rgba with given alpha
function toRGBA(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const bigint = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="h-14 w-full rounded-md" style={{ background: '#F8FAFC' }} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const W = 240, H = 56;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * W;
    const y = H - ((v - min) / range) * (H - 12) - 6;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const fillPts = `0,${H} ${pts.join(' ')} ${W},${H}`;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e3a8a" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sparkStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
      </defs>
      <polygon points={fillPts} fill="url(#sparkFill)" />
      <polyline points={pts.join(' ')} fill="none" stroke="url(#sparkStroke)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1].split(',')[0]} cy={pts[pts.length - 1].split(',')[1]} r="3.25" fill="#1e3a8a" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

export default function MockTestPage() {
  const router = useRouter();
  const [tests, setTests]                 = useState<MockTest[]>(fallbackTests);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [leaderboard, setLeaderboard]     = useState<Leaderboard | null>(null);
  const [analytics, setAnalytics]         = useState<ProgressAnalytics | null>(null);
  const [weakAreas, setWeakAreas]         = useState<WeakAreasAnalytics | null>(null);
  const [history, setHistory]             = useState<HistoryRecord[]>([]);

  // Search, Filter & Sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [sortBy, setSortBy] = useState<'attempts' | 'company' | 'difficulty'>('attempts');

  useEffect(() => {
    // The list renders as soon as /companies answers, with the list's own
    // attempts_count, and again once /companies/attempts lands: a slow
    // attempts call must not hold back the whole list. companiesReq's own
    // .then is registered before Promise.all's, so the list-only render
    // always runs first and never overwrites the merged counts.
    const showCompanies = (companies: MockTestCompany[], companyAttempts: Record<string, number>) => {
      // A row with neither company_id nor id would be a card linking to
      // /mock-test/company/ (empty id), so it is skipped rather than shown.
      const mapped: MockTest[] = companies.filter((c) => !!(c.company_id || c.id)).map((c) => {
        const id   = c.company_id || c.id || '';
        const name = c.company_name || c.name || '';
        const rawSections = Array.isArray(c.sections) ? c.sections : [];
        const cats = rawSections.length > 0
          ? rawSections.map((s) => s.section_name.slice(0, 4).toUpperCase())
          : ['ARITH', 'APT', 'REAS', 'TECH'];
        const info = resolveCompanyInfo(id);
        return {
          id,
          // Prefer our canonical label for companies we recognise. A stale row
          // stored as company_name "TCS" and the seeded "TCS NQT" are the same
          // company, and showing both backend spellings is what made the list
          // look like it held different companies.
          company: info.logoPath ? info.name : name,
          logoPath: info.logoPath, initials: info.initials, color: info.color,
          categories: cats,
          // Every company runs the same standardized test now (SECTION_CONFIG) —
          // matches the page header, which reads STANDARD_TEST_TOTALS directly.
          questions: STANDARD_TEST_TOTALS.questions,
          duration:  STANDARD_TEST_TOTALS.minutes,
          sections:  STANDARD_TEST_TOTALS.sections,
          // Normalised: API difficulty may be lowercase, but the filter/sort
          // below compare against exact 'Easy'/'Medium'/'Hard'.
          difficulty: (['Easy', 'Medium', 'Hard'] as const).find(
            d => d.toLowerCase() === String(c.difficulty ?? '').toLowerCase()
          ) ?? 'Medium',
          // /companies/attempts is keyed by whatever company_template_id a
          // generate call actually sent (the canonical id, e.g. "tcs") —
          // reliable even when a seeded template's own company_id differs
          // from it (e.g. "tcs_nqt"), which the list's own embedded
          // attempts_count is keyed by and can then read 0 for. Preferred;
          // falls back to the list's own field (older deployments, or this
          // endpoint failing) so a count still shows either way.
          attempts: companyAttempts[resolveCompanyId(id)]
            ?? companyAttempts[id]
            ?? (c.attempts_count ?? c.attempts ?? c.total_attempts ?? 0),
          tier: TIER_MAP[id] ?? 1,
        };
      });
      // Collapse rows that are the same company under different ids. Some
      // environments carry legacy short-slug templates (tcs alongside tcs_nqt,
      // wipro alongside wipro_nlth, …) that the old seeder never cleaned up,
      // which listed 10 companies instead of 6. resolveCompanyId maps both
      // spellings onto one backend id, so that is the identity to dedupe on.
      // The backend seeder now retires those rows too; this keeps the list
      // correct on any environment that hasn't restarted yet.
      const byCanonicalId = new Map<string, MockTest>();
      for (const test of mapped) {
        const key = resolveCompanyId(test.id);
        const existing = byCanonicalId.get(key);
        // Keep whichever row has real usage behind it; ties keep the first.
        if (!existing || test.attempts > existing.attempts) {
          byCanonicalId.set(key, existing ? { ...test, attempts: Math.max(test.attempts, existing.attempts) } : test);
        }
      }
      const unique = [...byCanonicalId.values()];
      if (unique.length !== mapped.length) {
        console.warn(`[mock-test] collapsed ${mapped.length} company rows to ${unique.length} unique companies`);
      }
      if (unique.length > 0) setTests(unique);
    };
    const companiesReq = getMockTestCompanies();
    companiesReq.then((companies) => showCompanies(companies, {})).catch(() => {});
    Promise.all([companiesReq, getCompanyAttempts()])
      .then(([companies, companyAttempts]) => showCompanies(companies, companyAttempts))
      .catch(() => {});

    getLeaderboard().then(setLeaderboard).catch(() => {});
    getProgressAnalytics().then(setAnalytics).catch(() => {});
    getWeakAreasAnalytics().then(setWeakAreas).catch(() => {});
    getActiveSession().then(s => s ? setActiveSession(s) : null).catch(() => {});
    getMockTestHistory().then(setHistory).catch(() => {});
  }, []);

  const activeTestName = activeSession?.company_id
    ? (tests.find(t => isSameCompany(t.id, activeSession.company_id))?.company ?? 'Test')
    : 'Test';

  const topEntries = (leaderboard?.entries ?? []).slice(0, 4);
  const yourRank   = leaderboard?.your_rank;

  const recentAttempts = history.slice(0, 8).slice().reverse();
  const sparkValues: number[] | null = recentAttempts.length > 0 ? recentAttempts.map(r => r.accuracy) : null;
  const sparkOldestLabel = recentAttempts.length > 0 ? formatRelTime(recentAttempts[0].submitted_at) : '';

  const avgPct = analytics?.average_accuracy != null
    ? `${Math.round(analytics.average_accuracy)}%`
    : analytics?.average_score != null
      ? `${Math.round(analytics.average_score)}%`
      : '—';

  // Filter and sort tests
  const filteredTests = tests
    .filter(t => {
      const matchesSearch = t.company.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDifficulty = selectedDifficulty === 'All' || t.difficulty === selectedDifficulty;
      return matchesSearch && matchesDifficulty;
    })
    .sort((a, b) => {
      if (sortBy === 'attempts') return b.attempts - a.attempts;
      if (sortBy === 'company') return a.company.localeCompare(b.company);
      if (sortBy === 'difficulty') {
        const diffOrder = { 'Easy': 0, 'Medium': 1, 'Hard': 2 };
        return diffOrder[a.difficulty] - diffOrder[b.difficulty];
      }
      return 0;
    });

  return (
    <div className="min-h-screen" style={{ background: '#F8F9FB' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pt-6 sm:pt-8 lg:pt-10 pb-12 sm:pb-16">

        {/* Back Button */}
        <button
          onClick={() => router.push('/mock-test')}
          className="flex items-center gap-2 mb-6 sm:mb-8 px-4 py-2.5 rounded-lg text-sm font-semibold hover:bg-gray-100 active:opacity-80 transition"
          style={{ color: '#475569', background: 'transparent', border: '1px solid #E5E7EB' }}
        >
          <ChevronLeft size={18} />
          Back
        </button>

        {/* Breadcrumb — same shape as section intro */}
        <div className="mb-4 sm:mb-6 text-xs sm:text-sm flex items-center gap-2">
          <span className="font-semibold" style={{ color: '#0F172A' }}>Mock Tests</span>
        </div>

        {/* Hero card — section-intro DNA */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="bg-white rounded-2xl border p-6 sm:p-8 md:p-10 mb-6"
          style={{
            borderColor: '#E5E7EB',
            boxShadow: '0 1px 2px rgba(15,23,42,0.04), 0 8px 24px -12px rgba(15,23,42,0.06)',
          }}
        >
          <div className="flex items-start justify-between gap-3 sm:gap-4 mb-4 sm:mb-6 flex-wrap">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight mb-1.5" style={{ color: '#0F172A', letterSpacing: '-0.02em' }}>
                The smarter way to prep for placements
              </h2>
              <p className="text-xs sm:text-sm max-w-xl leading-relaxed" style={{ color: '#64748B' }}>
                Pick a company simulator or build your own custom test. Exam-grade timing,
                AI-generated questions, and per-section scoring — so you walk in knowing how it feels.
              </p>
            </div>
          </div>

          <HighlightBox>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: '#2d2d2d' }}>
              <span className="font-bold tabular-nums" style={{ color: '#0F172A' }}>{tests.length}</span> <span className="hidden sm:inline">companies</span> ·{' '}
              <span className="font-bold tabular-nums" style={{ color: '#1e3a8a' }}>{STANDARD_TEST_TOTALS.minutes}</span> <span className="hidden sm:inline">min</span> ·{' '}
              <span className="font-bold tabular-nums" style={{ color: '#0F172A' }}>{STANDARD_TEST_TOTALS.questions}</span> <span className="hidden sm:inline">questions</span>
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {activeSession && (
                <button
                  // careerbot-api stores the company_template_id that generateMockTest
                  // sends as the session's company_id (the canonical id, e.g. 'tcs'), so
                  // resolveResumeRoute can route a company session to its own test and
                  // the "Active" company-card highlight below can match it
                  // (isSameCompany). Custom sessions, and sessions started before that
                  // field was sent, have no company_id and fall back to the builder.
                  //
                  // Labelled "Restart", not "Resume": the runner always begins the
                  // progression at section 1 and generates a fresh session for it
                  // (there is no stored per-section progress to jump back into), and
                  // careerbot-api abandons the old active session the moment that
                  // happens anyway. A candidate mid-way through section 3 who clicks
                  // this loses that progress, so the label must not promise otherwise.
                  onClick={() => router.push(resolveResumeRoute(activeSession.company_id))}
                  className="flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition hover:bg-white active:opacity-80"
                  style={{ border: '1px solid #1e3a8a', color: '#1e3a8a' }}
                >
                  <span className="hidden sm:inline">Restart — {activeTestName}</span>
                  <span className="sm:hidden">Restart</span>
                  <ChevronRight size={14} />
                </button>
              )}
              <button
                onClick={() => router.push('/mock-test/custom')}
                className="group flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-white transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-6px_rgba(30,58,138,0.5)] active:opacity-80"
                style={{ background: '#1e3a8a', boxShadow: '0 4px 14px -4px rgba(30,58,138,0.35)' }}
              >
                <Zap size={14} className="transition-transform group-hover:rotate-12 flex-shrink-0" />
                <span className="hidden sm:inline">Custom build</span>
                <span className="sm:hidden">Custom</span>
              </button>
            </div>
          </HighlightBox>
        </motion.div>

        {/* ── Search, Filter, Sort Controls ──────────────────────── */}
        <div className="mb-6 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="flex-1 relative min-w-0">
            <Search size={16} className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none" style={{ color: '#94A3B8' }} />
            <input
              type="text"
              placeholder="Search tests..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border transition-colors text-sm"
              style={{
                borderColor: '#E5E7EB',
                background: '#FFFFFF',
                color: '#0F172A',
              }}
              onFocus={(e) => e.target.style.borderColor = '#1e3a8a'}
              onBlur={(e) => e.target.style.borderColor = '#E5E7EB'}
            />
          </div>

          <div className="flex gap-2 flex-wrap sm:flex-nowrap">
            <select
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value as typeof selectedDifficulty)}
              className="px-3 sm:px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-medium flex-1 sm:flex-none"
              style={{ borderColor: '#E5E7EB', background: '#FFFFFF', color: '#0F172A' }}
            >
              <option value="All">All Levels</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3 sm:px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-medium flex-1 sm:flex-none"
              style={{ borderColor: '#E5E7EB', background: '#FFFFFF', color: '#0F172A' }}
            >
              <option value="attempts">Popular</option>
              <option value="company">Company</option>
              <option value="difficulty">Difficulty</option>
            </select>
          </div>
        </div>

        {/* ── Body: company cards on the left, insights column on the right ─── */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 lg:gap-6 items-start">

          {/* ── Company cards ─────────────────────────── */}
          {filteredTests.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center rounded-2xl" style={{ background: '#ffffff', border: '1px solid rgba(15,23,42,0.07)' }}>
              <Search size={28} style={{ color: '#CBD5E1' }} />
              <p className="text-sm font-semibold" style={{ color: '#475569' }}>No tests match your search or filter</p>
              <p className="text-xs" style={{ color: '#94A3B8' }}>Try a different company name or difficulty.</p>
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4 lg:gap-5">
            {filteredTests.map((test, i) => {
              const isActive = isSameCompany(activeSession?.company_id, test.id);
              const attStr   = fmtAttempts(test.attempts);

              // Fixed, not derived from a company's stored categories — a stale
              // template (e.g. legacy "Reading") would advertise a section the
              // runner (STANDARD_SECTIONS) never actually delivers.
              const displaySections = ['Aptitude', 'Arithmetic', 'Reasoning', 'Technical'];

              return (
                <motion.div
                  key={test.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05, duration: 0.4 }}
                  className="group relative bg-white rounded-2xl overflow-hidden transition-all duration-300 flex flex-col h-full"
                  style={{
                    border: '1px solid rgba(15,23,42,0.07)',
                    boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
                  }}
                  whileHover={{ y: -4, boxShadow: `0 16px 40px -16px ${toRGBA(test.color, 0.35)}, 0 4px 14px -4px rgba(15,23,42,0.08)` }}
                >
                  {/* Top accent */}
                  <div
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ background: `linear-gradient(90deg, ${test.color} 0%, ${toRGBA(test.color, 0.4)} 100%)` }}
                  />
                  <div
                    className="absolute inset-x-0 top-0 h-32 pointer-events-none"
                    style={{ background: `linear-gradient(180deg, ${toRGBA(test.color, 0.05)} 0%, transparent 100%)` }}
                  />

                  {/* Stretched control: fills the whole card as the primary way
                      to open it (mouse anywhere, or Tab + Enter/Space), as a
                      SIBLING beneath the content layer rather than an ancestor
                      of its buttons -- a card with role="button" wrapping real
                      <button> elements (View Details / Info / Start) nests
                      interactive controls inside each other, which screen
                      readers announce as nested controls. The content layer
                      below is pointer-events-none so clicks on blank card
                      space fall through to this, while each real button inside
                      it opts back in with pointer-events-auto and so stays
                      independently clickable on top of it.
                      Focus ring is INSET (negative outline-offset) and rounded
                      like the card: this button exactly fills the card, whose
                      overflow-hidden would clip a ring drawn outside it,
                      leaving keyboard users no visible focus at all. */}
                  <button
                    type="button"
                    onClick={() => router.push(`/mock-test/company/${test.id}`)}
                    aria-label={`${test.company} — ${isActive ? 'restart your active test' : 'start test'}`}
                    className="absolute inset-0 z-0 rounded-2xl cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
                    style={{ outlineColor: test.color }}
                  />

                  <div className="relative z-10 p-4 sm:p-5 flex flex-col h-full pointer-events-none">
                    <div className="flex items-start justify-between gap-2 sm:gap-3 mb-4 sm:mb-5">
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                        <div
                          className="w-10 sm:w-12 h-10 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 overflow-hidden"
                          style={{
                            background: '#fff',
                            border: `1px solid ${toRGBA(test.color, 0.2)}`,
                            boxShadow: `0 1px 2px ${toRGBA(test.color, 0.1)}`,
                          }}
                        >
                          {test.logoPath ? (
                            <img
                              src={test.logoPath}
                              alt={test.company}
                              className="w-full h-full object-contain p-1.5"
                              onError={e => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                                const p = e.currentTarget.parentElement as HTMLElement;
                                p.style.background = test.color;
                                const s = document.createElement('span');
                                s.style.cssText = 'color:white;font-weight:700;font-size:13px';
                                s.textContent = test.initials;
                                p.replaceChildren(s);
                              }}
                            />
                          ) : (
                            <span className="font-bold text-sm text-white">{test.initials}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm sm:text-base font-bold leading-tight truncate tracking-tight" style={{ color: '#0F172A', letterSpacing: '-0.01em' }}>
                            {test.company}
                          </h3>
                          <div className="flex items-center gap-1 sm:gap-1.5 mt-1">
                            <span className="text-[11px] sm:text-xs" style={{ color: '#94A3B8' }}>
                              {attStr} attempts
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Stats */}
                    <div
                      className="grid grid-cols-3 rounded-lg sm:rounded-xl overflow-hidden mb-3 sm:mb-4"
                      style={{ background: '#F8FAFC', border: '1px solid #F1F5F9' }}
                    >
                      {[
                        { label: 'Questions', val: String(test.questions) },
                        { label: 'Minutes',   val: String(test.duration) },
                        { label: 'Sections',  val: String(test.sections) },
                      ].map(({ label, val }, idx, arr) => (
                        <div
                          key={label}
                          className="min-w-0 text-center py-2 sm:py-3 px-1"
                          style={{ borderRight: idx < arr.length - 1 ? '1px solid #F1F5F9' : 'none' }}
                        >
                          <p className="font-bold tabular-nums" style={{ color: '#0F172A', fontSize: 'clamp(13px, 3vw, 15px)' }}>
                            {val}
                          </p>
                          <p className="mt-0.5 font-medium uppercase truncate text-[9px] sm:text-[10px]" style={{ color: '#94A3B8', letterSpacing: 0 }}>
                            {label}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Sections/Skills Covered */}
                    <div className="flex flex-wrap gap-1 sm:gap-1.5 mb-4 sm:mb-5 flex-1">
                      {displaySections.map(name => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] px-2 sm:px-2.5 py-1 rounded-full font-semibold"
                          style={{ background: '#F1F5F9', color: '#000' }}
                        >
                          <span className="w-0.5 sm:w-1 h-0.5 sm:h-1 rounded-full" style={{ background: test.color }} />
                          <span className="leading-tight">{name}</span>
                        </span>
                      ))}
                    </div>

                    {/* CTA — locked at bottom */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 pt-3 sm:pt-4 border-t" style={{ borderColor: '#F1F5F9' }}>
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[11px] sm:text-xs shrink-0" style={{ color: '#94A3B8' }}>
                          {isActive ? 'Active session' : 'Click to begin'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => router.push(`/mock-test/company/${test.id}`)}
                            className="relative z-10 pointer-events-auto text-[11px] sm:text-xs font-semibold hover:underline"
                            style={{ color: '#475569' }}
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            aria-label="See the full section breakdown and your past attempts"
                            className="group relative z-10 pointer-events-auto cursor-help"
                            title="See the full section breakdown and your past attempts"
                          >
                            <Info size={13} style={{ color: '#CBD5E1' }} />
                            {/* Centered on the icon + width-capped + wrapping (not
                                whitespace-nowrap) so it fits inside even the
                                narrowest card (280px) instead of being anchored
                                from one edge and clipped by the card's own
                                overflow-hidden (needed for the top accent bar's
                                rounded corners, so not removable here). group-focus
                                (not just group-hover) so keyboard and touch users —
                                who can't hover — can reveal it too, by tabbing/tapping
                                this now-focusable button. */}
                            <div
                              className="absolute hidden group-hover:block group-focus:block bottom-full mb-2 left-1/2 -translate-x-1/2 w-44 text-center bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg z-10"
                              style={{ fontSize: '11px' }}
                            >
                              See the full section breakdown and your past attempts
                            </div>
                          </button>
                        </div>
                      </div>
                      <button
                        onClick={() => router.push(`/mock-test/company/${test.id}`)}
                        className="relative z-10 pointer-events-auto flex items-center justify-center sm:justify-start gap-1 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold text-white transition-all group-hover:translate-x-0.5 active:opacity-80"
                        style={{
                          background: BRAND_BLUE,
                          boxShadow: '0 2px 8px -2px rgba(30,58,138,0.35)',
                        }}
                      >
                        {isActive ? 'Restart' : 'Start'}
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
          )}

          {/* ── Insights column (right): progress · stats · top this week · focus ── */}
          <aside className="space-y-5">

            {/* Progress sparkline */}
            {sparkValues && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-white rounded-2xl p-5"
                style={{ border: '1px solid rgba(15,23,42,0.07)', boxShadow: '0 1px 2px rgba(15,23,42,0.04)' }}
              >
                <div className="flex items-baseline justify-between mb-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: '#64748B' }}>Progress</p>
                  <p className="text-[10px]" style={{ color: '#94A3B8' }}>
                    Last {recentAttempts.length} attempt{recentAttempts.length === 1 ? '' : 's'}
                  </p>
                </div>
                <Sparkline values={sparkValues} />
                <div className="flex justify-between mt-2 text-[10px]" style={{ color: '#94A3B8' }}>
                  <span>{sparkOldestLabel}</span>
                  <span>Now</span>
                </div>
              </motion.div>
            )}

            {/* Your stats */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="bg-white rounded-2xl p-5"
              style={{ border: '1px solid rgba(15,23,42,0.07)', boxShadow: '0 1px 2px rgba(15,23,42,0.04)' }}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] mb-4" style={{ color: '#64748B' }}>Your stats</p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-medium" style={{ color: '#94A3B8' }}>Tests</p>
                  <p className="text-[22px] font-bold tabular-nums mt-0.5 tracking-tight" style={{ color: '#0F172A', letterSpacing: '-0.02em' }}>
                    {analytics?.total_tests ?? '—'}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-[10px] uppercase tracking-wider font-medium" style={{ color: '#94A3B8' }}>Avg accuracy</p>
                    <button
                      type="button"
                      aria-label="Your average accuracy across all tests taken"
                      className="group relative cursor-help"
                      title="Your average accuracy across all tests taken"
                    >
                      <Info size={14} style={{ color: '#CBD5E1' }} />
                      {/* Width-capped + wrapping, not whitespace-nowrap, so it
                          can't run past the card's own left edge on a narrow
                          viewport (same fix as the company-card tooltip). */}
                      <div
                        className="absolute hidden group-hover:block group-focus:block bottom-full mb-2 right-0 w-40 text-left bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg z-10"
                        style={{ fontSize: '11px' }}
                      >
                        Average accuracy across all tests
                      </div>
                    </button>
                  </div>
                  <p
                    className="text-[22px] font-bold tabular-nums mt-0.5 tracking-tight"
                    style={{
                      background: BRAND_BLUE,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {avgPct}
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-[10px] uppercase tracking-wider font-medium" style={{ color: '#94A3B8' }}>Best score</p>
                    <button
                      type="button"
                      aria-label="Your highest score achieved"
                      className="group relative cursor-help"
                      title="Your highest score achieved"
                    >
                      <Info size={14} style={{ color: '#CBD5E1' }} />
                      <div
                        className="absolute hidden group-hover:block group-focus:block bottom-full mb-2 right-0 w-36 text-left bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg z-10"
                        style={{ fontSize: '11px' }}
                      >
                        Your highest score achieved
                      </div>
                    </button>
                  </div>
                  <p className="text-[22px] font-bold tabular-nums mt-0.5 tracking-tight" style={{ color: '#0F172A', letterSpacing: '-0.02em' }}>
                    {analytics?.best_score ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-medium" style={{ color: '#94A3B8' }}>Trend</p>
                  <p
                    className="text-[18px] font-bold mt-0.5 flex items-center gap-1.5 tracking-tight"
                    style={{
                      color: analytics?.improvement_trend === 'improving'
                        ? '#10B981'
                        : analytics?.improvement_trend === 'declining'
                          ? '#DC2626'
                          : '#475569',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {analytics?.improvement_trend === 'improving' && (<><TrendingUp size={16} /> Up</>)}
                    {analytics?.improvement_trend === 'declining' && (<><TrendingDown size={16} /> Down</>)}
                    {(!analytics?.improvement_trend || analytics?.improvement_trend === 'stable') && (<><Minus size={16} /> Stable</>)}
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Leaderboard */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-white rounded-2xl p-5"
              style={{ border: '1px solid rgba(15,23,42,0.07)', boxShadow: '0 1px 2px rgba(15,23,42,0.04)' }}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-1.5">
                  <Trophy size={13} style={{ color: '#D97706' }} />
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: '#64748B' }}>Top this week</p>
                </div>
                {yourRank != null && (
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: '#EEF2FF', color: '#4F46E5' }}
                  >
                    You · #{yourRank}
                  </span>
                )}
              </div>
              {topEntries.length === 0 ? (
                <p className="text-xs text-center py-4" style={{ color: '#94A3B8' }}>Be the first on the board this week.</p>
              ) : (
                <div className="space-y-3">
                  {topEntries.map((entry, i) => {
                    const isYou = !!entry.is_current_user;
                    const medalBg = i === 0
                      ? 'linear-gradient(135deg, #F59E0B, #D97706)'
                      : i === 1
                        ? 'linear-gradient(135deg, #94A3B8, #64748B)'
                        : i === 2
                          ? 'linear-gradient(135deg, #B45309, #92400E)'
                          : '#F1F5F9';
                    const medalColor = i < 3 ? '#fff' : '#94A3B8';
                    return (
                      <div key={i} className="flex items-center gap-3">
                        <span
                          className="text-[10px] font-bold w-6 h-6 flex items-center justify-center rounded-md tabular-nums shrink-0"
                          style={{ background: medalBg, color: medalColor }}
                        >
                          {i + 1}
                        </span>
                        <span
                          className="text-xs flex-1 truncate"
                          style={{ color: isYou ? '#4F46E5' : '#0F172A', fontWeight: isYou ? 600 : 500 }}
                        >
                          {entry.name}
                        </span>
                        <span className="text-xs font-bold tabular-nums" style={{ color: '#0F172A' }}>
                          {entry.accuracy != null ? `${entry.accuracy}%` : (entry.score ?? '—')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>

            {/* Focus areas */}
            {weakAreas && weakAreas.weak_areas.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="bg-white rounded-2xl p-5"
                style={{ border: '1px solid rgba(15,23,42,0.07)', boxShadow: '0 1px 2px rgba(15,23,42,0.04)' }}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-1.5">
                    <Target size={13} style={{ color: '#DC2626' }} />
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: '#64748B' }}>Focus areas</p>
                  </div>
                  <button
                    onClick={() => router.push('/mock-test/weak-areas')}
                    className="text-[11px] font-semibold transition-colors hover:opacity-80"
                    style={{ color: '#4F46E5' }}
                  >
                    View all →
                  </button>
                </div>
                <div className="space-y-3.5">
                  {weakAreas.weak_areas.slice(0, 4).map((area, i) => {
                    const grad = area.accuracy < 45
                      ? 'linear-gradient(90deg, #EF4444, #DC2626)'
                      : area.accuracy < 58
                        ? 'linear-gradient(90deg, #F97316, #EA580C)'
                        : 'linear-gradient(90deg, #F59E0B, #D97706)';
                    const textColor = area.accuracy < 45 ? '#DC2626' : area.accuracy < 58 ? '#EA580C' : '#D97706';
                    return (
                      <div key={i}>
                        <div className="flex items-baseline justify-between mb-1.5">
                          <span className="text-xs font-medium truncate max-w-[75%]" style={{ color: '#0F172A' }}>{displayTopicLabel(area.topic)}</span>
                          <span className="text-xs font-bold tabular-nums" style={{ color: textColor }}>{area.accuracy}%</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#F1F5F9' }}>
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.max(area.accuracy, 4)}%` }}
                            transition={{ delay: 0.3 + i * 0.05, duration: 0.6 }}
                            className="h-full rounded-full"
                            style={{ background: grad }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}

          </aside>
        </div>
      </div>
    </div>
  );
}
