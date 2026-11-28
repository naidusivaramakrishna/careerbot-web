'use client';

import React, { useCallback, useEffect, useId, useState } from 'react';
import { BadgeCheck, Loader2, RefreshCw } from 'lucide-react';

import {
  AdminInstitutionError,
  type CollegeRenewal,
  type ConfirmRenewalResult,
  PAYMENT_REFERENCE_MAX,
  confirmCollegeRenewal,
  getCollegeRenewal,
} from '@/api/adminInstitutionsApi';
import {
  humanise,
  renewalConfirmMessage,
  renewalShortfallMessage,
} from '@/modules/college/institution/lib/institutionMessages';
import { formatCount, formatDay, formatDayAfter, formatRupees } from '@/modules/college/seats-renewal/seatRenewal';

const STATUS_LABEL: Record<string, string> = {
  submitted: 'Submitted, waiting for payment',
  confirmed: 'Payment confirmed',
  statuses_applied: 'Payment confirmed, new year being set up',
  applied: 'Applied',
  superseded: 'Superseded (closed)',
};

/** Why a request was superseded, in words. Terminal: nothing to confirm. */
const SUPERSEDED_REASON_LABEL: Record<string, string> = {
  year_opened_by_other_payment: 'Another payment already opened this seat year.',
};

/**
 * The college's seat renewal request, and the button that records its payment.
 *
 * Confirming needs the payment reference the bank shows (UTR / UPI ref). It is
 * sent as the Idempotency-Key, so a double click or a retry after a timeout
 * replays the first confirmation instead of recording a second payment.
 */
export function SeatRenewalCard({ collegeId }: { collegeId: string }) {
  const [renewal, setRenewal] = useState<CollegeRenewal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // A SNAPSHOT of the request taken when the dialog opens. The dialog renders
  // from this, not from the live card state, so a reload (successful or not)
  // after the confirm can never unmount it and lose the recorded outcome.
  const [dialogFor, setDialogFor] = useState<DialogSnapshot | null>(null);

  // Returns what it loaded, so the confirm dialog can read the new period
  // end after a replay (the confirm response does not carry it).
  const load = useCallback(async (): Promise<CollegeRenewal | null> => {
    setLoading(true);
    setError(null);
    try {
      const next = await getCollegeRenewal(collegeId);
      setRenewal(next);
      return next;
    } catch (err) {
      setError(err instanceof AdminInstitutionError && err.isForbidden
        ? 'You need billing permission to see seat renewals.'
        : err instanceof AdminInstitutionError && err.reason === 'RENEWAL_NOT_FOUND'
          ? null
          : 'Could not load the seat renewal. Try again in a moment.');
      // Keep what is already on screen: a failed refresh must not blank the
      // card (the error is shown above it).
      return null;
    } finally {
      setLoading(false);
    }
  }, [collegeId]);

  useEffect(() => { void load(); }, [load]);

  const request = renewal?.request ?? null;
  const canConfirm = request?.status === 'submitted';

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5" aria-labelledby="seat-renewal-title">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="seat-renewal-title" className="text-base font-semibold text-gray-900">
            Seat renewal
          </h2>
          <p className="mt-0.5 text-sm text-gray-600">
            The college&apos;s request for next year&apos;s seats. Confirm it once the payment arrives.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Reload seat renewal"
          className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
        </button>
      </div>

      {loading && !renewal ? (
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-label="Loading" />
      ) : error && !renewal ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : !request ? (
        <p className="text-sm text-gray-600">
          {renewal && !renewal.seat_enforced
            ? 'This college does not pay per seat, so there is no renewal.'
            : 'No renewal request yet.'}
          {renewal?.seat_period_end ? ` Current seat year ends ${formatDay(renewal.seat_period_end)}.` : ''}
        </p>
      ) : (
        <>
          {error ? (
            <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
          ) : null}
          <dl className="grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Status" value={STATUS_LABEL[request.status] ?? humanise(request.status)} />
            <Stat label="Version" value={String(request.version)} />
            <Stat label="Seats" value={formatCount(request.seats_total)} />
            <Stat label="Amount (before GST)" value={formatRupees(request.amount_paise)} />
            <Stat label="Leaving" value={formatCount(request.leavers.length)} />
            <Stat label="For year ending" value={formatDay(request.for_period_end)} />
          </dl>
          <p className="mt-2 text-xs text-gray-500">
            {formatCount(request.continuing_count)} continuing + {formatCount(request.extra_seats)} extra
            {' '}at {formatRupees(request.price_per_seat_paise)} a seat, +{request.gst_percent}% GST.
          </p>

          {request.status === 'superseded' ? (
            <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700" data-testid="renewal-superseded">
              <p>
                {SUPERSEDED_REASON_LABEL[request.superseded_reason ?? '']
                  ?? (request.superseded_reason ? humanise(request.superseded_reason) : 'Closed.')}
                {' '}Nothing to confirm.
              </p>
              {request.superseded_by_entry_id ? (
                <p className="mt-0.5 font-mono text-xs text-gray-500">
                  Ledger entry {request.superseded_by_entry_id}
                </p>
              ) : null}
            </div>
          ) : null}

          <Warnings renewal={renewal!} />

          {canConfirm ? (
            <button
              type="button"
              onClick={() => setDialogFor({
                version: request.version,
                seats: request.seats_total,
                amountPaise: request.amount_paise,
                forPeriodEnd: request.for_period_end,
              })}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2
                         text-sm font-medium text-white hover:bg-emerald-700"
            >
              <BadgeCheck className="h-4 w-4" aria-hidden />
              Confirm payment
            </button>
          ) : null}
        </>
      )}

      {dialogFor ? (
        <ConfirmPaymentDialog
          collegeId={collegeId}
          {...dialogFor}
          onClose={() => setDialogFor(null)}
          onDone={load}
        />
      ) : null}
    </section>
  );
}

