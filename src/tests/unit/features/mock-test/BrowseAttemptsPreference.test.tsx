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
  attempts_count: number;
  difficulty: string;
}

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
// immediately below it -- find that span inside the same card.
const attemptsTextFor = async (companyName: string): Promise<string> => {
  const heading = await screen.findByRole('heading', { name: companyName });
  const card = heading.closest('[class*="rounded-2xl"]') as HTMLElement;
  return within(card).getByText(/attempts$/).textContent ?? '';
};

describe('mock-test browse: a card prefers /companies/attempts over the list field', () => {
  it("shows the attempts endpoint's count even when the list row is keyed by a different id", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'tcs_nqt', attempts_count: 0, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({ tcs: 3 });

    render(<MockTestPage />);

    expect(await attemptsTextFor('TCS NQT')).toBe('3 attempts');
  });

  it("falls back to the list's own attempts_count when the attempts endpoint has nothing for that id", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'tcs', attempts_count: 5, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({});

    render(<MockTestPage />);

    expect(await attemptsTextFor('TCS NQT')).toBe('5 attempts');
  });

  it("does not let a real 0 from the attempts endpoint be overridden by the list's own count", async () => {
    api.getMockTestCompanies.mockResolvedValueOnce([
      { company_id: 'tcs', attempts_count: 7, difficulty: 'hard' },
    ]);
    api.getCompanyAttempts.mockResolvedValueOnce({ tcs: 0 });

    render(<MockTestPage />);

    expect(await attemptsTextFor('TCS NQT')).toBe('0 attempts');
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
