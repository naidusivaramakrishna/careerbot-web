// Bug report: after completing a custom (no-company) mock test, History's
// "View result" link sent the candidate to a Results page that displayed a
// real company's name (e.g. "TCS NQT" or "Cognizant GenC") instead of the
// actual test they took. Root cause: mapRecord fell back to a 1-based ARRAY
// INDEX ("1", "2", "3", "4"...) for a record with no company_id, and
// mockTestConstants.ts's resolveCompanyInfo has LEGACY numeric aliases left
// over from an old id scheme ('1' -> tcs, '3' -> infosys, '4' -> cognizant,
// '6' -> wipro) -- so a custom test landing at the wrong array position
// picked up an unrelated real company's identity purely by coincidence.
// Fixed by falling back to 'custom' (the id this app already uses everywhere
// else for "no company"), which resolveCompanyInfo correctly treats as
// unknown rather than aliasing to a real company.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));
const api = vi.hoisted(() => ({
  getMockTestHistory: vi.fn(async () => [
    // Two custom-test records with no company at all, at array indices 0 and
    // 1 -- the old code's String(i+1) fallback would have produced "1" and
    // "2", and "1" specifically aliases to a real company (tcs) in
    // mockTestConstants.ts's SLUG_TO_BACKEND.
    { session_id: 's1', company_id: null, company_name: null, score: 15, total: 20, accuracy: 75, grade: 'B', submitted_at: '2026-11-19T12:00:00Z' },
    { session_id: 's2', company_id: null, company_name: null, score: 1, total: 2, accuracy: 50, grade: 'C', submitted_at: '2026-11-18T12:00:00Z' },
  ]),
  getProgressAnalytics: vi.fn(async () => null),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  ...api,
}));

import MockTestHistoryPage from '@/app/(interview)/mock-test/history/page';

describe('mock-test history: a custom test (no company) is never mislabelled as a real company', () => {
  beforeEach(() => { push.mockClear(); });

  it('shows "Custom Test" as the row label, not a blank name', async () => {
    render(<MockTestHistoryPage />);
    expect(await screen.findAllByText('Custom Test')).toHaveLength(2);
  });

  it('"View result" navigates to /mock-test/results/custom, not an index-based id that could alias to a real company', async () => {
    render(<MockTestHistoryPage />);
    const rows = await screen.findAllByText('Custom Test');
    const menuButton = rows[0].closest('li')!.querySelector('button')!;
    fireEvent.click(menuButton);
    fireEvent.click(await screen.findByRole('button', { name: /view result/i }));

    await waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringContaining('/mock-test/results/custom')));
    expect(push).not.toHaveBeenCalledWith(expect.stringContaining('/mock-test/results/1'));
  });
});
