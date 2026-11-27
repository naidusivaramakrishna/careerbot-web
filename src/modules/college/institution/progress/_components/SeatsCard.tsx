import React from 'react';
import type { SeatOverview, SeatStudentCounts } from '../../types/institution';
import { Caption, MicroLabel, SectionTitle } from '@/modules/foundation/ui/doors/Typography';
import { CARD, INK, TABULAR } from '@/modules/foundation/ui/doors/tokens';

/**
 * The placement officer's seats: bought, used, free, and how far the students
 * have got with signing up (T14).
 *
 * EVERY DECISION HERE IS MADE ON NUMBERS AND BOOLEANS from the server, never
 * on its wording. The warnings are this screen's own plain-English copy.
 *
 * No money: the officer sees seats, never a price or an amount.
 */

/** At or below this share of capacity, free seats are "running low". */
const LOW_SHARE = 0.05;

export const NO_FREE_SEATS_WARNING =
  'No free seats — adding a student will be refused. Contact your CareerBOT account manager to add seats.';

/** "2027-06-30" -> "30 June 2027". Read as a calendar date, so no timezone
 *  can move it a day. Unreadable values are shown as they came. */
export function formatSeatYearEnd(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const [, y, m, d] = match;
  return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))).toLocaleDateString(
    'en-IN',
    { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function Figure({ label, value, caption }: { label: string; value: number; caption?: string }) {
  return (
    <div>
      <dt><MicroLabel>{label}</MicroLabel></dt>
      <dd className={`mt-1 text-[22px] font-semibold leading-7 ${TABULAR}`}
          style={{ color: INK.strong }}>
        {value}
      </dd>
      {caption ? <dd><Caption>{caption}</Caption></dd> : null}
    </div>
  );
}

function StudentCounts({ students }: { students: SeatStudentCounts }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <Figure label="Students" value={students.total} caption="Enrolled" />
      <Figure label="Signed up" value={students.signed_up} caption="Have an account" />
      <Figure label="Invited" value={students.invited} caption="Code sent, not signed up yet" />
      <Figure label="Not invited" value={students.not_invited} caption="No sign-up code sent yet" />
    </dl>
  );
}

function Notice({ tone, children }: { tone: 'warn' | 'info'; children: React.ReactNode }) {
  return (
    <p
      role={tone === 'warn' ? 'alert' : 'status'}
      className={
        tone === 'warn'
          ? 'mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-5 text-[#92400e]'
          : 'mt-4 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-[13px] leading-5 text-[#334155]'
      }
    >
      {children}
    </p>
  );
}

export function SeatsCard({ seats }: { seats: SeatOverview }) {
  if (!seats.on_seats) {
    return (
      <section className={`${CARD} p-5`} aria-labelledby="seats-heading">
        <SectionTitle id="seats-heading">Student sign-ups</SectionTitle>
        <Caption>How many of your students have been invited and signed up.</Caption>
        <div className="mt-4">
          <StudentCounts students={seats.students} />
        </div>
      </section>
    );
  }

  const capacity = seats.seats_purchased + seats.trial_seats;
  const usedPct = capacity > 0 ? Math.min(100, Math.round((seats.seats_used / capacity) * 100)) : 0;
  const noneFree = seats.seats_free <= 0;
  const low = !noneFree && seats.seats_free <= capacity * LOW_SHARE;
  const yearEnd = seats.seat_period_end ? formatSeatYearEnd(seats.seat_period_end) : null;

  return (
    <section className={`${CARD} p-5`} aria-labelledby="seats-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <SectionTitle id="seats-heading">Seats</SectionTitle>
        {yearEnd ? (
          <Caption>
            {seats.period_ended ? `Seat year ended ${yearEnd}` : `Seat year ends ${yearEnd}`}
          </Caption>
        ) : null}
      </div>
      <Caption>One seat is one student. Each student you add uses a seat.</Caption>

      <dl className="mt-4 grid grid-cols-3 gap-4">
        <Figure label="Bought" value={seats.seats_purchased} />
        <Figure label="Used" value={seats.seats_used} />
        <Figure label="Free" value={seats.seats_free} />
      </dl>

      {seats.trial_seats > 0 ? (
        <p className="mt-2 text-[12px] leading-4" style={{ color: INK.muted }}>
          Includes {plural(seats.trial_seats, 'free trial seat', 'free trial seats')} while
          your trial runs. They end when the trial ends.
        </p>
      ) : null}

      <div
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#eef2fb]"
        role="progressbar"
        aria-valuenow={seats.seats_used}
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-valuetext={`${seats.seats_used} of ${capacity} seats used`}
        aria-labelledby="seats-heading"
      >
        <div
          data-testid="seats-bar"
          className={`h-full rounded-full ${noneFree || low ? 'bg-amber-500' : 'bg-[#2557a7]'}`}
          style={{ width: `${usedPct}%` }}
        />
      </div>
      <p className={`mt-1 text-[12px] leading-4 ${TABULAR}`} style={{ color: INK.muted }}>
        {seats.seats_used} of {capacity} seats used
      </p>

      {seats.period_ended ? (
        <Notice tone="info">
          Seat year ended. New students cannot be added until seats for the new
          year are in place. Contact your CareerBOT account manager.
        </Notice>
      ) : noneFree ? (
        <Notice tone="warn">{NO_FREE_SEATS_WARNING}</Notice>
      ) : low ? (
        <Notice tone="warn">
          Only {plural(seats.seats_free, 'free seat', 'free seats')} left. Contact your
          CareerBOT account manager to add seats before they run out.
        </Notice>
      ) : null}

      <div className="mt-5 border-t border-[#f0f0f0] pt-4">
        <StudentCounts students={seats.students} />
      </div>
    </section>
  );
}
