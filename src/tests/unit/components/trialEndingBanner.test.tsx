/**
 * T13: the trial-ending banner.
 *
 * GET /context reports tier "trial" and trial_days_remaining (whole days,
 * rounded up). From the 7-day email on (count <= 8: the rounded-up count is
 * the email's calendar number or one more) the placement officer sees "Your
 * free trial ends within N days" with who to contact; it turns stronger from
 * the 1-day email on (count <= 2). The context is re-read on focus /
 * visibility (throttled) and on an interval, so it does not go stale. Never for a paid college, never once the college is read-only
 * (the TRIAL_ENDED read-only banner takes over), never invented from a missing
 * count, and only for the CPO (HOD / faculty / students cannot act on it).
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/college/institution/api/institutionApi', async () => {
  const actual = await vi.importActual<typeof import('@/modules/college/institution/api/institutionApi')>('@/modules/college/institution/api/institutionApi');
  return {
    ...actual,
    listMemberships: vi.fn(),
    createInstitutionSession: vi.fn(),
    getInstitutionContext: vi.fn(),
    onInstitutionReadOnly: vi.fn(() => () => {}),
    onInstitutionSessionStale: vi.fn(() => () => {}),
  };
});

import { getInstitutionContext, listMemberships } from '@/modules/college/institution/api/institutionApi';
import {
  CONTEXT_REFRESH_INTERVAL_MS,
  CONTEXT_REFRESH_MIN_GAP_MS,
  InstitutionProvider,
  trialEndingDaysFromContext,
  useInstitution,
} from '@/modules/college/institution/context/InstitutionContext';
import { TrialEndingBanner } from '@/app/institution/_components/TrialEndingBanner';
import { setInstitutionSession } from '@/modules/college/institution/lib/institutionSession';
import {
  TRIAL_ENDING_URGENT_DAYS,
  TRIAL_ENDING_WARN_DAYS,
  trialEndingBanner,
} from '@/modules/college/institution/lib/institutionMessages';

afterEach(cleanup);

describe('trialEndingDaysFromContext', () => {
  const trial = (days: unknown, extra: Record<string, unknown> = {}) =>
    ({ writable: true, tier: 'trial', trial_days_remaining: days, ...extra }) as never;

  it.each([
    [8, 8],
    [7, 7],
    [3, 3],
    [1, 1],
    [0, 0],
  ])('a running trial with %s day(s) left shows %s', (days, expected) => {
    expect(trialEndingDaysFromContext(trial(days))).toBe(expected);
  });

  it('shows from the 7-day email morning (count 8), not before', () => {
    expect(TRIAL_ENDING_WARN_DAYS).toBe(8);
    expect(trialEndingDaysFromContext(trial(9))).toBeNull();
    expect(trialEndingDaysFromContext(trial(14))).toBeNull();
  });

  it.each([
    ['a paid college', trial(null, { tier: 'paid' })],
    ['a paid college with a stray count', trial(3, { tier: 'paid' })],
    ['an ended trial (free tier)', trial(null, { tier: 'free' })],
    ['a read-only college', trial(2, { writable: false })],
    ['an older server with no tier', trial(2, { tier: undefined })],
    ['a missing count', trial(undefined)],
    ['a null count', trial(null)],
    ['a non-numeric count', trial('3')],
    ['a negative count', trial(-1)],
    ['a non-finite count', trial(Number.NaN)],
  ])('is null for %s', (_label, ctx) => {
    expect(trialEndingDaysFromContext(ctx)).toBeNull();
  });
});

describe('the copy', () => {
  it('says "within" the rounded-up days, and who to contact', () => {
    expect(trialEndingBanner(5)).toEqual({
      title: 'Your free trial ends within 5 days.',
      body: 'After that your college becomes read-only until it is activated — contact your CareerBOT account manager.',
    });
    expect(trialEndingBanner(1).title).toBe('Your free trial ends within 1 day.');
    expect(trialEndingBanner(0).title).toBe('Your free trial ends today.');
  });

  it('never contradicts the 7-day email on its morning', () => {
    // T31 trial, last day 20 Nov, ends 21 Nov 00:00 IST. At 09:00 IST on
    // 13 Nov the email says "in 7 days"; the server rounds 7d 15h up to 8.
    const ends = Date.UTC(2026, 10, 20, 18, 30);   // 21 Nov 00:00 IST
    const now = Date.UTC(2026, 10, 13, 3, 30);     // 13 Nov 09:00 IST
    const serverCount = Math.ceil((ends - now) / 86_400_000);
    expect(serverCount).toBe(8);
    expect(trialEndingDaysFromContext(
      { writable: true, tier: 'trial', trial_days_remaining: serverCount } as never,
    )).toBe(8);
    expect(trialEndingBanner(serverCount).title).toBe('Your free trial ends within 8 days.');
  });
});

describe('TrialEndingBanner', () => {
  it('is a calm status strip for most of the week', () => {
    render(<TrialEndingBanner daysLeft={3} />);
    const bar = screen.getByRole('status');
    expect(bar).toHaveTextContent('Your free trial ends within 3 days.');
    expect(bar).toHaveTextContent('contact your CareerBOT account manager');
    expect(bar).toHaveAttribute('data-urgent', 'false');
    expect(bar.className).toContain('bg-amber-50');
  });

  it('is stronger from the 1-day email on (count 2)', () => {
    expect(TRIAL_ENDING_URGENT_DAYS).toBe(2);
    render(<TrialEndingBanner daysLeft={2} />);
    const bar = screen.getByRole('status');
    expect(bar).toHaveAttribute('data-urgent', 'true');
    expect(bar.className).toContain('bg-red-50');
    expect(bar.className).not.toContain('bg-amber-50');
  });
});

describe('the provider reads the count from GET /context', () => {
  function Probe() {
    const { trialDaysRemaining, readOnlyReason } = useInstitution();
    return (
      <div>
        <span data-testid="days">{String(trialDaysRemaining)}</span>
        <span data-testid="ro">{String(readOnlyReason)}</span>
      </div>
    );
  }

  beforeEach(() => {
    sessionStorage.clear();
    setInstitutionSession({
      access_token: 't', token_type: 'bearer', institution_id: 'vit',
      role: 'cpo', membership_id: 'm1',
    });
    vi.mocked(listMemberships).mockResolvedValue([
      { membership_id: 'm1', institution_id: 'vit', role: 'cpo' } as never,
    ]);
  });

  it('a trial ending in 3 days', async () => {
    vi.mocked(getInstitutionContext).mockResolvedValue({
      writable: true, tier: 'trial', trial_days_remaining: 3,
    } as never);
    render(<InstitutionProvider><Probe /></InstitutionProvider>);
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('3'));
    expect(screen.getByTestId('ro').textContent).toBe('null');
  });

  it('an ended trial: read-only, no countdown', async () => {
    vi.mocked(getInstitutionContext).mockResolvedValue({
      writable: false, subscription_status: 'expired', tier: 'free',
      trial_days_remaining: null,
    } as never);
    render(<InstitutionProvider><Probe /></InstitutionProvider>);
    await waitFor(() => expect(screen.getByTestId('ro').textContent).toBe('TRIAL_ENDED'));
    expect(screen.getByTestId('days').textContent).toBe('null');
  });

  it('a failed context read shows nothing (advisory only)', async () => {
    vi.mocked(getInstitutionContext).mockRejectedValue(new Error('network'));
    render(<InstitutionProvider><Probe /></InstitutionProvider>);
    await waitFor(() => expect(getInstitutionContext).toHaveBeenCalled());
    expect(screen.getByTestId('days').textContent).toBe('null');
  });
});

describe('the context is re-read while the tab stays open', () => {
  function Probe() {
    const { trialDaysRemaining, readOnlyReason } = useInstitution();
    return (
      <div>
        <span data-testid="days">{String(trialDaysRemaining)}</span>
        <span data-testid="ro">{String(readOnlyReason)}</span>
      </div>
    );
  }

  let visibility: 'visible' | 'hidden' = 'visible';

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(getInstitutionContext).mockReset();
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true, get: () => visibility,
    });
    sessionStorage.clear();
    setInstitutionSession({
      access_token: 't', token_type: 'bearer', institution_id: 'vit',
      role: 'cpo', membership_id: 'm1',
    });
    vi.mocked(listMemberships).mockResolvedValue([
      { membership_id: 'm1', institution_id: 'vit', role: 'cpo' } as never,
    ]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const trialCtx = (days: number) =>
    ({ writable: true, tier: 'trial', trial_days_remaining: days }) as never;

  async function mounted(first: unknown) {
    vi.mocked(getInstitutionContext).mockResolvedValueOnce(first as never);
    render(<InstitutionProvider><Probe /></InstitutionProvider>);
    await waitFor(() => expect(getInstitutionContext).toHaveBeenCalledTimes(1));
  }

  it('the interval picks up the trial entering its last week', async () => {
    await mounted(trialCtx(9));
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('null'));
    vi.mocked(getInstitutionContext).mockResolvedValue(trialCtx(8));
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_INTERVAL_MS); });
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('8'));
  });

  it('a paid conversion clears the banner on focus', async () => {
    await mounted(trialCtx(3));
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('3'));
    vi.mocked(getInstitutionContext).mockResolvedValue(
      { writable: true, tier: 'paid', trial_days_remaining: null } as never);
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_MIN_GAP_MS); });
    await act(async () => { fireEvent.focus(window); });
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('null'));
  });

  it('an expiry swaps the countdown for read-only when the tab comes back', async () => {
    await mounted(trialCtx(1));
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('1'));
    vi.mocked(getInstitutionContext).mockResolvedValue({
      writable: false, subscription_status: 'expired', tier: 'free',
      trial_days_remaining: null,
    } as never);
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_MIN_GAP_MS); });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await waitFor(() => expect(screen.getByTestId('ro').textContent).toBe('TRIAL_ENDED'));
    expect(screen.getByTestId('days').textContent).toBe('null');
  });

  it('an activation while the tab is open clears read-only on the next re-read', async () => {
    await mounted({
      writable: false, subscription_status: 'expired', tier: 'free',
      trial_days_remaining: null,
    });
    await waitFor(() => expect(screen.getByTestId('ro').textContent).toBe('TRIAL_ENDED'));
    vi.mocked(getInstitutionContext).mockResolvedValue(
      { writable: true, subscription_status: 'active', tier: 'paid', trial_days_remaining: null } as never);
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_MIN_GAP_MS); });
    await act(async () => { fireEvent.focus(window); });
    await waitFor(() => expect(screen.getByTestId('ro').textContent).toBe('null'));
  });

  it('focus is throttled to once a minute', async () => {
    await mounted(trialCtx(3));
    vi.mocked(getInstitutionContext).mockResolvedValue(trialCtx(3));
    await act(async () => { fireEvent.focus(window); });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(getInstitutionContext).toHaveBeenCalledTimes(1);
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_MIN_GAP_MS); });
    await act(async () => { fireEvent.focus(window); });
    await act(async () => { fireEvent.focus(window); });
    expect(getInstitutionContext).toHaveBeenCalledTimes(2);
  });

  it('a hidden tab is not polled, and nothing is asked twice at once', async () => {
    await mounted(trialCtx(3));
    visibility = 'hidden';
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_INTERVAL_MS * 2); });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(getInstitutionContext).toHaveBeenCalledTimes(1);
    // A slow answer: further triggers while it is pending do not overlap.
    visibility = 'visible';
    let release: (v: unknown) => void = () => {};
    vi.mocked(getInstitutionContext).mockReturnValue(
      new Promise((res) => { release = res; }) as never);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(getInstitutionContext).toHaveBeenCalledTimes(2);
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_INTERVAL_MS); });
    expect(getInstitutionContext).toHaveBeenCalledTimes(2);
    await act(async () => { release(trialCtx(2)); });
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('2'));
  });

  it('a failed re-read keeps the last answer', async () => {
    await mounted(trialCtx(3));
    await waitFor(() => expect(screen.getByTestId('days').textContent).toBe('3'));
    vi.mocked(getInstitutionContext).mockRejectedValue(new Error('network'));
    await act(async () => { vi.advanceTimersByTime(CONTEXT_REFRESH_INTERVAL_MS); });
    await waitFor(() => expect(getInstitutionContext).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('days').textContent).toBe('3');
  });
});

describe('InstitutionShell shows it to the placement officer only', () => {
  const ctx = vi.hoisted(() => ({
    role: 'cpo' as string,
    readOnlyReason: null as null | string,
    trialDaysRemaining: 3 as number | null,
  }));

  beforeEach(() => {
    vi.resetModules();
    ctx.role = 'cpo';
    ctx.readOnlyReason = null;
    ctx.trialDaysRemaining = 3;
  });

  async function renderShell() {
    vi.doMock('next/navigation', () => ({ usePathname: () => '/institution' }));
    vi.doMock('@/modules/college/institution/context/InstitutionContext', () => ({ useInstitution: () => ctx }));
    vi.doMock('@/modules/b2c/app-shell/components/Header', () => ({ default: () => null }));
    vi.doMock('@/modules/b2c/app-shell/components/Sidebar', () => ({ default: () => null }));
    vi.doMock('@/modules/b2c/dashboard/DashboardContext', () => ({
      useDashboard: () => ({ data: null }),
      DashboardProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    }));
    vi.doMock('@/app/institution/_components/CollegeSwitcher', () => ({ CollegeSwitcher: () => <div /> }));
    vi.doMock('@/app/institution/_components/PausedBanner', () => ({
      PausedBanner: () => <div data-testid="paused-banner" />,
    }));
    vi.doMock('@/app/institution/_components/TrialEndingBanner', () => ({
      TrialEndingBanner: ({ daysLeft }: { daysLeft: number }) => (
        <div data-testid="trial-banner">{daysLeft}</div>
      ),
    }));
    const { InstitutionShell } = await import('@/app/institution/_components/InstitutionShell');
    return render(<InstitutionShell><p>page</p></InstitutionShell>);
  }

  it('cpo: shown with the days left', async () => {
    await renderShell();
    expect(screen.getByTestId('trial-banner')).toHaveTextContent('3');
  });

  it('cpo on the last day: still shown (0 is a number, not "nothing")', async () => {
    ctx.trialDaysRemaining = 0;
    await renderShell();
    expect(screen.getByTestId('trial-banner')).toHaveTextContent('0');
  });

  it.each(['hod', 'faculty', 'student'])('%s: not shown', async (role) => {
    ctx.role = role;
    await renderShell();
    expect(screen.queryByTestId('trial-banner')).toBeNull();
  });

  it('no countdown (paid, or more than a week left): not shown', async () => {
    ctx.trialDaysRemaining = null;
    await renderShell();
    expect(screen.queryByTestId('trial-banner')).toBeNull();
  });

  it('read-only: the read-only banner instead, never both', async () => {
    ctx.readOnlyReason = 'TRIAL_ENDED';
    await renderShell();
    expect(screen.getByTestId('paused-banner')).toBeInTheDocument();
    expect(screen.queryByTestId('trial-banner')).toBeNull();
  });
});
