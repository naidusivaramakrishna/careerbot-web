import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import '@testing-library/jest-dom';

// Renders the real JobsContents component with its network layer and the
// heavy presentational children stubbed out, to cover behaviour that only
// exists inside the component (the Smart Match warm-up retry loop and the
// "Did you apply?" confirmation dialog).

const mockGetSmartMatchedJobs = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/modules/foundation/session-ui/useCurrentUserId', () => ({
  useCurrentUserId: () => ({ userId: 'test-user' }),
}));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));
vi.mock('@/modules/candidate-features/resume-core/doors/jobsApi', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getSmartMatchedJobs: (...args: any[]) => mockGetSmartMatchedJobs(...args),
  getJobById: vi.fn(() => Promise.reject(new Error('not used'))),
  getJobTitleSuggestions: vi.fn(() => Promise.resolve([])),
}));
// Exposes what the right sidebar is handed: how many top picks, and the
// message TopPickCard shows when there are none.
vi.mock('@/modules/b2c/jobs/sidebar/JobsRightSidebar', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ topPicks, topPicksEmptyMessage }: any) => (
    <div data-testid="sidebar-top-picks" data-count={String(topPicks?.length ?? 0)}>
      {topPicks?.length ? null : topPicksEmptyMessage}
    </div>
  ),
}));
const mockLogger = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock('@/modules/foundation/logger/logger', () => ({ default: mockLogger, logger: mockLogger }));
vi.mock('@/modules/b2c/jobs/chat/NancyChat', () => ({ default: () => null }));
// Exposes the "Filters" request count JobsContents hands the sidebar.
vi.mock('@/modules/b2c/jobs/components/JobsFilterSidebar', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ openAllFiltersRequest }: any) => (
    <span data-testid="filters-request">{String(openAllFiltersRequest ?? 0)}</span>
  ),
}));
// Minimal stand-ins that expose the callbacks JobsContents wires up.
vi.mock('@/modules/b2c/jobs/sidebar/JobList', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ jobs, onViewDetails }: any) => (
    <>
      <button type="button" onClick={() => onViewDetails?.(jobs[0])}>view first job</button>
      <span data-testid="first-job-match">{jobs[0]?.matchText ?? ''}</span>
    </>
  ),
}));
vi.mock('@/modules/b2c/jobs/components/JobDetailsInline', () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ({ job, onApplyClick, onBack }: any) => (
    <div>
      <button type="button" onClick={() => onBack?.()}>details back</button>
      <span data-testid="details-applied">{String(job.is_applied)}</span>
      <span data-testid="details-match">{job.matchText}</span>
      <button type="button" onClick={() => onApplyClick?.()}>inline apply</button>
    </div>
  ),
}));

