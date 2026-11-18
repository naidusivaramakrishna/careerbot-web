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
import type { ActiveSession } from '@/api/mockTestApi';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
  },
}));

// Minimal shape of one /mock-test/companies list row, as actually sent over
// the wire -- MockTestCompany (mockTestApi.ts) has no attempts_count/
// total_attempts field and types difficulty as capitalized, which is why the
// page itself reads this row as `any`; this test fixture matches the wire
// shape instead of that narrower type.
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
vi.mock('@/api/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/api/mockTestApi')>()),
  ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/browse/page';

// The company card renders its name as a heading, with "{attempts} attempts"
// immediately below it. Polls until the card reads the EXACT expected text
// (not just until a heading with this name exists) so a result that only the
// stale fallback card could produce is never mistaken for the real one.
const expectAttempts = async (companyName: string, expectedText: string): Promise<void> => {
  await waitFor(() => {
    const heading = screen.getByRole('heading', { name: companyName });
    const card = heading.closest('[class*="rounded-2xl"]') as HTMLElement;
    expect(within(card).getByText(/attempts$/).textContent).toBe(expectedText);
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
  });
});