interface DialogSnapshot {
  version: number;
  seats: number;
  amountPaise: number;
  forPeriodEnd: string;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className="mt-0.5 font-medium tabular-nums text-gray-900">{value}</dd>
    </div>
  );
}

function Warnings({ renewal }: { renewal: CollegeRenewal }) {
  const request = renewal.request;
  if (!request) return null;
  const items: string[] = [];
  const open = request.status === 'submitted';
  if (open && (renewal.seats_short_now ?? 0) > 0) {
    items.push(
      `${formatCount(renewal.continuing_now ?? 0)} students would continue now, `
      + `${formatCount(renewal.seats_short_now ?? 0)} more than the seats in this request. `
      + 'Ask the college to resubmit with more seats before confirming.');
  } else if (open && renewal.continuing_now !== null && renewal.continuing_now !== undefined) {
    items.push(`${formatCount(renewal.continuing_now)} students would continue if confirmed now.`);
  }
  if (open && renewal.price_changed) {
    items.push(
      `The price per seat is now ${formatRupees(renewal.price_per_seat_paise)}, `
      + 'different from the request. Ask the college to resubmit so the amount matches.');
  }
  if ((request.seats_shortfall ?? 0) > 0) {
    items.push(`After applying: ${renewalShortfallMessage(request.seats_shortfall ?? 0)}`);
  }
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1.5" data-testid="renewal-warnings">
      {items.map((t) => (
        <li key={t} className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t}</li>
      ))}
    </ul>
  );
}

/**
 * What happened, in words, after a confirm went through.
 *
 * STATUS FIRST, then apply. `apply` is only the apply run by THIS call; a
 * same-key replay after the renewal was already applied comes back as
 * status `applied` with apply null, which must not read as "opens later".
 * `newPeriodEnd` is the request's end date from a reload, used when the
 * response does not carry one.
 */