// Records when the page change JobsContents handles has settled.
let pageChangeSettled = false;
vi.mock('@/modules/b2c/jobs/components/Pagination', () => ({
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

import JobsContents from '@/modules/b2c/jobs/components/JobsContents';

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

  // The failed re-poll stays silent on screen, but is still logged with the
  // API error_id so it can be matched to the API's log line.
  it('logs a failed re-poll, with the API error id, while keeping the list', async () => {
    mockLogger.warn.mockClear();
    mockGetSmartMatchedJobs
      .mockResolvedValueOnce(UNSCORED)
      .mockRejectedValue({ response: { status: 502, data: { error: { error_id: 'e-poll' } } } });
    render(<JobsContents />);
    await advance(0);
    await advance(120_000);

    expect(screen.getByText('view first job')).toBeInTheDocument();
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.stringContaining('re-poll failed'),
      expect.objectContaining({ kind: 'server', status: 502, errorId: 'e-poll' }),
    );
  });

  it('keeps polling when a search is submitted while an unscored list is shown', async () => {
    mockGetSmartMatchedJobs.mockImplementation((params: { query?: string }) =>
      Promise.resolve(params.query && mockGetSmartMatchedJobs.mock.calls.length >= 4 ? SCORED : UNSCORED));
    render(<JobsContents />);
    await advance(0);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);

    const input = screen.getByPlaceholderText('Search by title or company...');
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

// A profile with no skills gets the plain job list with `scored: false` and
// `unscored_reason: "no_profile_skills"`. Scores cannot arrive until the user
// adds skills, so the page says so and does not re-poll for them.
describe('JobsContents — Smart Match for a profile with no skills', () => {
  const NO_SKILLS = {
    ...EMPTY_SCORED,
    jobs: [{ job: { id: 'j1', title: 'Software Engineer', company: 'Zepto' }, match: null }],
    total: 1,
    scored: false,
    unscored_reason: 'no_profile_skills',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('lists the jobs with an "add skills" prompt and does not re-poll', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue(NO_SKILLS);
    render(<JobsContents />);
    await advance(0);

    expect(screen.getByText('view first job')).toBeInTheDocument();
    expect(screen.getByText(/aren.t ranked for you yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add Skills' })).toHaveAttribute('href', '/profile');

    await advance(120_000);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(1);
  });

  it('explains the empty state when there are no jobs either', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue({ ...NO_SKILLS, jobs: [], total: 0 });
    render(<JobsContents />);
    await advance(0);

    expect(screen.getByText('Add your skills to use Smart Match')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add Skills in Profile/ })).toHaveAttribute('href', '/profile');
    expect(screen.queryByText('Retry Smart Match')).not.toBeInTheDocument();
  });

  it('keeps polling an unscored list that is not about skills (warm-up)', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue({ ...NO_SKILLS, scored: false, unscored_reason: null });
    render(<JobsContents />);
    await advance(0);
    await advance(120_000);

    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(6);
    expect(screen.queryByText(/aren.t ranked for you yet/)).not.toBeInTheDocument();
  });

  // The bug's own case: jobs are listed, but none is ranked. The sidebar must
  // not present the newest jobs as "Top picks for you"; it says to add skills.
  it('shows the "add your skills" message in the sidebar instead of unranked picks', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue(NO_SKILLS);
    render(<JobsContents />);
    await advance(0);

    expect(screen.getByText('view first job')).toBeInTheDocument();
    const sidebar = screen.getByTestId('sidebar-top-picks');
    expect(sidebar).toHaveAttribute('data-count', '0');
    expect(sidebar).toHaveTextContent('Add your skills in Profile to get personalised picks.');
  });

  it('still fills the sidebar picks for a profile with skills (control)', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue({
      ...NO_SKILLS,
      jobs: [{ job: { id: 'j1', title: 'Software Engineer', company: 'Zepto' }, match: { score: 87, band: 'strong' } }],
      scored: true,
      unscored_reason: null,
    });
    render(<JobsContents />);
    await advance(0);

    expect(screen.getByTestId('sidebar-top-picks')).toHaveAttribute('data-count', '1');
    expect(screen.queryByText(/aren.t ranked for you yet/)).not.toBeInTheDocument();
  });
});

