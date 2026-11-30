/**
 * T14: the placement officer's seat card on the CPO overview.
 *
 * Every state is decided from numbers and booleans in the response -- never
 * from server wording -- so each test builds the response and reads the card.
 */
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  NO_FREE_SEATS_WARNING,
  SeatsCard,
  formatSeatYearEnd,
} from '@/modules/college/institution/progress/_components/SeatsCard';
import type { SeatOverview, SeatStudentCounts } from '@/modules/college/institution/types/institution';

const STUDENTS: SeatStudentCounts = { total: 120, invited: 30, signed_up: 70, not_invited: 20 };

function onSeats(overrides: Partial<Extract<SeatOverview, { on_seats: true }>> = {}): SeatOverview {
  return {
    on_seats: true,
    seat_period_end: '2027-06-30',
    period_ended: false,
    seats_purchased: 200,
    seats_used: 120,
    trial_seats: 0,
    seats_free: 80,
    students: STUDENTS,
    ...overrides,
  };
}

function figure(label: string): string | null {
  const term = screen.getByText(label, { selector: 'span' }).closest('div');
  return term ? within(term).getAllByRole('definition')[0].textContent : null;
}

describe('the seats card', () => {
  it('shows bought, used and free, the seat year end and a progress bar', () => {
    render(<SeatsCard seats={onSeats()} />);
    expect(screen.getByRole('heading', { name: 'Seats' })).toBeInTheDocument();
    expect(figure('Bought')).toBe('200');
    expect(figure('Used')).toBe('120');
    expect(figure('Free')).toBe('80');
    expect(screen.getByText('Seat year ends 30 June 2027')).toBeInTheDocument();

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '120');
    expect(bar).toHaveAttribute('aria-valuemax', '200');
    expect(screen.getByTestId('seats-bar')).toHaveStyle({ width: '60%' });
    expect(screen.getByText('120 of 200 seats used')).toBeInTheDocument();

    // Plenty free: no warning, no trial line.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/trial seat/i)).not.toBeInTheDocument();
  });

  it('shows the student sign-up counts', () => {
    render(<SeatsCard seats={onSeats()} />);
    expect(figure('Students')).toBe('120');
    expect(figure('Signed up')).toBe('70');
    expect(figure('Invited')).toBe('30');
    expect(figure('Not invited')).toBe('20');
  });

  it('counts the trial seats into capacity while the trial runs, and says so', () => {
    render(<SeatsCard seats={onSeats({ seats_purchased: 0, seats_used: 10,
                                       trial_seats: 60, seats_free: 50 })} />);
    expect(screen.getByText(/Includes 60 free trial seats while/)).toBeInTheDocument();
    expect(figure('Free')).toBe('50');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '60');
    expect(screen.getByText('10 of 60 seats used')).toBeInTheDocument();
  });

  it('warns plainly when no seat is free', () => {
    render(<SeatsCard seats={onSeats({ seats_used: 200, seats_free: 0 })} />);
    expect(screen.getByRole('alert')).toHaveTextContent(NO_FREE_SEATS_WARNING);
    expect(screen.getByTestId('seats-bar')).toHaveStyle({ width: '100%' });
  });

  it('warns when free seats are running low (5% or less)', () => {
    render(<SeatsCard seats={onSeats({ seats_used: 190, seats_free: 10 })} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Only 10 free seats left. Contact your CareerBOT account manager to add seats before they run out.');
  });

  it('does not warn just above the low line', () => {
    render(<SeatsCard seats={onSeats({ seats_used: 189, seats_free: 11 })} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says one free seat, not one free seats', () => {
    render(<SeatsCard seats={onSeats({ seats_purchased: 100, seats_used: 99, seats_free: 1 })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Only 1 free seat left.');
  });

  it('says the seat year has ended instead of a free-seat warning', () => {
    render(<SeatsCard seats={onSeats({ seat_period_end: '2026-06-30', period_ended: true,
                                       seats_used: 200, seats_free: 0 })} />);
    expect(screen.getByText('Seat year ended 30 June 2026')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/^Seat year ended\./);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never divides by zero when nothing has been bought', () => {
    render(<SeatsCard seats={onSeats({ seats_purchased: 0, seats_used: 0, seats_free: 0 })} />);
    expect(screen.getByTestId('seats-bar')).toHaveStyle({ width: '0%' });
    expect(screen.getByRole('alert')).toHaveTextContent(NO_FREE_SEATS_WARNING);
  });

  it('shows only the student counts for a college not on seats', () => {
    render(<SeatsCard seats={{ on_seats: false, students: STUDENTS }} />);
    expect(screen.getByRole('heading', { name: 'Student sign-ups' })).toBeInTheDocument();
    expect(figure('Signed up')).toBe('70');
    expect(screen.queryByText('Bought')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/seat year/i)).not.toBeInTheDocument();
  });

  it('never shows a price or an amount', () => {
    const { container } = render(<SeatsCard seats={onSeats()} />);
    expect(container.textContent).not.toMatch(/₹|rs\.?\s|price|amount|paise/i);
  });
});

describe('formatSeatYearEnd', () => {
  it('reads the date as a calendar date', () => {
    expect(formatSeatYearEnd('2027-06-30')).toBe('30 June 2027');
  });

  it('shows an unreadable value as it came rather than guessing', () => {
    expect(formatSeatYearEnd('soon')).toBe('soon');
  });
});
