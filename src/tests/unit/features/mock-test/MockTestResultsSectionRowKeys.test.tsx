// The result mapper (collapseDuplicateSectionScores) deliberately keeps two
// sections that share a display name: two engaged rows with different
// section_ids both named 'Aptitude', or rows with no name at all, which the
// mapper shows as 'Unknown'. The Results page keyed every section list (the
// on-screen breakdown table and cards, and the downloadable report's section
// and skill tables) by that name, so such rows got duplicate React keys and
// React could reuse or drop the wrong row when the result updated. Each
// mapped row now carries a unique row_key, and every list keys by it.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ id: 'tcs', search: 'parentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: nav.id }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

// The REAL mapper runs: only the HTTP response is faked.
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
import { getParentSessionResult } from '@/modules/candidate-features/practice/mockTestApi';

const sectionScores = [
  { section_id: 'quant-1', section_name: 'Aptitude', correct: 8, wrong: 2, skipped: 0, total: 10 },
  { section_id: 'quant-2', section_name: 'Aptitude', correct: 3, wrong: 7, skipped: 0, total: 10 },
  { correct: 4, wrong: 1, skipped: 0, total: 5 },
  { section_name: '', correct: 1, wrong: 4, skipped: 0, total: 5 },
];

const duplicateKeyWarnings = (calls: unknown[][]) =>
  calls.filter(args => args.some(a => typeof a === 'string' && /same key/i.test(a)));

describe('results page: retained sections that share a name get unique row keys', { timeout: 60_000 }, () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('the mapper gives every retained row a distinct row_key, even when names repeat', async () => {
    httpPost.mockResolvedValue({ data: { section_scores: sectionScores, questions: [] } });
    const result = await getParentSessionResult('parent-1');
    const rows = result.sections ?? [];
    expect(rows.map(s => s.name)).toEqual(['Aptitude', 'Aptitude', 'Unknown', 'Unknown']);
    const keys = rows.map(s => s.row_key);
    expect(keys.every(k => typeof k === 'string' && k.length > 0)).toBe(true);
    expect(new Set(keys).size).toBe(rows.length);
    // Stable for the same payload (keys must not change between fetches).
    const again = await getParentSessionResult('parent-1');
    expect((again.sections ?? []).map(s => s.row_key)).toEqual(keys);
  });

  it('renders all four rows with their own values and no duplicate-key warning', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    httpPost.mockResolvedValue({ data: { section_scores: sectionScores, questions: [] } });
    render(<MockTestResultsPage />);
    await screen.findByText('Detailed Breakdown', {}, { timeout: 20_000 });

    expect(duplicateKeyWarnings(consoleError.mock.calls)).toEqual([]);

    // The downloadable report's section table: both Aptitude rows and both
    // Unknown rows, each with its own score.
    const pdfPage = screen.getByText('Mock Test Assessment Report').closest('div') as HTMLElement;
    const aptitudeRows = within(pdfPage).getAllByText('Aptitude').map(c => c.closest('tr')?.textContent ?? '');
    expect(aptitudeRows.some(t => t.includes('80%'))).toBe(true);
    expect(aptitudeRows.some(t => t.includes('30%'))).toBe(true);
    expect(within(pdfPage).getAllByText('Unknown').length).toBeGreaterThanOrEqual(2);
  });
});
