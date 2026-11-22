// Bug report: the downloadable report's "Test Type" row showed "Mock Test
// Mock Test" for a custom test, because resolveCompanyInfo's fallback name
// for an unmapped id (e.g. "custom") is already "Mock Test" (mockTestConstants
// FALLBACK_INFO), and the row unconditionally appended " Mock Test" on top of
// whatever name it got, including that fallback itself.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// "Mock Test" alone can appear more than once on the page (headings, labels
// elsewhere) — the row's own value cell, next to the "Test Type" label cell,
// is the one actual assertion target.
const testTypeValue = () => screen.getByText('Test Type').nextElementSibling as HTMLElement;

const nav = vi.hoisted(() => ({ id: 'custom', search: 'parentSession=parent-1' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: nav.id }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  getParentSessionResult: vi.fn(async () => ({
    sections: [{ name: 'Arithmetic', accuracy: 50, correct: 1, wrong: 1, skipped: 0 }],
    strengths: [], improvements: [], time_taken: 120,
  })),
  getSessionById: vi.fn(async () => null),
  getSessionVideoEvaluation: vi.fn(async () => null),
}));

import MockTestResultsPage from '@/app/(interview)/mock-test/results/[id]/page';

describe('results page: report "Test Type" row', { timeout: 60_000 }, () => {
  it('shows a plain "Mock Test" for a custom test, not "Mock Test Mock Test"', async () => {
    nav.id = 'custom';
    render(<MockTestResultsPage />);
    await screen.findByText('Test Type');
    expect(testTypeValue()).toHaveTextContent('Mock Test');
    expect(testTypeValue()).not.toHaveTextContent('Mock Test Mock Test');
  });

  it('still appends "Mock Test" to a real company name', async () => {
    nav.id = 'tcs';
    render(<MockTestResultsPage />);
    await screen.findByText('Test Type');
    expect(testTypeValue()).toHaveTextContent('TCS NQT Mock Test');
  });
});
