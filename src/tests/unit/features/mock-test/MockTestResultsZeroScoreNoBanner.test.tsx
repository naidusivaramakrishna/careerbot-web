// Bug report: a student who genuinely scored 0 (answered every question
// wrong) saw "Scores may still be processing... click Refresh" forever, even
// though the results API had already returned the final, fully-scored
// result (200, overall_score: 0.0, wrong: 20). The banner was gated on
// totalScore === 0, which a real finished attempt can legitimately be —
// not on whether the result was actually still incomplete.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ search: 'parentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom' }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const getParentSessionResult = vi.hoisted(() => vi.fn());
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getParentSessionResult,
  getSessionById: vi.fn(async () => null),
  getSessionVideoEvaluation: vi.fn(async () => null),
}));

import MockTestResultsPage from '@/app/(interview)/mock-test/results/[id]/page';

const PROCESSING_TEXT = /scores may still be processing/i;

describe('results page: a genuine zero score is not shown as "still processing"', { timeout: 60_000 }, () => {
  it('shows no processing banner for a real, fully-scored 0/20 attempt', async () => {
    getParentSessionResult.mockResolvedValue({
      total_score: 0, total_questions: 20, grade: 'F',
      sections: [{ name: 'Aptitude', correct: 0, wrong: 20, skipped: 0, score: 0, total: 20, marks: 0, total_marks: 20, accuracy: 0 }],
      strengths: [], improvements: [], time_taken: 60,
    });
    render(<MockTestResultsPage />);
    // "Aptitude" renders in both the desktop table and the mobile card (no
    // real CSS media queries in jsdom, so both are present at once).
    await screen.findAllByText('Aptitude', {}, { timeout: 20_000 });
    expect(screen.queryByText(PROCESSING_TEXT)).not.toBeInTheDocument();
  });

  it('still shows the processing banner when nothing has been scored yet (totalQuestions 0)', async () => {
    getParentSessionResult.mockResolvedValue({
      total_score: 0, total_questions: 0, grade: '',
      sections: [], strengths: [], improvements: [], time_taken: 0,
    });
    render(<MockTestResultsPage />);
    expect(await screen.findByText(PROCESSING_TEXT, {}, { timeout: 20_000 })).toBeInTheDocument();
  });
});
