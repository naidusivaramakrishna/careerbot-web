import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom';

// Renders the real JobsContents component with its network layer and the
// heavy presentational children stubbed out, to cover behaviour that only
// exists inside the component (the Smart Match warm-up retry loop and the
// "Did you apply?" confirmation dialog).

const mockGetSmartMatchedJobs = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/useCurrentUserId', () => ({
  useCurrentUserId: () => ({ userId: 'test-user' }),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
vi.mock('@/api/jobsApi', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getSmartMatchedJobs: (...args: any[]) => mockGetSmartMatchedJobs(...args),
  getJobById: vi.fn(() => Promise.reject(new Error('not used'))),
  getJobTitleSuggestions: vi.fn(() => Promise.resolve([])),
}));
vi.mock('@/app/(jobs)/jobslogin/_components/sidebar/JobsRightSidebar', () => ({ default: () => null }));
vi.mock('@/app/(jobs)/jobslogin/_components/chat/NancyChat', () => ({ default: () => null }));
vi.mock('@/app/(jobs)/jobslogin/_components/JobsFilterSidebar', () => ({ default: () => null }));
// Minimal stand-ins that expose the callbacks JobsContents wires up.
vi.mock('@/app/(jobs)/jobslogin/_components/sidebar/JobList', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ jobs, onViewDetails }: any) => (
    <>
      <button type="button" onClick={() => onViewDetails?.(jobs[0])}>view first job</button>
      <span data-testid="first-job-match">{jobs[0]?.matchText ?? ''}</span>
    </>
  ),
}));
vi.mock('@/app/(jobs)/jobslogin/_components/JobDetailsInline', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ job, onApplyClick }: any) => (
    <div>
      <span data-testid="details-applied">{String(job.is_applied)}</span>
      <span data-testid="details-match">{job.matchText}</span>
      <button type="button" onClick={() => onApplyClick?.()}>inline apply</button>
    </div>
  ),
}));

// Records when the page change JobsContents handles has settled.
let pageChangeSettled = false;
vi.mock('@/app/(jobs)/jobslogin/_components/Pagination', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ onPageChange }: any) => (
    <button
      type="button"
      onClick={() => {
        pageChangeSettled = false;
        Promise.resolve(onPageChange(2)).then(() => {
          pageChangeSettled = true;
        });
      }}
    >
      next page
    </button>
  ),
}));

import JobsContents from '@/app/(jobs)/jobslogin/_components/JobsContents';

const EMPTY_SCORED = {
  jobs: [],
  total: 0,
  skip: 0,
  limit: 50,
  cache_hit: true,
  computed_in_ms: 5,
  scorer_version: 1,
  profile_version: 1,
};

