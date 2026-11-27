// UI/UX pass: the company cards in the browse grid were a <div onClick> with
// no role, tabIndex or key handler -- openable by mouse only. A keyboard-only
// or screen-reader user had no way to open one except the small nested
// "View Details"/"Start" buttons. The card is now opened by a real <button>
// stretched over the whole card as a SIBLING of the content layer (not a
// role="button" ancestor of the View Details / Info / Start buttons, which
// nested interactive controls inside each other). A native <button> is a tab
// stop and turns Enter/Space into a click by itself (jsdom does not emulate
// that, so these tests pin the native element, not synthetic key events).
// These tests pin that structure, that each inner button still works on its
// own, and that the card's focus ring is drawn inside the card -- the card is
// overflow-hidden, so a ring offset outside the stretched button is clipped
// away entirely (ai-review P2 on PR #529).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { HTMLAttributes } from 'react';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
  },
}));

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

const api = vi.hoisted(() => ({
  getMockTestCompanies: vi.fn(async () => [
    { company_id: 'zzzco', company_name: 'Zzz Co', attempts_count: 3, difficulty: 'hard' },
  ]),
  getCompanyAttempts: vi.fn(async () => ({ zzzco: 3 })),
  getActiveSession: vi.fn(async () => null),
  getLeaderboard: vi.fn(async () => null),
  getProgressAnalytics: vi.fn(async () => null),
  getWeakAreasAnalytics: vi.fn(async () => null),
  getMockTestHistory: vi.fn(async () => []),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()),
  ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/browse/page';

describe('mock-test browse: company cards are keyboard-operable', () => {
  beforeEach(() => {
    push.mockClear();
    api.getActiveSession.mockResolvedValue(null);
  });

  const findCard = () => screen.findByRole('button', { name: /Zzz Co — start test/i });

  it('is a native <button> (a tab stop with built-in Enter/Space activation)', async () => {
    render(<MockTestPage />);
    const card = await findCard();
    expect(card.tagName).toBe('BUTTON');
    expect(card).toHaveAttribute('type', 'button');
    card.focus();
    expect(card).toHaveFocus();
  });

  it('clicking the card navigates to the company page', async () => {
    render(<MockTestPage />);
    fireEvent.click(await findCard());
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/mock-test/company/zzzco');
  });

  it('does not wrap the inner buttons (no interactive control nested in another)', async () => {
    render(<MockTestPage />);
    const card = await findCard();
    expect(card.querySelector('button, a, [role="button"], [tabindex]')).toBeNull();
    const infoButton = within(card.parentElement as HTMLElement)
      .getByRole('button', { name: /see the full section breakdown/i });
    expect(card.contains(infoButton)).toBe(false);
  });

  it('clicking the nested info button does not navigate', async () => {
    // jsdom applies no real CSS here, so this can't observe the tooltip's
    // hover/focus reveal -- only that the info button has no navigation of
    // its own and no clickable ancestor that would navigate instead.
    render(<MockTestPage />);
    const cardRoot = within((await findCard()).parentElement as HTMLElement);
    fireEvent.click(cardRoot.getByRole('button', { name: /see the full section breakdown/i }));
    expect(push).not.toHaveBeenCalled();
  });

  it('View Details and Start each still navigate, once per click', async () => {
    render(<MockTestPage />);
    const cardRoot = within((await findCard()).parentElement as HTMLElement);
    fireEvent.click(cardRoot.getByRole('button', { name: /^View Details$/ }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenLastCalledWith('/mock-test/company/zzzco');
    fireEvent.click(cardRoot.getByRole('button', { name: /^Start$/ }));
    expect(push).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenLastCalledWith('/mock-test/company/zzzco');
  });

  it('draws its focus ring inside the card, where overflow-hidden cannot clip it', async () => {
    render(<MockTestPage />);
    const card = await findCard();
    const classes = card.className.split(/\s+/);
    expect(classes).toContain('focus-visible:outline');
    // A zero or positive offset puts the whole ring outside this full-card
    // button, i.e. in the region the card's overflow-hidden clips away. The
    // ring stays fully visible only when it is pulled inward by at least its
    // own width.
    expect(classes.filter((c) => /^focus-visible:outline-offset-/.test(c))).toEqual([]);
    const px = (re: RegExp) => classes.map((c) => re.exec(c)?.[1]).filter(Boolean).map(Number);
    const widths = px(/^focus-visible:outline-(\d+)$/);
    const insets = px(/^focus-visible:-outline-offset-(\d+)$/);
    expect(widths).toHaveLength(1);
    expect(insets).toHaveLength(1);
    expect(widths[0]).toBeGreaterThan(0);
    expect(insets[0]).toBeGreaterThanOrEqual(widths[0]);
    // Its parent (the card) is the element doing the clipping.
    expect(card.parentElement?.className).toMatch(/(^|\s)overflow-hidden(\s|$)/);
  });

  it('labels the card as a restart when it is the active session', async () => {
    api.getActiveSession.mockResolvedValue({ session_id: 's1', company_id: 'zzzco' } as never);
    render(<MockTestPage />);
    const card = await screen.findByRole('button', { name: /Zzz Co — restart your active test/i });
    fireEvent.click(card);
    expect(push).toHaveBeenCalledWith('/mock-test/company/zzzco');
  });
});
