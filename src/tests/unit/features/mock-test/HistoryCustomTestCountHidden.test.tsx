// History must not show an inflated question count for a Custom Builder
// attempt. careerbot-api's /mock-test/history sends only aggregates
// (HistoryItemDTO: total_marks / question_count summed over every section row,
// an abandoned/retried ghost section included) and no section rows, so the web
// cannot tell a real 60-question custom attempt from 40 + a ghost section.
// Until careerbot-api#897 sends section_scores, History shows "— questions" for
// a custom attempt. A company (full) attempt keeps its count exactly as before,
// and a custom attempt whose record does carry section rows shows the
// collapsed count. Scores, %, grade are not touched here.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const httpGet = vi.hoisted(() => vi.fn());
vi.mock('@/modules/foundation/http/http', async (orig) => ({
  ...(await orig<typeof import('@/lib/http')>()),
  httpClient: { ...((await orig<typeof import('@/lib/http')>()).httpClient), get: httpGet, post: vi.fn() },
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
    // The score shown is unchanged.
    expect(row).toHaveTextContent('50%');
  });

  it('keeps the count for a full (company) attempt', async () => {
    respond([customAggregate, fullAggregate]);
    render(<MockTestHistoryPage />);
    const row = (await screen.findByText('TCS NQT')).closest('li')!;
    expect(row).toHaveTextContent('80 questions');
    expect(row).not.toHaveTextContent('— questions');
  });

  it('shows the collapsed count for a custom attempt once its record carries section rows', async () => {
    respond([{ ...customAggregate, section_scores: [sectionRow('arithmetic', 15, 5, 0), sectionRow('arithmetic', 0, 0, 20), sectionRow('reasoning', 15, 5, 0)] }]);
    render(<MockTestHistoryPage />);
    const row = (await screen.findByText('Custom Test')).closest('li')!;
    expect(row).toHaveTextContent('40 questions');
  });
});
