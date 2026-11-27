// Bug report: the downloaded PDF's Overall Assessment -> Time Taken showed
// "—" because the backend has no top-level time_taken, only a
// time_taken_minutes per section, and the report never added them up.
// Summing the sections' own minutes (real data already in the response)
// gives the real total instead of a dash.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'tcs' }),
  useSearchParams: () => new URLSearchParams('parentSession=parent-1'),
}));

const httpPost = vi.hoisted(() => vi.fn());
vi.mock('@/modules/foundation/http/http', async (orig) => ({
  ...(await orig<typeof import('@/modules/foundation/http/http')>()),
  httpClient: { ...((await orig<typeof import('@/modules/foundation/http/http')>()).httpClient), post: httpPost, get: vi.fn() },
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getSessionById: vi.fn(async () => null),
  getSessionVideoEvaluation: vi.fn(async () => null),
}));

import MockTestResultsPage from '@/app/(interview)/mock-test/results/[id]/page';

describe('results page: Time Taken totals the sections\' own minutes when the API has no top-level total', { timeout: 60_000 }, () => {
  it('sums time_taken_minutes across sections instead of showing "—"', async () => {
    httpPost.mockResolvedValue({
      data: {
        // No top-level time_taken at all — exactly the reported API shape.
        section_scores: [
          { section_name: 'Arithmetic', section_id: 'sec-1', correct: 5, wrong: 15, skipped: 0, total: 20, time_taken_minutes: 3 },
          { section_name: 'Aptitude', section_id: 'sec-2', correct: 5, wrong: 15, skipped: 0, total: 20, time_taken_minutes: 2.8 },
        ],
        questions: [],
      },
    });
    render(<MockTestResultsPage />);
    expect(await screen.findByText('Time Taken', {}, { timeout: 20_000 })).toBeInTheDocument();
    const value = screen.getByText('Time Taken').nextElementSibling as HTMLElement;
    // 3 + 2.8 = 5.8 min = 5 min 48 sec.
    expect(value).toHaveTextContent('5 min 48 sec');
    expect(value).not.toHaveTextContent('—');
  });
});