// Lets pending promise callbacks and any timers due within `ms` run.
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('JobsContents — Smart Match warm-up retry loop', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
    mockGetSmartMatchedJobs.mockResolvedValue(EMPTY_SCORED);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // force_refresh is reserved for the explicit "Retry Smart Match" button
  // (see the comment on fetchSmartMatchedJobs). The automatic retries must
  // not send it.
  it('never sends force_refresh on the automatic retries', async () => {
    render(<JobsContents />);
    await advance(0);
    // Run the whole retry schedule (4s + 8s + 15s + 25s + 40s = 92s) and then some.
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(6);
    for (const [params] of mockGetSmartMatchedJobs.mock.calls) {
      expect(params).not.toHaveProperty('force_refresh');
    }
  });

  it('stops calling the backend once the component unmounts', async () => {
    const { unmount } = render(<JobsContents />);
    await advance(0);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);

    unmount();
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);
  });

  // /jobs/scored lists every job but answers `match: null` for each one while the
  // profile has no analysis yet. That used to throw on `item.match.score`, which
  // was reported as "Could not load Smart Match jobs" and listed nothing.
  it('lists jobs that come back without a score instead of failing the load', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue({
      ...EMPTY_SCORED,
      jobs: [{ job: { id: 'j1', title: 'Software Engineer', company: 'Zepto' }, match: null }],
      total: 1,
    });
    render(<JobsContents />);
    await advance(0);

    expect(screen.getByText('view first job')).toBeInTheDocument();
    const { toast } = await import('sonner');
    expect(toast.error).not.toHaveBeenCalled();
  });

  // An unscored list is the backend's answer while the profile has nothing to
  // score against yet (e.g. its analysis is still finishing). It is shown at
  // once, but the first page keeps polling on the warm-up delays so the scores
  // replace it in the same session.
  const UNSCORED = {
    ...EMPTY_SCORED,
    jobs: [{ job: { id: 'j1', title: 'Software Engineer', company: 'Zepto' }, match: null }],
    total: 1,
  };
  const SCORED = {
    ...EMPTY_SCORED,
    jobs: [{ job: { id: 'j1', title: 'Software Engineer', company: 'Zepto' }, match: { score: 87, band: 'strong' } }],
    total: 1,
  };

  it('shows an unscored list at once and replaces it when the scores arrive', async () => {
    mockGetSmartMatchedJobs.mockResolvedValueOnce(UNSCORED).mockResolvedValue(SCORED);
    render(<JobsContents />);
    await advance(0);
    expect(screen.getByText('view first job')).toBeInTheDocument();
    expect(screen.getByTestId('first-job-match')).toHaveTextContent('Match');

    await advance(4000);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('first-job-match')).toHaveTextContent('87% match');

    // Scored: the polling stops.
    await advance(120_000);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(2);
  });

  it('keeps polling an unscored list on the same schedule, without sending force_refresh', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue(UNSCORED);
    render(<JobsContents />);
    await advance(0);
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(6);
    for (const [params] of mockGetSmartMatchedJobs.mock.calls) {
      expect(params).not.toHaveProperty('force_refresh');
    }
    expect(screen.getByText('view first job')).toBeInTheDocument();
  });

  it('keeps the unscored list, with no error toast, when a re-poll fails', async () => {
    const { toast } = await import('sonner');
    vi.mocked(toast.error).mockClear();
    mockGetSmartMatchedJobs.mockResolvedValueOnce(UNSCORED).mockRejectedValue(new Error('network'));
    render(<JobsContents />);
    await advance(0);
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(2);
    expect(screen.getByText('view first job')).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('keeps polling when a search is submitted while an unscored list is shown', async () => {
    mockGetSmartMatchedJobs.mockImplementation((params: { query?: string }) =>
      Promise.resolve(params.query && mockGetSmartMatchedJobs.mock.calls.length >= 4 ? SCORED : UNSCORED));
    render(<JobsContents />);
    await advance(0);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);

    const input = screen.getByPlaceholderText('Search by title or company');
    fireEvent.change(input, { target: { value: 'engineer' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await advance(0);
    const searched = () => mockGetSmartMatchedJobs.mock.calls.filter(([p]) => p.query === 'engineer').length;
    expect(searched()).toBe(1);

    await advance(4000);
    await advance(8000);
    expect(searched()).toBe(3);
    expect(screen.getByTestId('first-job-match')).toHaveTextContent('87% match');

    // The superseded unfiltered run never polls again, and a scored answer ends the new one.
    const total = mockGetSmartMatchedJobs.mock.calls.length;
    await advance(120_000);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(total);
    expect(mockGetSmartMatchedJobs.mock.calls.filter(([p]) => !p.query)).toHaveLength(1);
  });

  it('settles a page change once an unscored page is shown, and polls that page', async () => {
    mockGetSmartMatchedJobs.mockImplementation((params: { skip?: number }) =>
      Promise.resolve(params.skip ? { ...UNSCORED, total: 120, skip: params.skip } : { ...SCORED, total: 120 }));
    // jsdom has no element scrolling; handleMatchedPageChange scrolls the results panel.
    Element.prototype.scrollTo = vi.fn() as never;
    try {
      render(<JobsContents />);
      await advance(0);

      fireEvent.click(screen.getByText('next page'));
      await advance(0);
      expect(pageChangeSettled).toBe(true);
      expect(screen.getByTestId('first-job-match')).toHaveTextContent('Match');

      await advance(4000);
      expect(mockGetSmartMatchedJobs.mock.calls.filter(([p]) => p.skip === 50)).toHaveLength(2);
    } finally {
      delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
    }
  });

  it('gives an open details pane the score when it arrives, even a score of 0', async () => {
    mockGetSmartMatchedJobs.mockResolvedValueOnce(UNSCORED).mockResolvedValue({
      ...SCORED,
      jobs: [{ job: SCORED.jobs[0].job, match: { score: 0, band: 'low' } }],
    });
    render(<JobsContents />);
    await advance(0);
    fireEvent.click(screen.getByText('view first job'));
    await advance(4000);
    expect(screen.getByTestId('details-match')).toHaveTextContent('0% match');
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(2);
  });

  it('stops polling an unscored list once the component unmounts', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue(UNSCORED);
    const { unmount } = render(<JobsContents />);
    await advance(0);
    unmount();
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);
  });

  it('gives an open details pane the score when it arrives', async () => {
    mockGetSmartMatchedJobs.mockResolvedValueOnce(UNSCORED).mockResolvedValue(SCORED);
    render(<JobsContents />);
    await advance(0);
    fireEvent.click(screen.getByText('view first job'));
    expect(screen.getByTestId('details-match')).toHaveTextContent('Match');

    await advance(4000);
    expect(screen.getByTestId('details-match')).toHaveTextContent('87% match');
  });

  it('does not poll again once the first answer is scored (control)', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue(SCORED);
    render(<JobsContents />);
    await advance(0);
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('first-job-match')).toHaveTextContent('87% match');
  });
  // Each test renders the whole page and runs ~2 minutes of fake time. On a
  // loaded CI runner that can pass vitest's 5s default, and once a test is cut
  // off mid-act() every later render in this file fails too (seen on CI).
  // Timing is all fake, so a longer budget hides nothing.
}, 300_000);

