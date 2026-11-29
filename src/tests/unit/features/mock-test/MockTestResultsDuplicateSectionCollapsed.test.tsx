// Bug report: a TCS NQT attempt (4 sections of 20 questions, 80 total)
// showed 180 questions on the Results page instead of 80. Confirmed live:
// an abandoned/retried child session still gets counted as its own entry in
// the parent's section_scores, instead of being excluded -- a real attempt
// had 5 entries for 4 categories, the duplicate "Arithmetic" entry never
// actually attempted (all skipped, zero time taken) while the real one
// scored normally. Every count derived from `sections` (total questions,
// correct, wrong, unanswered -- both on screen and in the downloadable PDF)
// inflated by that extra ghost section's worth.
//
// Fixed by collapsing section_scores to one entry per section before
// anything sums over it, keeping whichever entry actually has answered
// questions (correct + wrong > 0) over a ghost with none; a row with answers
// is never dropped. The collapse runs in
// the result mapper (collapseDuplicateSectionScores), keyed on the section's
// stable section_id -- so the grade, average accuracy, total score and the
// strengths/improvements text, which the mapper derives, exclude the ghost
// too, and two real sections that merely share (or lack) a display name are
// never merged.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ id: 'tcs', search: 'parentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: nav.id }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

// The REAL mapper runs (getParentSessionResult is not mocked): only the HTTP
// response is faked, in the raw /mock-test/parent/{id}/submit shape.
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
import { collapseDuplicateSectionScores } from '@/modules/candidate-features/practice/mockTestApi';

const row = (section_id: string | undefined, section_name: string | undefined, correct: number, wrong: number, skipped: number) =>
  ({ session_id: `child-${section_id}-${correct}`, section_id, section_name, correct, wrong, skipped, total: correct + wrong + skipped, time_taken_minutes: correct + wrong > 0 ? 10 : 0 });

describe('results page: a duplicate (ghost) section entry is collapsed out before any count sums over it', { timeout: 60_000 }, () => {
  it('shows the real 80-question total, score, grade, accuracy and improvements, not the ghost-inflated ones', async () => {
    httpPost.mockResolvedValue({
      data: {
        // The ghost comes FIRST here: it must still be the one dropped.
        section_scores: [
          row('arithmetic', 'Arithmetic', 0, 0, 20),
          row('arithmetic', 'Arithmetic', 18, 2, 0),
          row('aptitude', 'Aptitude', 16, 4, 0),
          row('reasoning', 'Reasoning', 15, 5, 0),
          row('technical', 'Technical', 14, 6, 0),
        ],
        questions: [],
      },
    });
    render(<MockTestResultsPage />);

    await screen.findByText('Detailed Breakdown', {}, { timeout: 20_000 });

    // On-screen "Section breakdown" header bar: "{sections.length} sections ·
    // {totalQuestions} questions" renders as separate text nodes within one
    // span (one per JSX interpolation), so match the whole bar's textContent
    // rather than a single node's text.
    const sectionBreakdownHeading = screen.getByText('Section breakdown');
    const headerBar = sectionBreakdownHeading.closest('div')!.parentElement as HTMLElement;
    expect(headerBar.textContent).toMatch(/4 sections/);
    expect(headerBar.textContent).toMatch(/80 questions/);

    // The downloadable (off-screen) report's own table, same single source.
    // Scoped to the PDF page container -- "Correct Answers" also appears in
    // an on-screen attempt-comparison card, so an unscoped query would be
    // ambiguous.
    const pdfPage = screen.getByText('Mock Test Assessment Report').closest('div') as HTMLElement;
    const valueOf = (label: string) => within(pdfPage).getByText(label).nextElementSibling as HTMLElement;
    expect(valueOf('Total Questions')).toHaveTextContent('80');
    expect(valueOf('Correct Answers')).toHaveTextContent('63');  // 18+16+15+14, the ghost's 0 excluded
    expect(valueOf('Incorrect')).toHaveTextContent('17');        // 2+4+5+6
    expect(valueOf('Not Attempted')).toHaveTextContent('0');     // the ghost's skipped:20 excluded entirely

    // The mapper-derived aggregates. With the ghost counted these were
    // 63 / 100, grade D (63%) and an average accuracy of 63% (its 0% averaged in).
    const scoreTable = within(pdfPage).getAllByText('Total Score')[0].closest('table') as HTMLElement;
    expect(within(scoreTable).getByText('Total Score').nextElementSibling).toHaveTextContent('63 / 80');
    expect(within(scoreTable).getByText('Grade').nextElementSibling).toHaveTextContent('C'); // 63/80 = 78.75%
    expect(within(scoreTable).getByText('Accuracy').nextElementSibling).toHaveTextContent('79%'); // (90+80+75+70)/4

    // Section Breakdown table: exactly one Arithmetic row, not two.
    expect(within(pdfPage).getAllByText('Arithmetic')).toHaveLength(1);

    // The ghost's 0% must not produce an "Arithmetic ... needs more practice" item.
    expect(screen.queryByText(/Arithmetic: 0% accuracy/)).not.toBeInTheDocument();
    expect(screen.getByText('Arithmetic: 90% accuracy')).toBeInTheDocument();
  });
});

describe('collapseDuplicateSectionScores', () => {
  it('drops the unanswered duplicate whichever comes first, keeping the original order', () => {
    const real = row('arithmetic', 'Arithmetic', 5, 5, 10);
    const ghost = row('arithmetic', 'Arithmetic', 0, 0, 20);
    const other = row('aptitude', 'Aptitude', 1, 1, 18);
    expect(collapseDuplicateSectionScores([real, other, ghost])).toEqual([real, other]);
    expect(collapseDuplicateSectionScores([ghost, other, real])).toEqual([other, real]);
  });

  it('never drops a row that has answers, even when another row shares its key', () => {
    const first = row('arithmetic', 'Arithmetic', 2, 3, 15);
    const second = row('arithmetic', 'Arithmetic', 10, 5, 5);
    expect(collapseDuplicateSectionScores([first, second])).toEqual([first, second]);
  });

  it('keeps one row of a group in which no row has answers', () => {
    const a = row('reasoning', 'Reasoning', 0, 0, 20);
    const b = row('reasoning', 'Reasoning', 0, 0, 20);
    expect(collapseDuplicateSectionScores([a, b])).toEqual([a]);
  });

  it('never merges two sections that have no id, category or name (the mapper shows both as "Unknown")', () => {
    const a = row(undefined, undefined, 3, 0, 0);
    const b = row(undefined, '', 0, 0, 5);
    expect(collapseDuplicateSectionScores([a, b])).toEqual([a, b]);
  });

  it('never merges two sections that share a display name but have different section ids', () => {
    const a = row('quant-1', 'Aptitude', 3, 1, 0);
    const b = row('quant-2', 'Aptitude', 0, 0, 4);
    expect(collapseDuplicateSectionScores([a, b])).toEqual([a, b]);
  });

  it('falls back to category, then to a real section name, when there is no section_id', () => {
    const byCatA = { category: 'reasoning', section_name: 'Reasoning', correct: 0, wrong: 0 };
    const byCatB = { category: 'reasoning', section_name: 'Logical', correct: 2, wrong: 0 };
    const byNameA = { section_name: 'Technical', correct: 1, wrong: 0 };
    const byNameB = { section_name: ' Technical ', correct: 0, wrong: 0 };
    expect(collapseDuplicateSectionScores([byCatA, byNameA, byCatB, byNameB])).toEqual([byNameA, byCatB]);
  });
});
