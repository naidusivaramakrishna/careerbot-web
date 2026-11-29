import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { DashboardSummary } from '@/modules/b2c/dashboard/dashboard.types';

// The dashboard's ATS step runs the real runAtsScan and the real scan claim; only the HTTP layer underneath is mocked.
const mocks = vi.hoisted(() => ({ enhanceResume: vi.fn(), getResume: vi.fn() }));
vi.mock('@/modules/candidate-features/enhancer/enhancerApi', () => ({ enhanceResume: mocks.enhanceResume }));
vi.mock('@/modules/candidate-features/resume-core/parserApi', () => ({ getResume: mocks.getResume }));
vi.mock('@/modules/foundation/tracing/tracing', () => ({ logApiRequest: vi.fn(), logApiResponse: vi.fn(), logApiError: vi.fn() }));
vi.mock('@/modules/foundation/tracing/correlationId', () => ({ getCorrelationId: () => 'corr-1' }));
vi.mock('@/modules/b2c/dashboard/DashboardContext', () => ({ useDashboard: () => ({ refreshDashboard: vi.fn() }) }));
vi.mock('@/modules/candidate-features/profile/useResumeProfileFill', () => ({
  useResumeProfileFill: () => ({ step: 'idle', error: null, result: null, resumeId: 'r-1', fill: vi.fn(), reset: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn() } }));

import DashboardContent from '@/modules/b2c/dashboard/components/FirstTimeDashboard';
import { atsScanOwner, atsScanStamp } from '@/modules/candidate-features/ats/store/atsAnalysisStore';
import { atsScanClaimsSettled } from '@/modules/candidate-features/ats/store/resumeNavMemory';

// Only the fields the ATS step (step 3) reads; the rest of the page renders from these.
const data = {
  user: { id: 'u1', name: 'Asha', email: 'a@example.com' },
  plan: { plan_id: 'FREE', plan_name: 'Free', credits_total: 500, credits_remaining: 375 },
  profile: { completeness: 100, missing_fields: [] },
  recommended_step: { step_number: 3, step_name: 'ats_scan', title: 'ATS Scan', description: '', credit_cost: 3, cta_text: 'Run', cta_path: '/atslogin' },
  progress: { resume_uploaded: true, profile_completed: true, ats_scan_done: false, job_applied: false },
  usage_counts: {
    resumes_created: 0, resumes_parsed: 1, ats_scans: 0, job_matches: 0, job_applications: 0,
    assessments_taken: 0, mock_tests_taken: 0, mock_interviews_taken: 0, coding_tests_taken: 0,
  },
  best_scores: { ats_score: undefined, job_match_score: undefined, interview_score: undefined },
  recent_activity: [],
  trending_roles: [],
} as unknown as DashboardSummary;

const realLocalSetItem = vi.mocked(window.localStorage.setItem).getMockImplementation()!;

// AB#3661 (2): the scan's entries live in localStorage, which every tab shares. Another tab can store its own scan of the
// same resume after this request stored its scan and before the dashboard records who the scan is for.
describe('dashboard ATS scan: the scan claim', { timeout: 300_000 }, () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    mocks.enhanceResume.mockReset().mockResolvedValue({
      success: true, enhanced_resume_id: 'enh-1', ats_display: { score: 72, sections: [] }, enhancer_state: { resume: {} },
    });
    mocks.getResume.mockReset().mockResolvedValue({ _id: 'r-1', parsed_data: { headline: 'Data Analyst' } });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url !== '/api/auth/stream-token') throw new Error(`unexpected fetch ${url}`);
      return { ok: true, json: async () => ({ user_id: 'user-A' }) } as Response;
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(window.localStorage.setItem).mockImplementation(realLocalSetItem);
  });

  it("records the owner of the scan this request made, not of another tab's scan stored meanwhile", async () => {
    const otherTabScan = { resume_id: 'r-1', scan_mode: 'manual', scanned_at: '2026-11-25T09:00:00.000Z', owner_required: true, ats_display: { score: 55, sections: [] } };
    let ownScan: Record<string, unknown> | null = null;
    vi.mocked(window.localStorage.setItem).mockImplementation((key: string, value: string) => {
      realLocalSetItem(key, value);
      if (key === 'atsAnalysis_r-1' && ownScan === null) ownScan = JSON.parse(value) as Record<string, unknown>;
      // The dashboard's scan is stored (both keys); the other tab's rescan of the same resume lands right after.
      if (key === 'atsAnalysisData' && ownScan !== null && atsScanStamp(JSON.parse(value)) === atsScanStamp(ownScan)) {
        realLocalSetItem('atsAnalysis_r-1', JSON.stringify(otherTabScan));
      }
    });

    render(<DashboardContent data={data} />);
    fireEvent.click(screen.getByRole('button', { name: /Run ATS scan/i }));
    expect(await screen.findByText('72')).toBeInTheDocument();
    await act(async () => { await atsScanClaimsSettled(); });

    expect(ownScan).not.toBeNull();
    expect(JSON.parse(window.localStorage.getItem('atsAnalysis_r-1') ?? 'null')).toEqual(otherTabScan); // the other tab's write won
    expect(atsScanOwner(ownScan)).toBe('user-A');     // the scan this request made is this account's
    expect(atsScanOwner(otherTabScan)).toBeNull();    // the other tab's scan is left for that tab to record
  });

  it('records the scan this request made when no other tab writes (control)', async () => {
    render(<DashboardContent data={data} />);
    fireEvent.click(screen.getByRole('button', { name: /Run ATS scan/i }));
    expect(await screen.findByText('72')).toBeInTheDocument();
    await act(async () => { await atsScanClaimsSettled(); });

    const stored = JSON.parse(window.localStorage.getItem('atsAnalysis_r-1') ?? 'null') as Record<string, unknown>;
    expect(stored).toMatchObject({ resume_id: 'r-1', owner_required: true });
    expect(atsScanOwner(stored)).toBe('user-A');
  });
});