describe('JobsContents — "Did you apply?" dialog keyboard handling', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
    // Keep Smart Match pending; this suite only exercises the dialog.
    mockGetSmartMatchedJobs.mockReturnValue(new Promise(() => {}));
    // A pending apply in sessionStorage + a visible tab opens the dialog on mount.
    sessionStorage.setItem(
      'pendingApplyJob',
      JSON.stringify({ id: 'job-1', title: 'Frontend Engineer', company: 'Acme', url: 'https://careers.example.com/1' }),
    );
  });
  afterEach(() => {
    cleanup();
  });

  // fireEvent.keyDown returns false when a handler called preventDefault(),
  // which is what stops a browser from activating a focused button on
  // Enter/Space.
  it('does not cancel Enter/Space on the dialog buttons, and Enter does not dismiss it', async () => {
    render(<JobsContents />);
    const yes = await screen.findByText('Yes, I applied!');
    const no = screen.getByText(/No, I didn/);

    expect(fireEvent.keyDown(yes, { key: 'Enter' })).toBe(true);
    expect(fireEvent.keyDown(yes, { key: ' ' })).toBe(true);
    expect(fireEvent.keyDown(no, { key: 'Enter' })).toBe(true);
    expect(screen.getByText('Did you apply?')).toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    render(<JobsContents />);
    const yes = await screen.findByText('Yes, I applied!');
    fireEvent.keyDown(yes, { key: 'Escape' });
    expect(screen.queryByText('Did you apply?')).not.toBeInTheDocument();
  });
});

describe('JobsContents — confirming an application from the inline details panel', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
    mockGetSmartMatchedJobs.mockResolvedValue({
      ...EMPTY_SCORED,
      total: 1,
      jobs: [{ job: { id: 'job-9', title: 'Frontend Engineer', company: 'Acme', url: 'https://careers.example.com/9' }, match: { score: 80 } }],
    });
  });
  afterEach(() => {
    cleanup();
  });

  it('marks the open job as applied only after "Yes, I applied!"', async () => {
    render(<JobsContents />);
    fireEvent.click(await screen.findByText('view first job'));
    expect(screen.getByTestId('details-applied')).toHaveTextContent('false');

    // Clicking the external Apply link marks a pending apply; returning to
    // the tab (window focus) opens the confirmation dialog.
    fireEvent.click(screen.getByText('inline apply'));
    expect(screen.getByTestId('details-applied')).toHaveTextContent('false');
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    fireEvent.click(await screen.findByText('Yes, I applied!'));

    expect(screen.getByTestId('details-applied')).toHaveTextContent('true');
    expect(screen.queryByText('Did you apply?')).not.toBeInTheDocument();
  });
});