describe('JobsContents — Smart Match load failures say what failed', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the server-error message for a 500, in the toast and the empty state', async () => {
    const { toast } = await import('sonner');
    vi.mocked(toast.error).mockClear();
    mockLogger.error.mockClear();
    mockGetSmartMatchedJobs.mockRejectedValue({ response: { status: 500, data: { error: { error_id: 'e-1' } } } });
    render(<JobsContents />);
    await advance(0);

    const message = 'Smart Match hit a server error. Please try again in a minute.';
    expect(toast.error).toHaveBeenCalledWith(message);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByText('Retry Smart Match')).toBeInTheDocument();
    expect(mockLogger.error).toHaveBeenCalledWith(
      'Smart Match load failed',
      expect.objectContaining({ kind: 'server', status: 500, errorId: 'e-1' }),
    );
  });

  // 403 is a tenant mismatch or a college refusal here, not an expired
  // session: signing in again would not help, so the page must not say so.
  it('does not call a 403 an expired session', async () => {
    const { toast } = await import('sonner');
    vi.mocked(toast.error).mockClear();
    mockGetSmartMatchedJobs.mockRejectedValue({ response: { status: 403, data: { error: { error_code: 'HTTP_403' } } } });
    render(<JobsContents />);
    await advance(0);

    expect(toast.error).toHaveBeenCalledTimes(1);
    const shown = vi.mocked(toast.error).mock.calls[0][0] as string;
    expect(shown).not.toMatch(/session|sign in/i);
    expect(shown).toMatch(/isn.t available on your account/);
    expect(screen.getByText(shown)).toBeInTheDocument();
  });

  it('says the reply could not be read when the response has no job list', async () => {
    const { toast } = await import('sonner');
    vi.mocked(toast.error).mockClear();
    mockGetSmartMatchedJobs.mockResolvedValue({ ...EMPTY_SCORED, jobs: null });
    render(<JobsContents />);
    await advance(0);

    expect(toast.error).toHaveBeenCalledWith(
      "Smart Match got a reply it couldn't read. Please refresh the page; if it keeps happening, report it to support.",
    );
  });

  it('shows the connection message when the request never got a reply', async () => {
    const { toast } = await import('sonner');
    vi.mocked(toast.error).mockClear();
    mockGetSmartMatchedJobs.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }));
    render(<JobsContents />);
    await advance(0);

    expect(toast.error).toHaveBeenCalledWith(
      "Couldn't reach CareerBOT. Please check your internet connection and try again.",
    );
  });
});

// The list and the job details share one scroll container (#jobs-main-scroll).
describe('JobsContents — job details scroll position and the Filters request', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
    mockGetSmartMatchedJobs.mockResolvedValue({
      ...EMPTY_SCORED,
      total: 1,
      jobs: [{ job: { id: 'job-9', title: 'Frontend Engineer', company: 'Acme' }, match: { score: 80 } }],
    });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens details at the top and puts the list back where it was on Back', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    render(<JobsContents />);
    const viewFirst = await screen.findByText('view first job');
    const panel = document.getElementById('jobs-main-scroll') as HTMLElement;
    const scrollTo = vi.fn();
    panel.scrollTo = scrollTo as unknown as typeof panel.scrollTo;
    Object.defineProperty(panel, 'scrollTop', { configurable: true, value: 640 });

    fireEvent.click(viewFirst);
    expect(screen.getByTestId('details-match')).toBeInTheDocument();
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });

    fireEvent.click(screen.getByText('details back'));
    expect(await screen.findByText('view first job')).toBeInTheDocument();
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 640 });
  });

  it('shows new results from the top when searching from a job\'s details', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    render(<JobsContents />);
    const viewFirst = await screen.findByText('view first job');
    const panel = document.getElementById('jobs-main-scroll') as HTMLElement;
    const scrollTo = vi.fn();
    panel.scrollTo = scrollTo as unknown as typeof panel.scrollTo;

    fireEvent.click(viewFirst);
    scrollTo.mockClear();
    const input = screen.getByPlaceholderText('Search by title or company...');
    fireEvent.change(input, { target: { value: 'engineer' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByText('view first job')).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
  });

  // The search card's Filters button bumps the request; the sidebar is not
  // rendered while details are open and gets the same count back on Back
  // (JobsFilterSidebar itself ignores that old count: JobsPageRedesign.test.tsx).
  it('hides Filters while details are open and keeps the request count across Back', async () => {
    render(<JobsContents />);
    await screen.findByText('view first job');
    expect(screen.getByTestId('filters-request')).toHaveTextContent('0');

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByTestId('filters-request')).toHaveTextContent('1');

    fireEvent.click(screen.getByText('view first job'));
    expect(screen.queryByTestId('filters-request')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Filters' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('details back'));
    expect(await screen.findByTestId('filters-request')).toHaveTextContent('1');
  });
});

