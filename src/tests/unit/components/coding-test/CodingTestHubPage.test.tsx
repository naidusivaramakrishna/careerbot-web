import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor, configure, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { DashboardResponse, QuotaResponse } from '@/modules/assessment-runner/coding/types';

// These render whole pages; give them room on a busy CI host.
configure({ asyncUtilTimeout: 10000 });
vi.setConfig({ testTimeout: 300000 });

// ─── Mocks ──────────────────────────────────────────────────────────────────
// PR #745 redesign: the hub's data comes from the Coding Practice dashboard
// (useCodingProgress -> fetchDashboard) and the grading quota. The dashboard
// chrome itself (header, sidebar, footer) is replaced by a marker so the tests
// can see WHERE it is mounted.

const { fetchDashboard, fetchQuota, quota } = vi.hoisted(() => {
  const quota = { current: null as QuotaResponse | null };
  return { fetchDashboard: vi.fn(), fetchQuota: vi.fn(async () => quota.current), quota };
});

vi.mock('@/app/_wiring/DashboardClientLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-chrome">{children}</div>
  ),
}));

vi.mock('@/modules/assessment-runner/kit/OnboardingModal', () => ({
  default: () => null,
}));

vi.mock('@/modules/assessment-runner/coding/api', () => ({
  fetchDashboard: (signal?: AbortSignal) => fetchDashboard(signal),
}));

vi.mock('@/modules/assessment-runner/coding/gradingApi', () => ({
  fetchQuota: () => fetchQuota(),
}));

import CodingPracticeHubPage from '@/app/coding-test/page';
import CodingTestLayout from '@/app/coding-test/layout';

const DASHBOARD: DashboardResponse = {
  languages: [
    { language: 'python', display_name: 'Python', total_problems: 120, user_problems_solved: 5, completion_pct: 4 },
    { language: 'java', display_name: 'Java', total_problems: 80, user_problems_solved: 0, completion_pct: 0 },
    { language: 'cpp', display_name: 'C++', total_problems: 60, user_problems_solved: 2, completion_pct: 3 },
    { language: 'c', display_name: 'C', total_problems: 0, user_problems_solved: 0, completion_pct: 0 },
  ],
  overall_stats: { problems_solved: 7, topics_covered: 3, streak_days: 2 },
};

const lowCredits = (extra: Partial<QuotaResponse> = {}): QuotaResponse =>
  ({ credits_remaining: 2, cost_per_submission: 1, submissions_remaining: 2, plan: 'free', ...extra });

beforeEach(() => {
  fetchDashboard.mockReset();
  fetchDashboard.mockResolvedValue(DASHBOARD);
  fetchQuota.mockClear();
  quota.current = null;
  localStorage.setItem('coding_test_onboarded', '1');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('coding-test hub page', () => {
  it('shows a card per supported language; one with problems links to its language home', async () => {
    render(<CodingPracticeHubPage />);
    for (const [name, slug] of [['Python', 'python'], ['Java', 'java'], ['C++', 'cpp']]) {
      expect(await screen.findByRole('link', { name: `Practice ${name}` })).toHaveAttribute('href', `/coding-test/lang/${slug}`);
    }
    // C has no problems yet: a label, not a link
    expect(screen.getByText('Coming Soon')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Practice C' })).not.toBeInTheDocument();
    expect(fetchDashboard).toHaveBeenCalledTimes(1);
  });

  it('shows the overall progress from the practice dashboard', async () => {
    render(<CodingPracticeHubPage />);
    const solved = (await screen.findByText('Problems Solved')).closest('div') as HTMLElement;
    expect(solved).toHaveTextContent('7');
    expect(screen.getByText('Topics Covered').closest('div')).toHaveTextContent('3');
  });

  it('shows the loading message, then the error with Try again, and Try again loads the progress (other state)', async () => {
    let fail!: (error: unknown) => void;
    fetchDashboard.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    render(<CodingPracticeHubPage />);
    expect(screen.getByText('Loading your practice progress…')).toBeInTheDocument();
    fail(new Error('network'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Coding Practice data could not be loaded');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Problems Solved')).toBeInTheDocument();
    expect(fetchDashboard).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Start Practicing opens the problem list; destinations still pending are plain text, not links', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<CodingPracticeHubPage />);
    expect(await screen.findByRole('link', { name: /Start Practicing/ })).toHaveAttribute('href', '/coding-test/problems');
    for (const label of [/How It Works/, /View All Languages/]) {
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
      const text = screen.getByText(label);
      expect(text.closest('a')).toBeNull();
      expect(text).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(text);
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the responsive columns on the language grid', async () => {
    render(<CodingPracticeHubPage />);
    const python = (await screen.findByText('Python', { selector: 'h3' })).closest('article') as HTMLElement;
    const grid = python.parentElement as HTMLElement;
    expect(grid).toHaveClass('grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-4');
  });

  it('mounts the dashboard chrome around the hub page itself', async () => {
    render(<CodingPracticeHubPage />);
    const chrome = screen.getByTestId('dashboard-chrome');
    expect(chrome).toContainElement(await screen.findByText('Choose a Programming Language'));
  });

  it('keeps the low-credit banner below the fixed 56px dashboard header', async () => {
    quota.current = lowCredits();
    render(<CodingPracticeHubPage />);
    const banner = (await screen.findByText(/AI grading credits remaining/)).closest('div') as HTMLElement;
    expect(banner).toHaveClass('sticky', 'top-14');
    expect(banner).not.toHaveClass('top-0');
    expect(banner).toHaveTextContent('2 AI grading credits remaining');
  });

  it('hides the low-credit banner when practice runs are free, or with 5 or more submissions left (other states)', async () => {
    const settled = async () => {
      await screen.findByText('Problems Solved');
      await waitFor(() => expect(fetchQuota).toHaveBeenCalledTimes(1));
      await act(async () => { await fetchQuota.mock.results[0].value; });
    };
    quota.current = lowCredits({ practice_mode_free: true });
    const { unmount } = render(<CodingPracticeHubPage />);
    await settled();
    expect(screen.queryByText(/AI grading credits remaining/)).not.toBeInTheDocument();
    unmount();

    fetchQuota.mockClear();
    quota.current = lowCredits({ submissions_remaining: 5, credits_remaining: 5 });
    render(<CodingPracticeHubPage />);
    await settled();
    expect(screen.queryByText(/AI grading credits remaining/)).not.toBeInTheDocument();
  });
});

describe('coding-test layout', () => {
  it('does not wrap full-viewport child routes (problems, editor, playground) in the dashboard chrome', () => {
    render(<CodingTestLayout><div data-testid="child-route" /></CodingTestLayout>);
    expect(screen.getByTestId('child-route')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-chrome')).not.toBeInTheDocument();
  });
});
