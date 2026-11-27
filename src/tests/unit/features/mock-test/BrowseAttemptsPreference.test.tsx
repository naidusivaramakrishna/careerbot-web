// AI review (PR #486, careerbot-api #727): no test rendered the browse page
// itself, so nothing checked that a company card actually shows the count
// from GET /mock-test/companies/attempts in preference to the companies
// list's own attempts_count -- the field the list is keyed by (a seeded
// template's own company_id, e.g. "tcs_nqt") can differ from the canonical id
// companyAttempts is keyed by (e.g. "tcs"), which is exactly the mismatch this
// PR fixes. These tests render MockTestPage and read the card text directly.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { HTMLAttributes } from 'react';
import type { ActiveSession } from '@/modules/candidate-features/practice/mockTestApi';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
  },
}));

// A minimal, test-local shape of one /mock-test/companies list row -- just
// the fields these tests actually set, rather than the full MockTestCompany
// (mockTestApi.ts), which has several more optional fields these fixtures
// don't need.
interface FakeCompanyRow {
  company_id: string;
  company_name?: string;
  attempts_count: number;
  difficulty: string;
}

// MockTestPage's initial state is fallbackTests (page.tsx:62-69), a hardcoded
// 6-company list that INCLUDES a "TCS NQT" card at 0 attempts, rendered
// before getMockTestCompanies/getCompanyAttempts resolve. A test that looks
// up a company already in that list (tcs, infosys, ...) can match the stale
// fallback card instead of the one built from this test's own mocked data --
// for a case whose expected value happens to equal the fallback's (0
// attempts), that match would pass without the mocked data ever being read.
// Tests 1-3 use a company id/name absent from fallbackTests and from
// COMPANY_INFO (so resolveCompanyInfo falls back to the given company_name,
// not a recognised display name) so the heading cannot exist until the real
// API data has actually rendered.

const api = vi.hoisted(() => ({
  getMockTestCompanies: vi.fn(async (): Promise<FakeCompanyRow[]> => []),
  getCompanyAttempts: vi.fn(async (): Promise<Record<string, number>> => ({})),
  getActiveSession: vi.fn(async (): Promise<ActiveSession | null> => null),
  getLeaderboard: vi.fn(async () => null),
  getProgressAnalytics: vi.fn(async () => null),
  getWeakAreasAnalytics: vi.fn(async () => null),
  getMockTestHistory: vi.fn(async () => []),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/browse/page';

// The company card renders its name as a heading, with "{attempts} attempts"
// immediately below it. Polls until the card reads the EXACT expected text
// (not just until a heading with this name exists) so a result that only the
// stale fallback card could produce is never mistaken for the real one.
// The count line is matched as "<count> attempts" (fmtAttempts: "3", "1.2k"),
// not just /attempts$/: the same card's info tooltip also ends in "attempts"
// ("See the full section breakdown and your past attempts"), and a bare
// /attempts$/ matches both, so getByText threw "Found multiple elements".
const ATTEMPTS_LINE = /^\S+ attempts$/;
const expectAttempts = async (companyName: string, expectedText: string): Promise<void> => {
  await waitFor(() => {
    const heading = screen.getByRole('heading', { name: companyName });
    const card = heading.closest('[class*="rounded-2xl"]') as HTMLElement;
    expect(within(card).getByText(ATTEMPTS_LINE).textContent).toBe(expectedText);
  });
};

describe('mock-test browse: a card prefers /companies/attempts over the list field', () => {
  it("shows the attempts endpoint's count even when the list row is keyed by a different id", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'zzzco_nqt', company_name: 'Zzz Co', attempts_count: 0, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({ zzzco: 3 });

    render(<MockTestPage />);

    await expectAttempts('Zzz Co', '3 attempts');
  });

  it("falls back to the list's own attempts_count when the attempts endpoint has nothing for that id", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'zzzco', company_name: 'Zzz Co', attempts_count: 5, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({});

    render(<MockTestPage />);

    await expectAttempts('Zzz Co', '5 attempts');
  });

  it("does not let a real 0 from the attempts endpoint be overridden by the list's own count", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'zzzco', company_name: 'Zzz Co', attempts_count: 7, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({ zzzco: 0 });

    render(<MockTestPage />);

    await expectAttempts('Zzz Co', '0 attempts');
  });

  it('marks the card "Active session" when the active session\'s company_id is a template id for the same company', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'tcs', attempts_count: 1, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({ tcs: 1 });
    api.getActiveSession.mockResolvedValueOnce({
      session_id: 's1', company_id: 'tcs_nqt', sections: [], status: 'in_progress',
    });

    render(<MockTestPage />);

    const heading = await screen.findByRole('heading', { name: 'TCS NQT' });
    const card = heading.closest('[class*="rounded-2xl"]') as HTMLElement;
    await waitFor(() => expect(within(card).getByText('Active session')).toBeInTheDocument());
    // Not "Resume": the runner can't actually continue a session mid-progression
    // (it always regenerates section 1), so the label must not promise that.
    expect(within(card).getByRole('button', { name: /^restart$/i })).toBeInTheDocument();
    expect(within(card).queryByText(/^resume$/i)).toBeNull();
  });

  // AI review P3 (PR #486): the list used to wait for /companies/attempts
  // (Promise.all), so a slow attempts call held back the whole company list.
  it('shows the list as soon as /companies arrives, then fills in the attempts count when it lands', async () => {
    let resolveAttempts: (v: Record<string, number>) => void = () => {};
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'zzzco', company_name: 'Zzz Co', attempts_count: 5, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockReturnValueOnce(new Promise((r) => { resolveAttempts = r; }));

    render(<MockTestPage />);

    await expectAttempts('Zzz Co', '5 attempts');
    resolveAttempts({ zzzco: 2 });
    await expectAttempts('Zzz Co', '2 attempts');
  });

  it('keeps the attempts count when /companies/attempts answers before /companies', async () => {
    let resolveCompanies: (v: FakeCompanyRow[]) => void = () => {};
    api.getMockTestCompanies.mockReturnValueOnce(new Promise((r) => { resolveCompanies = r; }));
    api.getCompanyAttempts.mockResolvedValueOnce({ zzzco: 2 });

    render(<MockTestPage />);
    await waitFor(() => expect(api.getCompanyAttempts).toHaveBeenCalled());
    resolveCompanies([{ company_id: 'zzzco', company_name: 'Zzz Co', attempts_count: 5, difficulty: 'hard' }]);

    await expectAttempts('Zzz Co', '2 attempts');
    // Not a passing glance: the list-only render must not land after the
    // merged one and put the stale count back.
    await new Promise((r) => setTimeout(r, 50));
    await expectAttempts('Zzz Co', '2 attempts');
  });

  // AI review P3 (PR #486): a row with neither company_id nor id became a card
  // whose links pointed at /mock-test/company/ (empty id).
  it('skips a companies row that has no id instead of rendering a card with a broken link', async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: '', company_name: 'No Id Co', attempts_count: 1, difficulty: 'hard' },
      { company_id: 'zzzco', company_name: 'Zzz Co', attempts_count: 4, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({});

    render(<MockTestPage />);

    await expectAttempts('Zzz Co', '4 attempts');
    expect(screen.queryByRole('heading', { name: 'No Id Co' })).toBeNull();
  });
});