describe('JobsContents — add-skills popup for a profile with no skills', () => {
  const NO_SKILLS = {
    ...EMPTY_SCORED,
    jobs: [{ job: { id: 'j1', title: 'Software Engineer', company: 'Zepto' }, match: null }],
    total: 1,
    scored: false,
    unscored_reason: 'no_profile_skills',
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    mockGetSmartMatchedJobs.mockReset();
    mockGetSmartMatchedJobs.mockResolvedValue(NO_SKILLS);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  // The card is a labelled region; screen readers hear it through a polite live region that is mounted
  // before the prompt opens (not an alert: it carries buttons and is not urgent).
  const popup = () => screen.queryByRole('region', { name: 'Get your match score for every job' });
  const announcer = () => screen.getByTestId('add-skills-announcer');

  it('shows once and closes itself after 5 seconds', async () => {
    render(<JobsContents />);
    await advance(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(popup()).toHaveTextContent('Add your skills to your profile');

    await advance(4_900);
    expect(popup()).toBeInTheDocument();
    await advance(200);
    expect(popup()).not.toBeInTheDocument();

    // A new search refetches the same no-skills list: no second popup.
    const input = screen.getByPlaceholderText('Search by title or company...');
    fireEvent.change(input, { target: { value: 'engineer' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await advance(0);
    expect(mockGetSmartMatchedJobs).toHaveBeenCalledTimes(2);
    expect(popup()).not.toBeInTheDocument();
  });

  // WCAG 2.2.1: it must not close under someone reading it or about to press one of its buttons.
  it('waits while the pointer is over it, then closes 5 seconds after the pointer leaves', async () => {
    render(<JobsContents />);
    await advance(0);
    await advance(3_000);
    fireEvent.mouseEnter(popup() as HTMLElement);
    await advance(10_000);
    expect(popup()).toBeInTheDocument();

    fireEvent.mouseLeave(popup() as HTMLElement);
    await advance(4_900);
    expect(popup()).toBeInTheDocument();
    await advance(200);
    expect(popup()).not.toBeInTheDocument();
  });

  it('waits while keyboard focus is inside it, including moves between its buttons', async () => {
    render(<JobsContents />);
    await advance(0);
    const box = popup() as HTMLElement;
    const close = within(box).getByRole('button', { name: 'Close' });
    const addSkills = within(box).getByRole('button', { name: /Add Skills/ });
    fireEvent.focus(close);
    await advance(6_000);
    fireEvent.blur(close, { relatedTarget: addSkills });
    fireEvent.focus(addSkills);
    await advance(6_000);
    expect(popup()).toBeInTheDocument();

    fireEvent.blur(addSkills, { relatedTarget: document.body });
    await advance(4_900);
    expect(popup()).toBeInTheDocument();
    await advance(200);
    expect(popup()).not.toBeInTheDocument();
  });

  it('announces itself through a live region that is mounted before it opens', async () => {
    render(<JobsContents />);
    // Mounted (and empty) before the no-skills response arrives, so adding text to it is announced.
    expect(announcer()).toHaveAttribute('role', 'status');
    expect(announcer()).toBeEmptyDOMElement();
    await advance(0);
    expect(popup()).toBeInTheDocument();
    // The gist in other words, not the prompt's own title and text, so a screen reader reading through
    // the page meets those once (in the prompt), not twice.
    const cue = 'Tip: add your skills in Profile to see a match score for every job.';
    expect(announcer()).toHaveTextContent(cue);
    await advance(4_900);
    expect(popup()).toBeInTheDocument();
    expect(announcer()).toHaveTextContent(cue);
    expect(screen.getAllByText('Get your match score for every job', { exact: false })).toHaveLength(1);
    expect(screen.getAllByText("Add your skills to your profile and we'll rank these jobs", { exact: false })).toHaveLength(1);
    await advance(200);
    expect(popup()).not.toBeInTheDocument();
    expect(announcer()).toBeEmptyDOMElement();
  });

  it('closes on its Close button', async () => {
    render(<JobsContents />);
    await advance(0);
    fireEvent.click(within(popup() as HTMLElement).getByRole('button', { name: 'Close' }));
    expect(popup()).not.toBeInTheDocument();
  });

  it('does not show when the profile has skills', async () => {
    mockGetSmartMatchedJobs.mockResolvedValue({ ...NO_SKILLS, scored: true, unscored_reason: null });
    render(<JobsContents />);
    await advance(0);
    expect(popup()).not.toBeInTheDocument();
  });
});