export function confirmOutcome(
  result: ConfirmRenewalResult, newPeriodEnd: string | null = null,
): string[] {
  const lines: string[] = [];
  lines.push(result.idempotent_replay
    ? 'This payment was already recorded with this reference. Nothing was recorded twice.'
    : `Payment recorded: ${formatCount(result.seats_total)} seats, ${formatRupees(result.amount_paise)} before GST.`);
  const apply = result.apply;
  const end = apply?.new_period_end ?? newPeriodEnd;
  if (result.status === 'applied') {
    lines.push(end ? `Renewed until ${formatDay(end)}.` : 'Renewed.');
  } else if (result.status === 'superseded') {
    lines.push('This request is closed: another payment already opened the seat year.');
  } else if (apply) {
    if (apply.applied) {
      lines.push(`The new seat year is open until ${formatDay(apply.new_period_end)}.`);
    } else {
      lines.push(
        `The new seat year could not be opened yet${apply.reason ? ` (${humanise(apply.reason).toLowerCase()})` : ''}. `
        + 'It is retried automatically.');
    }
  } else if (result.status === 'statuses_applied') {
    lines.push('The new seat year is being set up. This usually takes a few minutes.');
  } else {
    lines.push(`The new seat year opens by itself on ${formatDayAfter(result.for_period_end)}.`);
  }
  if (apply && (apply.seats_shortfall ?? 0) > 0) {
    lines.push(renewalShortfallMessage(apply.seats_shortfall ?? 0));
  }
  return lines;
}

function ConfirmPaymentDialog({
  collegeId,
  version,
  seats,
  amountPaise,
  forPeriodEnd,
  onClose,
  onDone,
}: {
  collegeId: string;
  version: number;
  seats: number;
  amountPaise: number;
  forPeriodEnd: string;
  onClose: () => void;
  onDone: () => Promise<CollegeRenewal | null>;
}) {
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConfirmRenewalResult | null>(null);
  const [newPeriodEnd, setNewPeriodEnd] = useState<string | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const inputId = useId();

  const trimmed = reference.trim();
  const valid = trimmed.length > 0 && trimmed.length <= PAYMENT_REFERENCE_MAX;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const confirmed = await confirmCollegeRenewal(collegeId, version, trimmed);
      // Reload the card first; its request carries new_period_end, which the
      // confirm response lacks (needed for a replay after apply). load()
      // never throws and returns null on failure; the outcome is then shown
      // from the confirm response alone, with a note.
      const reloaded = await onDone();
      setRefreshFailed(reloaded === null);
      setNewPeriodEnd(reloaded?.request?.new_period_end ?? null);
      setResult(confirmed);
    } catch (err) {
      setError(err instanceof AdminInstitutionError
        ? renewalConfirmMessage(err.reason, err.status)
        : renewalConfirmMessage('UNKNOWN'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-payment-title"
        className="w-full max-w-md rounded-lg bg-white p-6"
      >
        <h3 id="confirm-payment-title" className="mb-1 text-lg font-semibold">Confirm payment</h3>
        <p className="mb-4 text-sm text-gray-600">
          {formatCount(seats)} seats, {formatRupees(amountPaise)} before GST, for the year after{' '}
          {formatDay(forPeriodEnd)}.
        </p>

        {result ? (
          <>
            <ul className="space-y-1.5 text-sm text-gray-800" role="status">
              {confirmOutcome(result, newPeriodEnd).map((line) => <li key={line}>{line}</li>)}
            </ul>
            {refreshFailed ? (
              <p className="mt-3 text-xs text-amber-800" data-testid="confirm-refresh-failed">
                The payment is recorded, but the renewal could not be refreshed. Reload the page to
                see the latest state.
              </p>
            ) : null}
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
              >
                Done
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="text-sm">
              <label htmlFor={inputId} className="mb-1 block font-medium text-gray-700">
                Payment reference
              </label>
              <input
                id={inputId}
                aria-describedby={`${inputId}-hint`}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={PAYMENT_REFERENCE_MAX}
                autoComplete="off"
                spellCheck={false}
                autoFocus
                placeholder="Bank UTR or UPI reference"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm"
              />
              <span id={`${inputId}-hint`} className="mt-1 block text-xs text-gray-500">
                As shown on the bank statement. Entering the same reference again never records the payment twice.
              </span>
            </div>

            {error ? (
              <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
            ) : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!valid || busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2
                           text-sm font-medium text-white disabled:opacity-40"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                Confirm payment
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
