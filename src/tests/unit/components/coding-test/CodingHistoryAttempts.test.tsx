/**
 * ADO 3202 - "Activity Selection Problem" appeared twice in Graded Submissions,
 * both 100/100, with nothing to tell the two rows apart. The rows are two real
 * submission records (POST /coding-test/submit stores one per Submit), so the
 * fix is to label each row as a distinct attempt and to show the problem's
 * title, which the history endpoint does not send.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import type { HistoryEntry } from '@/modules/assessment-runner/coding/types';

const fetchProgress = vi.fn();
const fetchSubmissions = vi.fn();
const fetchProblems = vi.fn();

vi.mock('@/modules/assessment-runner/coding/gradingApi', () => ({
  fetchProgress: (...a: unknown[]) => fetchProgress(...a),
  fetchSubmissions: (...a: unknown[]) => fetchSubmissions(...a),
  GradingApiError: class GradingApiError extends Error { status = 0; },
}));
vi.mock('@/modules/assessment-runner/coding/api', () => ({
  fetchProblems: (...a: unknown[]) => fetchProblems(...a),
}));

import CodingTestHistoryPage from '@/app/coding-test/history/page';

// What the API really returns: no problem_title, error or grading_result
// (HistoryEntry in careerbot-api grading_schemas.py forbids extra fields).
function row(id: string, slug: string, submittedAt: string, score = 100): HistoryEntry {
  return { submission_id: id, problem_slug: slug, language: 'python', score, submitted_at: submittedAt } as HistoryEntry;
}

function graded(): HTMLElement {
  const heading = screen.getByRole('heading', { name: 'Graded Submissions' });
  return heading.closest('section') as HTMLElement;
}

describe('Graded Submissions attempts (ADO 3202)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchProgress.mockResolvedValue({ summary: { problems_attempted: 0, problems_accepted: 0 }, entries: [] });
    fetchProblems.mockResolvedValue({
      problems: [
        { slug: 'activity-selection-problem', title: 'Activity Selection Problem' },
        { slug: 'two-sum', title: 'Two Sum' },
      ],
    });
  });

  it('labels two submissions of the same problem as attempt 1 and attempt 2', async () => {
    fetchSubmissions.mockResolvedValue({
      entries: [
        row('s3', 'activity-selection-problem', '2026-11-10T10:05:00Z'),
        row('s2', 'two-sum', '2026-11-10T10:03:00Z', 50),
        row('s1', 'activity-selection-problem', '2026-11-10T10:01:00Z'),
      ],
      total: 3, page: 1, page_size: 50,
    });

    render(<CodingTestHistoryPage />);
    await screen.findByRole('heading', { name: 'Graded Submissions' }, { timeout: 15_000 });

    const items = within(graded()).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    // Newest first: the later Activity Selection submission is attempt 2.
    await waitFor(
      () => expect(within(items[0]).getByText('Activity Selection Problem')).toBeInTheDocument(),
      { timeout: 15_000 },
    );
    expect(within(items[0]).getByText('Attempt 2')).toBeInTheDocument();
    expect(within(items[1]).getByText('Two Sum')).toBeInTheDocument();
    expect(within(items[1]).getByText('Attempt 1')).toBeInTheDocument();
    expect(within(items[2]).getByText('Activity Selection Problem')).toBeInTheDocument();
    expect(within(items[2]).getByText('Attempt 1')).toBeInTheDocument();
  });

  it('omits attempt numbers when older submissions are on a page not loaded', async () => {
    fetchSubmissions.mockResolvedValue({
      entries: [row('s9', 'two-sum', '2026-11-10T10:05:00Z')],
      total: 60, page: 1, page_size: 50,
    });

    render(<CodingTestHistoryPage />);
    await screen.findByRole('heading', { name: 'Graded Submissions' }, { timeout: 15_000 });

    expect(within(graded()).queryByText(/^Attempt \d+$/)).not.toBeInTheDocument();
  });

  it('omits attempt numbers for a problem whose submissions share a timestamp', async () => {
    fetchSubmissions.mockResolvedValue({
      entries: [
        row('s3', 'two-sum', '2026-11-10T10:05:00Z'),
        row('s2', 'activity-selection-problem', '2026-11-10T10:01:00Z'),
        row('s1', 'activity-selection-problem', '2026-11-10T10:01:00Z'),
      ],
      total: 3, page: 1, page_size: 50,
    });

    render(<CodingTestHistoryPage />);
    await screen.findByRole('heading', { name: 'Graded Submissions' }, { timeout: 15_000 });

    const items = within(graded()).getAllByRole('listitem');
    expect(within(items[0]).getByText('Attempt 1')).toBeInTheDocument();
    expect(within(items[1]).queryByText(/^Attempt \d+$/)).not.toBeInTheDocument();
    expect(within(items[2]).queryByText(/^Attempt \d+$/)).not.toBeInTheDocument();
  });

  it('omits attempt numbers for a problem with an unparseable timestamp', async () => {
    fetchSubmissions.mockResolvedValue({
      entries: [
        row('s2', 'two-sum', 'not-a-date'),
        row('s1', 'two-sum', '2026-11-10T10:01:00Z'),
      ],
      total: 2, page: 1, page_size: 50,
    });

    render(<CodingTestHistoryPage />);
    await screen.findByRole('heading', { name: 'Graded Submissions' }, { timeout: 15_000 });

    expect(within(graded()).queryByText(/^Attempt \d+$/)).not.toBeInTheDocument();
  });

  it('falls back to the slug when the problem list has no title for it', async () => {
    fetchProblems.mockResolvedValue({ problems: [] });
    fetchSubmissions.mockResolvedValue({
      entries: [row('s1', 'retired-problem', '2026-11-10T10:01:00Z')],
      total: 1, page: 1, page_size: 50,
    });

    render(<CodingTestHistoryPage />);
    await screen.findByRole('heading', { name: 'Graded Submissions' }, { timeout: 15_000 });

    expect(within(graded()).getByText('retired-problem')).toBeInTheDocument();
  });
});
