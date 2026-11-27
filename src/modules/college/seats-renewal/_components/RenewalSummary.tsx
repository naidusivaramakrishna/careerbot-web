'use client';

import React from 'react';
import { RENEWAL_PAYMENT_NOT_CONFIGURED } from '@/modules/college/institution/doors/institutionMessages';
import { formatCount, formatDay, formatRupees, type RenewalTotals } from '../seatRenewal';
import type { RenewalPaymentDetails, RenewalRequestView } from '@/modules/college/institution/doors/types';
import { TextField } from '@/modules/college/app-shell/doors/FormField';
import { Caption, SectionTitle } from '@/modules/foundation/ui/doors/Typography';
import { CARD, TABULAR } from '@/modules/foundation/ui/doors/tokens';

/**
 * The money side of the renewal: seats, price, amount, and how to pay.
 *
 * WHICH FIGURES. Once the list is locked (payment confirmed or later) the
 * STORED request is shown: its seats, its price and its amount are what was
 * paid, and today's roster or price must not rewrite them. While the list can
 * still change, the live preview is shown (seats x today's price, before GST)
 * and, if a request was already sent, its stored amount beside it, flagged
 * when the two differ, because the stored one is what CareerBOT will confirm.
 *
 * How-to-pay shows only while the list can change: after confirmation it
 * would invite a second transfer.
 */
export function RenewalSummary({
  totals,
  pricePerSeatPaise,
  gstPercent,
  payment,
  newPeriodEnd,
  extraSeatsText,
  extraSeatsError,
  onExtraSeatsChange,
  editable,
  stored = null,
}: {
  totals: RenewalTotals;
  pricePerSeatPaise: number | null;
  gstPercent: number;
  payment: RenewalPaymentDetails;
  newPeriodEnd: string | null;
  extraSeatsText: string;
  extraSeatsError?: string;
  onExtraSeatsChange: (value: string) => void;
  editable: boolean;
  /** The request already sent for this year, if any. */
  stored?: RenewalRequestView | null;
}) {
  if (!editable && stored) {
    return (
      <div className={`${CARD} p-4`}>
        <SectionTitle className="mb-3">Your request</SectionTitle>
        <dl className="space-y-2 text-[13px]" data-testid="renewal-summary">
          <Row label="Continuing students" value={formatCount(stored.continuing_count)} />
          <Row label="Extra seats" value={formatCount(stored.extra_seats)} />
          <Row label="Total seats" value={formatCount(stored.seats_total)} strong />
          <Row label="Price per seat" value={formatRupees(stored.price_per_seat_paise)} />
          <Row label="Amount" value={formatRupees(stored.amount_paise)} strong />
        </dl>
        <Caption className="mt-2 block">
          +{stored.gst_percent}% GST — a GST invoice will follow.
        </Caption>
      </div>
    );
  }

  const storedDiffers = Boolean(stored) && stored!.amount_paise !== totals.amountPaise;

  return (
    <div className="space-y-4">
      <div className={`${CARD} p-4`}>
        <SectionTitle className="mb-3">Summary</SectionTitle>

        <TextField
          label="Extra seats for new students"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={extraSeatsText}
          disabled={!editable}
          error={extraSeatsError}
          hint="Seats for students joining next year, on top of those carrying on."
          onChange={(e) => onExtraSeatsChange(e.target.value)}
        />

        <dl className="mt-4 space-y-2 text-[13px]" data-testid="renewal-summary">
          <Row label="Continuing students" value={formatCount(totals.continuing)} />
          <Row label="Extra seats" value={formatCount(totals.extraSeats)} />
          <Row label="Total seats" value={formatCount(totals.seatsTotal)} strong />
          <Row
            label="Price per seat"
            value={pricePerSeatPaise === null ? 'Not set yet' : formatRupees(pricePerSeatPaise)}
          />
          <Row
            label={stored ? 'Amount if you resubmit' : 'Amount'}
            value={formatRupees(totals.amountPaise)}
            strong
          />
          {stored ? (
            <Row label="Amount on your sent request" value={formatRupees(stored.amount_paise)} />
          ) : null}
        </dl>
        {storedDiffers ? (
          <p className="mt-2 text-[12px] font-medium text-amber-800" data-testid="renewal-amount-differs">
            The amount has changed since you sent your request (students, seats or the price per
            seat). CareerBOT confirms the amount on your sent request, so resubmit to update it.
          </p>
        ) : null}
        <Caption className="mt-2 block">
          +{gstPercent}% GST — a GST invoice will follow.
        </Caption>
        {newPeriodEnd ? (
          <Caption className="mt-1 block">The new seat year runs until {formatDay(newPeriodEnd)}.</Caption>
        ) : null}
      </div>

      {editable ? (
      <div className={`${CARD} p-4`} data-testid="renewal-payment">
        <SectionTitle className="mb-2">How to pay</SectionTitle>
        {payment.configured ? (
          <dl className="space-y-2 text-[13px]">
            {payment.account_name ? <Row label="Account name" value={payment.account_name} /> : null}
            {payment.account_number ? <Row label="Account number" value={payment.account_number} mono /> : null}
            {payment.ifsc ? <Row label="IFSC" value={payment.ifsc} mono /> : null}
            {payment.bank_branch ? <Row label="Bank and branch" value={payment.bank_branch} /> : null}
            {payment.upi_id ? <Row label="UPI ID" value={payment.upi_id} mono /> : null}
          </dl>
        ) : (
          <p className="text-[13px] text-[#334155]">{RENEWAL_PAYMENT_NOT_CONFIGURED}</p>
        )}
        <Caption className="mt-2 block">
          Pay by bank transfer or UPI after you submit, and keep the payment reference.
          CareerBOT confirms the payment and your request moves to Confirmed.
        </Caption>
      </div>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  strong,
  mono,
}: {
  label: string;
  value: string;
  strong?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[12px] text-[#64748b]">{label}</dt>
      <dd
        className={[
          TABULAR,
          'text-right',
          strong ? 'font-semibold text-[#0f172a]' : 'text-[#334155]',
          mono ? 'font-mono text-[12px]' : '',
        ].join(' ')}
      >
        {value}
      </dd>
    </div>
  );
}
