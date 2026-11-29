// Bug report: the Section Breakdown table's sub-label under each section name
// was hard-coded by section name ("Aptitude" always showed "DI, permutations"),
// regardless of which topic the student actually picked in the Custom Builder.
// It must now reflect the real topic tested, derived from the per-question
// subcategory data the backend sends, and fall back to "All topics" when no
// single topic applies (a company test, or nothing picked).
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const nav = vi.hoisted(() => ({ search: 'parentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom' }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

// Exercises the real getParentSessionResult -> mapRawResult pipeline, mocking
// only the HTTP layer underneath it — the bug is in that mapping, so it must
// run for real here rather than being mocked away.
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

describe('results page: Section Breakdown shows the real topic, not a hard-coded guess', { timeout: 60_000 }, () => {
  it("shows the one topic a custom section's questions actually came from", async () => {
    httpPost.mockResolvedValue({
      data: {
        section_scores: [{ section_name: 'Aptitude', section_id: 'sec-1', correct: 1, wrong: 0, skipped: 0, total: 1 }],
        questions: [
          { question_id: 'q1', section_id: 'sec-1', subcategory: 'Arithmetic Progression', question_text: 'x', options: [], user_answer: 'A', correct_answer: 'A', is_correct: true },
        ],
      },
    });
    render(<MockTestResultsPage />);
    expect(await screen.findByText('Arithmetic Progression', {}, { timeout: 20_000 })).toBeInTheDocument();
    expect(screen.queryByText('DI, permutations')).not.toBeInTheDocument();
  });

  it('falls back to "All topics" when the section spans more than one topic (e.g. a company test)', async () => {
    httpPost.mockResolvedValue({
      data: {
        section_scores: [{ section_name: 'Aptitude', section_id: 'sec-1', correct: 1, wrong: 1, skipped: 0, total: 2 }],
        questions: [
          { question_id: 'q1', section_id: 'sec-1', subcategory: 'Arithmetic Progression', question_text: 'x', options: [], user_answer: 'A', correct_answer: 'A', is_correct: true },
          { question_id: 'q2', section_id: 'sec-1', subcategory: 'Geometric Progression', question_text: 'y', options: [], user_answer: 'A', correct_answer: 'B', is_correct: false },
        ],
      },
    });
    render(<MockTestResultsPage />);
    expect(await screen.findByText('All topics', {}, { timeout: 20_000 })).toBeInTheDocument();
    expect(screen.queryByText('DI, permutations')).not.toBeInTheDocument();
  });
});
