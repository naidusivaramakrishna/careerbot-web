// The Results page derives its question count from the per-section rows; the
// score next to it must come from the same rows. Reading result.total_score
// instead let the two disagree whenever that aggregate still counted a section
// the breakdown does not show (e.g. an abandoned duplicate child session that
// had some answers), so "Total Score" could read 30 / 40 while the breakdown
// showed 20 correct out of 40.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'tcs' }),
  useSearchParams: () => new URLSearchParams('parentSession=parent-1'),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getParentSessionResult: vi.fn(async () => ({
    // An aggregate that still includes a section the breakdown does not have.
    total_score: 30,
    total_questions: 60,
    grade: 'C',
    sections: [
      { name: 'Arithmetic', correct: 12, wrong: 8, skipped: 0, score: 12, total: 20, marks: 12, total_marks: 20, accuracy: 60 },
      { name: 'Aptitude',   correct: 8,  wrong: 12, skipped: 0, score: 8,  total: 20, marks: 8,  total_marks: 20, accuracy: 40 },
    ],
    strengths: [], improvements: [], time_taken: 120,
  })),
  getSessionById: vi.fn(async () => null),
  getSessionVideoEvaluation: vi.fn(async () => null),
}));

import MockTestResultsPage from '@/app/(interview)/mock-test/results/[id]/page';

describe('results page: the score comes from the same section rows as the question count', { timeout: 60_000 }, () => {
  it('shows 20 / 40 (the retained rows), not the aggregate 30 / 40', async () => {
    render(<MockTestResultsPage />);
    await screen.findByText('Detailed Breakdown', {}, { timeout: 20_000 });

    const pdfPage = screen.getByText('Mock Test Assessment Report').closest('div') as HTMLElement;
    for (const cell of within(pdfPage).getAllByText('Total Score')) {
      expect(cell.nextElementSibling).toHaveTextContent('20 / 40');
    }
    expect(within(pdfPage).getByText('Correct Answers').nextElementSibling).toHaveTextContent('20');
  });
});
