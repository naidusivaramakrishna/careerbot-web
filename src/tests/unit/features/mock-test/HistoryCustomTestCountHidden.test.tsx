// History must not show an inflated question count for a Custom Builder
// attempt. careerbot-api's /mock-test/history sends only aggregates
// (HistoryItemDTO: total_marks / question_count summed over every section row,
// an abandoned/retried ghost section included) and no section rows, so the web
// cannot tell a real 60-question custom attempt from 40 + a ghost section.
// Until careerbot-api#897 sends section_scores, History shows "— questions" for
// a custom attempt. A company (full) attempt keeps its count exactly as before,
// and a custom attempt whose record does carry section rows shows the
// collapsed count.
// Owner decision 2026-11-25 ("Also hide % and grade"): the % and grade of such
// an attempt come from the same inflated total (50% on History vs 75% on
// Results), so History shows '—' for them too, leaves the attempt out of the
// score chart and its average, and matches it only under "All Results". The
// record itself (and Results) keeps its numbers.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

const httpGet = vi.hoisted(() => vi.fn());
vi.mock('@/modules/foundation/http/http', async (orig) => ({
  ...(await orig<typeof import('@/modules/foundation/http/http')>()),
  httpClient: { ...((await orig<typeof import('@/modules/foundation/http/http')>()).httpClient), get: httpGet, post: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

import { getMockTestHistory } from '@/modules/candidate-features/practice/mockTestApi';
import MockTestHistoryPage from '@/app/(interview)/mock-test/history/page';

// careerbot-api's aggregate for a 40-question custom attempt with one ghost
// 20-question section summed in: 60 questions, 30 correct, 50%.
const customAggregate = {
  session_id: 'c1', test_mode: 'mcq', company_id: null, company_name: null,
  overall_score: 50, overall_marks: 30, total_marks: 60, question_count: 60, passed: false,
  submitted_at: '2026-11-20T10:00:00Z', created_at: '2026-11-20T09:30:00Z',
};
const fullAggregate = {
  session_id: 'f1', test_mode: 'mcq', company_id: 'tcs', company_name: 'TCS NQT',
  overall_score: 75, overall_marks: 60, total_marks: 80, question_count: 80, passed: true,
  submitted_at: '2026-11-21T10:00:00Z', created_at: '2026-11-21T09:30:00Z',
};
const sectionRow = (section_id: string, correct: number, wrong: number, skipped: number) =>
  ({ section_id, section_name: section_id, correct, wrong, skipped, total: correct + wrong + skipped });

// The visible note under the list that explains the '—' values.
const HIDDEN_NOTE = /^Custom tests: question count, score and grade are not available here yet\. Open View result to see them\.$/;

const respond = (tests: unknown[]) => {
  httpGet.mockImplementation(async (url: string) => {
    if (url.startsWith('/mock-test/history')) return { data: { tests } };
    throw new Error(`unexpected GET ${url}`);
  });
};

describe('mock-test History: a custom attempt shows no per-attempt question count until careerbot-api#897', () => {
  beforeEach(() => {
    httpGet.mockReset();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('getMockTestHistory flags a custom aggregate as count-unknown and leaves a company attempt unflagged', async () => {
    respond([customAggregate, fullAggregate, { ...customAggregate, session_id: 'c2', company_id: 'custom' }]);
    const [custom, full, customSlug] = await getMockTestHistory();
    expect(custom.question_count_unknown).toBe(true);
    expect(customSlug.question_count_unknown).toBe(true);
    expect(full.question_count_unknown).toBe(false);
    // Nothing else about the record changes.
    expect([custom.total, custom.score, custom.accuracy]).toEqual([60, 30, 50]);
    expect([full.total, full.score, full.accuracy]).toEqual([80, 60, 75]);
  });

  it('getMockTestHistory does not flag a record with no company_id that still names its company', async () => {
    // A company session started before generateMockTest sent company_template_id.
    respond([{ ...fullAggregate, session_id: 'legacy', company_id: null }]);
    const [legacy] = await getMockTestHistory();
    expect(legacy.question_count_unknown).toBe(false);
    expect(legacy.total).toBe(80);
  });

  it('getMockTestHistory does not flag a custom attempt whose record carries section rows', async () => {
    respond([{ ...customAggregate, section_scores: [sectionRow('arithmetic', 15, 5, 0), sectionRow('arithmetic', 0, 0, 20), sectionRow('reasoning', 15, 5, 0)] }]);
    const [rec] = await getMockTestHistory();
    expect(rec.question_count_unknown).toBe(false);
    expect(rec.total).toBe(40);
  });

  it('renders "— questions" for a custom attempt, never the aggregate count', async () => {
    respond([customAggregate]);
    render(<MockTestHistoryPage />);
    const row = (await screen.findByText('Custom Test')).closest('li')!;
    expect(row).toHaveTextContent('— questions');
    expect(row).not.toHaveTextContent('60 questions');
    // Screen readers get a reason instead of a bare dash.
    expect(screen.getByText('Question count for custom tests is not available yet')).toHaveClass('sr-only');
  });

  it('renders "—" for the % and grade of a custom attempt, never the inflated values', async () => {
    respond([customAggregate]);
    render(<MockTestHistoryPage />);
    const row = (await screen.findByText('Custom Test')).closest('li')!;
    // 30/60 -> 50% and an F ("D · Needs Improvement") from the inflated total.
    expect(row).not.toHaveTextContent('50%');
    expect(row).not.toHaveTextContent('Needs Improvement');
    expect(row).not.toHaveTextContent('D ·');
    const score = screen.getByText('Score for custom tests is not available here yet, open View result to see it');
    const grade = screen.getByText('Grade for custom tests is not available here yet, open View result to see it');
    expect(score).toHaveClass('sr-only');
    expect(grade).toHaveClass('sr-only');
    // The visible dash is hidden from screen readers, which read the reason.
    expect(score.previousElementSibling).toHaveTextContent('—');
    expect(score.previousElementSibling).toHaveAttribute('aria-hidden', 'true');
    expect(grade.previousElementSibling).toHaveTextContent('—');
    expect(grade.previousElementSibling).toHaveAttribute('aria-hidden', 'true');
  });

  it('explains the dashes in visible text, so keyboard and touch users see it too', async () => {
    respond([customAggregate, fullAggregate]);
    render(<MockTestHistoryPage />);
    await screen.findByText('Custom Test');
    // A native title tooltip needs a mouse; this note is plain, visible text.
    const note = screen.getByText(HIDDEN_NOTE);
    expect(note).not.toHaveClass('sr-only');
    expect(note.closest('.sr-only')).toBeNull();
    expect(note.closest('[aria-hidden="true"]')).toBeNull();
    // The leading dash mirrors the rows' '—' and is not read out.
    expect(note).toHaveTextContent(/^— Custom tests:/);
    expect(note.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows no dash note when no listed attempt is a count-unknown custom one', async () => {
    respond([fullAggregate, { ...customAggregate, section_scores: [sectionRow('arithmetic', 15, 5, 0), sectionRow('reasoning', 15, 5, 0)] }]);
    render(<MockTestHistoryPage />);
    await screen.findByText('Custom Test');
    expect(screen.queryByText(HIDDEN_NOTE)).not.toBeInTheDocument();
  });

  it('keeps the count for a full (company) attempt', async () => {
    respond([customAggregate, fullAggregate]);
    render(<MockTestHistoryPage />);
    const row = (await screen.findByText('TCS NQT')).closest('li')!;
    expect(row).toHaveTextContent('80 questions');
    expect(row).not.toHaveTextContent('— questions');
    // % and grade unchanged: 60/80 -> 75%, C.
    expect(row).toHaveTextContent('75%');
    expect(row).toHaveTextContent('C · Average');
    expect(row).not.toHaveTextContent('—');
  });

  it('shows the collapsed count for a custom attempt once its record carries section rows', async () => {
    respond([{ ...customAggregate, section_scores: [sectionRow('arithmetic', 15, 5, 0), sectionRow('arithmetic', 0, 0, 20), sectionRow('reasoning', 15, 5, 0)] }]);
    render(<MockTestHistoryPage />);
    const row = (await screen.findByText('Custom Test')).closest('li')!;
    expect(row).toHaveTextContent('40 questions');
    // % and grade from the collapsed rows (30/40), as on Results.
    expect(row).toHaveTextContent('75%');
    expect(row).toHaveTextContent('C · Average');
    expect(row).not.toHaveTextContent('—');
  });

  it('leaves a count-unknown custom attempt out of the score chart and its average', async () => {
    const full2 = { ...fullAggregate, session_id: 'f2', overall_score: 85, overall_marks: 68, submitted_at: '2026-11-22T10:00:00Z' };
    respond([customAggregate, fullAggregate, full2]);
    render(<MockTestHistoryPage />);
    await screen.findByText('Custom Test');
    // Average of 75% and 85% only; with the inflated 50% it would be 70%.
    // The label says it is the plotted tests' average, so it is not read as
    // the header's server-side Avg (which still counts the custom attempt
    // until careerbot-api#897).
    expect(screen.getByText(/Avg of plotted tests \(80%\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Avg \(80%\)/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\(70%\)/)).not.toBeInTheDocument();
    // The attempt count is unchanged; a hint says why one is not plotted.
    expect(screen.getByText(/Accuracy trend across 3 tests/)).toHaveTextContent(
      'Accuracy trend across 3 tests · 1 custom test not plotted until its score is available',
    );
    expect(screen.getByText(/Showing/)).toHaveTextContent('Showing 3 of 3');
  });

  it('keeps a custom attempt with section rows in the chart, with no hint', async () => {
    const customRows = { ...customAggregate, section_scores: [sectionRow('arithmetic', 15, 5, 0), sectionRow('reasoning', 15, 5, 0)] };
    respond([customRows, fullAggregate]);
    render(<MockTestHistoryPage />);
    await screen.findByText('Custom Test');
    // 75% (30/40 from the rows) and 75% -> 75%.
    // Every attempt is plotted, so the label stays plain "Avg".
    expect(screen.getByText(/Avg \(75%\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Avg of plotted tests/)).not.toBeInTheDocument();
    expect(screen.getByText(/Accuracy trend across 2 tests/)).not.toHaveTextContent('not plotted');
  });

  it('keeps the chart card with the attempt count and hint when fewer than 2 points can be plotted', async () => {
    respond([customAggregate, fullAggregate]);
    render(<MockTestHistoryPage />);
    await screen.findByText('Custom Test');
    expect(screen.getByText('Score progress')).toBeInTheDocument();
    expect(screen.getByText(/Accuracy trend across 2 tests/)).toHaveTextContent(
      'Accuracy trend across 2 tests · 1 custom test not plotted until its score is available',
    );
    expect(screen.getByText(/Not enough scored tests to plot a trend yet/)).toBeInTheDocument();
    // No line legend / average for a single point.
    expect(screen.queryByText(/Avg \(/)).not.toBeInTheDocument();
  });

  it('explains an empty grade filter when only custom attempts would have matched', async () => {
    respond([customAggregate, { ...customAggregate, session_id: 'c3' }]);
    render(<MockTestHistoryPage />);
    await screen.findAllByText('Custom Test');
    // Plural wording, and no line with zero plotted points.
    expect(screen.getByText(/Accuracy trend across 2 tests/)).toHaveTextContent(
      'Accuracy trend across 2 tests · 2 custom tests not plotted until their score is available',
    );
    expect(screen.getByText(/Not enough scored tests to plot a trend yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Needs Improvement' }));
    expect(screen.getByText('No tests match your search or filter. Custom tests are listed under All Results only.')).toBeInTheDocument();
  });

  it('matches a count-unknown custom attempt only under "All Results", never a grade chip', async () => {
    respond([customAggregate, { ...fullAggregate, session_id: 'f3', overall_score: 40, overall_marks: 32 }]);
    render(<MockTestHistoryPage />);
    await screen.findByText('Custom Test');
    fireEvent.click(screen.getByRole('button', { name: 'Needs Improvement' }));
    // The company attempt (40%, F) is listed; the custom one (inflated F) is not.
    expect(screen.queryByText('Custom Test')).not.toBeInTheDocument();
    expect(screen.getByText('TCS NQT')).toBeInTheDocument();
    expect(screen.getByText(/Showing/)).toHaveTextContent('Showing 1 of 2');
    fireEvent.click(screen.getByRole('button', { name: 'All Results' }));
    expect(screen.getByText('Custom Test')).toBeInTheDocument();
    expect(screen.getByText(/Showing/)).toHaveTextContent('Showing 2 of 2');
  });
});
