// UI/UX pass: the company cards in the browse grid were a <div onClick> with
// no role, tabIndex or key handler -- openable by mouse only. A keyboard-only
// or screen-reader user had no way to open one except the small nested
// "View Details"/"Start" buttons. Fixed by making the card itself a
// role="button" with tabIndex and Enter/Space handling; these tests pin that
// down, and that the nested Info button's own click doesn't also navigate
// the card underneath it (it calls stopPropagation for exactly that reason).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
vi.mock('@/api/mockTestApi', async (orig) => ({
  ...(await orig<typeof import('@/api/mockTestApi')>()),
  ...api,
}));

import MockTestPage from '@/app/(interview)/mock-test/browse/page';

describe('mock-test browse: company cards are keyboard-operable', () => {
  beforeEach(() => { push.mockClear(); });

  it('has role="button" and tabIndex so it is a real tab stop', async () => {
    render(<MockTestPage />);
    const card = await screen.findByRole('button', { name: /Zzz Co — start test/i });
    expect(card).toHaveAttribute('tabindex', '0');
  });

  it('Enter on the focused card navigates to the company page, same as a click', async () => {
    render(<MockTestPage />);
    const card = await screen.findByRole('button', { name: /Zzz Co — start test/i });
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/mock-test/company/zzzco');
  });

  it('Space on the focused card also navigates', async () => {
    render(<MockTestPage />);
    const card = await screen.findByRole('button', { name: /Zzz Co — start test/i });
    fireEvent.keyDown(card, { key: ' ' });
    expect(push).toHaveBeenCalledWith('/mock-test/company/zzzco');
  });

  it('an unrelated key does nothing', async () => {
    render(<MockTestPage />);
    const card = await screen.findByRole('button', { name: /Zzz Co — start test/i });
    fireEvent.keyDown(card, { key: 'Tab' });
    expect(push).not.toHaveBeenCalled();
  });

  it('clicking the nested info button does not also navigate the card underneath it', async () => {
    // jsdom applies no real CSS here, so this can't observe the tooltip's
    // hover/focus reveal -- only that the click is caught before it reaches
    // the card's own onClick (the info button's stopPropagation).
    render(<MockTestPage />);
    await screen.findByRole('button', { name: /Zzz Co — start test/i });
    const infoButton = screen.getByRole('button', { name: /see the full section breakdown/i });
    fireEvent.click(infoButton);
    expect(push).not.toHaveBeenCalled();
  });
});
