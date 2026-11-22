// Bug report: after a TCS NQT attempt, the results page showed 3 correct /
// 77 wrong / 100 unanswered (summed from result.sections), but the
// downloaded PDF report showed 3 correct / 0 incorrect / 0 not attempted —
// because the PDF read result.incorrect / result.not_attempted directly,
// separate top-level fields that can sit at a stale 0 next to section data
// that disagrees. Both displays must now come from the same section-summed
// counts, so they can never show different numbers for the same attempt.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ id: 'tcs', search: 'parentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: nav.id }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getParentSessionResult: vi.fn(async () => ({
    total_score: 3,
    total_questions: 180,
    // The backend's top-level summary fields, stale/wrong exactly as reported.
    incorrect: 0,
    not_attempted: 0,
    sections: [
      { name: 'Arithmetic', correct: 1, wrong: 19, skipped: 25, score: 1, total: 45, marks: 1, total_marks: 45, accuracy: 4 },
      { name: 'Aptitude',   correct: 1, wrong: 19, skipped: 25, score: 1, total: 45, marks: 1, total_marks: 45, accuracy: 4 },
      { name: 'Reasoning',  correct: 1, wrong: 19, skipped: 25, score: 1, total: 45, marks: 1, total_marks: 45, accuracy: 4 },
      { name: 'Technical',  correct: 0, wrong: 20, skipped: 25, score: 0, total: 45, marks: 0, total_marks: 45, accuracy: 0 },
    ],
    strengths: [], improvements: [], time_taken: 120,
  })),
  getSessionById: vi.fn(async () => null),
  getSessionVideoEvaluation: vi.fn(async () => null),
}));

import MockTestResultsPage from '@/app/(interview)/mock-test/results/[id]/page';

describe('results page: PDF report counts match the section data, not stale top-level fields', { timeout: 60_000 }, () => {
  it('the hidden PDF table sums wrong/unanswered from sections, ignoring result.incorrect/not_attempted', async () => {
    render(<MockTestResultsPage />);

    // Wait for the fetch to resolve and the PDF report (always rendered,
    // off-screen) to pick up the loaded result.
    await screen.findByText('Detailed Breakdown', {}, { timeout: 20_000 });

    // The backend's own top-level fields say 0/0 — if the PDF table still read
    // those directly, it would show 0 here instead of the section-summed 77/100.
    const incorrectRow = screen.getByText('Incorrect').nextElementSibling as HTMLElement;
    const notAttemptedRow = screen.getByText('Not Attempted').nextElementSibling as HTMLElement;
    expect(incorrectRow).toHaveTextContent('77');
    expect(notAttemptedRow).toHaveTextContent('100');
  });
});
