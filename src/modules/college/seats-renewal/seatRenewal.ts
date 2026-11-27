/**
 * Pure helpers for the seat renewal screens (CPO page and admin card).
 *
 * Kept out of the components so the money and date rules are tested on their
 * own: an amount shown to a college is a promise about an invoice.
 */
import type {
  RenewalLeaverStatus,
  RenewalOverview,
  RenewalRequestView,
  RenewalStudent,
} from '@/modules/college/institution/doors/types';

const RUPEES = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Paise to rupees in Indian grouping: 123456700 -> "₹12,34,567". */
export function formatRupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return '—';
  return RUPEES.format(paise / 100);
}

/** A whole number in Indian grouping: 120000 -> "1,20,000". */
export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

/**
 * A calendar day ("2027-06-30") read as that day wherever the browser is.
 * `new Date('2027-06-30')` is midnight UTC, which is the 29th in the Americas.
 */
function parseDay(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "1 April 2027". `—` for a missing or unreadable value. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return '—';
  const d = parseDay(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The day after a seat year ends, i.e. when the new one opens ("1 July 2027"). */
export function formatDayAfter(value: string | null | undefined): string {
  if (!value) return '—';
  const d = parseDay(value);
  if (!d) return '—';
  d.setDate(d.getDate() + 1);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The request belongs to the seat year being renewed now (not an old year's). */
export function currentRequest(overview: RenewalOverview): RenewalRequestView | null {
  const req = overview.request;
  if (!req) return null;
  if (overview.for_period_end && req.for_period_end !== overview.for_period_end) return null;
  return req;
}

/**
 * The CPO can still change the list: nothing confirmed for this year yet.
 * `superseded` is NOT editable: it is terminal (another payment already
 * opened the seat year), and the server refuses a resubmit for that period.
 */
export function isEditable(overview: RenewalOverview): boolean {
  if (!overview.available || !overview.window_open) return false;
  const req = currentRequest(overview);
  return !req || req.status === 'submitted';
}

/** student id -> what they become. A student not in the map stays (ticked). */
export type LeaverMap = Record<string, RenewalLeaverStatus>;

/**
 * Starting ticks. A request already sent for this year wins (resubmitting
 * starts from what was sent, not from the suggestions again); otherwise the
 * passing-out batch starts unticked, as Graduated unless told otherwise.
 */
export function initialLeavers(overview: RenewalOverview): LeaverMap {
  const out: LeaverMap = {};
  const req = currentRequest(overview);
  if (req) {
    req.leavers.forEach((l) => {
      out[l.student_id] = l.status;
    });
    return out;
  }
  overview.students.forEach((s: RenewalStudent) => {
    if (s.suggested === 'leaving') out[s.id] = s.suggested_status ?? 'graduated';
  });
  return out;
}

export interface RenewalTotals {
  continuing: number;
  extraSeats: number;
  seatsTotal: number;
  /** Excluding GST. null when no price is set. */
  amountPaise: number | null;
}

/**
 * Continuing = every enrolled student minus the ones marked leaving. Counted
 * from `students_total`, not the rows on screen, so a list cut at the cap
 * still adds up to the whole college.
 */
export function computeTotals(
  studentsTotal: number,
  leaverCount: number,
  extraSeats: number,
  pricePerSeatPaise: number | null,
): RenewalTotals {
  const continuing = Math.max(0, studentsTotal - leaverCount);
  const extra = Number.isFinite(extraSeats) && extraSeats > 0 ? Math.floor(extraSeats) : 0;
  const seatsTotal = continuing + extra;
  return {
    continuing,
    extraSeats: extra,
    seatsTotal,
    amountPaise: pricePerSeatPaise === null ? null : seatsTotal * pricePerSeatPaise,
  };
}
