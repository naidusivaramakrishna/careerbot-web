/**
 * W2: the "Seat renewal" card and "Principal email" field on the admin
 * console's college page.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The confirm flow awaits a confirm, a reload and a re-render; on the shared
// CI runner that exceeded the 5 s default. Same remedy as the repo's other
// slow suites, and every async find waits up to 5 s instead of 1 s.
vi.setConfig({ testTimeout: 300_000 });
const WAIT = { timeout: 5000 };
import { makeRequest } from '../../fixtures/renewal';

const mocks = vi.hoisted(() => ({
  getCollegeRenewal: vi.fn(),
  confirmCollegeRenewal: vi.fn(),
  setCollegePrincipalEmail: vi.fn(),
}));

vi.mock('@/api/adminInstitutionsApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/adminInstitutionsApi')>();
  return { ...actual, ...mocks };
});

import { AdminInstitutionError } from '@/api/adminInstitutionsApi';
import type { ConfirmRenewalResult } from '@/api/adminInstitutionsApi';
import { SeatRenewalCard, confirmOutcome } from '@/app/admin/dashboard/colleges/_components/SeatRenewalCard';
import { PrincipalEmailField } from '@/app/admin/dashboard/colleges/_components/PrincipalEmailField';
import { RENEWAL_CONFIRM_MESSAGES, PRINCIPAL_EMAIL_MESSAGES } from '@/modules/college/institution/lib/institutionMessages';

function renewal(overrides: Record<string, unknown> = {}, request: Record<string, unknown> | null = {}) {
  return {
    id: 'vit',
    seat_enforced: true,
    seat_period_end: '2027-06-30',
    period_ended: false,
    price_per_seat_paise: 50000,
    // The admin view: the CPO request fields plus the admin-only ones.
    request: request === null ? null : {
      ...makeRequest({
        version: 2,
        seats_total: 1200,
        continuing_count: 1150,
        extra_seats: 50,
        amount_paise: 1200 * 50000,
        leavers: [{ student_id: 'a', status: 'graduated' }, { student_id: 'b', status: 'withdrawn' }],
      }),
      institution_id: 'vit',
      submitted_by: 'm-1',
      rollover_keys: [],
      ...request,
    },
    continuing_now: 1150,
    seats_short_now: 0,
    price_changed: false,
    ...overrides,
  };
}

const CONFIRMED: ConfirmRenewalResult = {
  id: 'vit', request_id: 'req-1', version: 2, status: 'confirmed', for_period_end: '2027-06-30',
  seats_total: 1200, price_per_seat_paise: 50000, amount_paise: 60000000, gst_percent: 18,
  continuing_at_confirm: 1150, confirmed_at: '2027-05-01T00:00:00Z', idempotent_replay: false, apply: null,
};

afterEach(() => {
  vi.clearAllMocks();
});

async function openDialog() {
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm payment' }, WAIT));
  return screen.getByRole('dialog');
}

describe('SeatRenewalCard', () => {
  it('shows the request: status, version, seats, amount, leavers', async () => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal());
    render(<SeatRenewalCard collegeId="vit" />);
    expect(await screen.findByText('Submitted, waiting for payment', {}, WAIT)).toBeInTheDocument();
    const stat = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
    expect(stat('Version')).toBe('2');
    expect(stat('Seats')).toBe('1,200');
    expect(stat('Amount (before GST)')).toBe('₹6,00,000');
    expect(stat('Leaving')).toBe('2');
  });

  it('says when there is no request', async () => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal({}, null));
    render(<SeatRenewalCard collegeId="vit" />);
    expect(await screen.findByText(/no renewal request yet/i, {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm payment' })).not.toBeInTheDocument();
  });

  it('warns on seats short now and a changed price', async () => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal({
      continuing_now: 1230, seats_short_now: 30, price_changed: true, price_per_seat_paise: 60000,
    }));
    render(<SeatRenewalCard collegeId="vit" />);
    const warnings = within(await screen.findByTestId('renewal-warnings', {}, WAIT));
    expect(warnings.getByText(/1,230 students would continue now, 30 more than the seats/)).toBeInTheDocument();
    expect(warnings.getByText(/price per seat is now ₹600/)).toBeInTheDocument();
  });

  it('confirm sends the typed reference and version, then shows the outcome and reloads', async () => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal());
    mocks.confirmCollegeRenewal.mockResolvedValueOnce(CONFIRMED);
    render(<SeatRenewalCard collegeId="vit" />);
    const dialog = await openDialog();
    const submit = within(dialog).getByRole('button', { name: 'Confirm payment' });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Payment reference'), { target: { value: 'UTR998877' } });
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.confirmCollegeRenewal).toHaveBeenCalledWith('vit', 2, 'UTR998877'), WAIT);
    expect(await within(dialog).findByText(/payment recorded: 1,200 seats, ₹6,00,000/i, {}, WAIT)).toBeInTheDocument();
    expect(within(dialog).getByText('The new seat year opens by itself on 1 July 2027.')).toBeInTheDocument();
    expect(mocks.getCollegeRenewal).toHaveBeenCalledTimes(2);
  });

  it.each([
    [409, 'RENEWAL_ALREADY_CONFIRMED'],
    [409, 'RENEWAL_VERSION_CONFLICT'],
    [409, 'RENEWAL_PRICE_CHANGED'],
    [409, 'RENEWAL_PAYMENT_REFERENCE_USED'],
    [422, 'RENEWAL_SEATS_SHORT'],
    [422, 'RENEWAL_NOT_FOUND'],
  ])('a %i %s refusal shows plain copy, not the server text', async (status, reason) => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal());
    mocks.confirmCollegeRenewal.mockRejectedValueOnce(
      new AdminInstitutionError(status, reason, 'internal: cas failed'));
    render(<SeatRenewalCard collegeId="vit" />);
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText('Payment reference'), { target: { value: 'UTR1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    expect(await within(dialog).findByText(RENEWAL_CONFIRM_MESSAGES[reason], {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(/cas failed/)).not.toBeInTheDocument();
  });

  it('no Confirm button once confirmed', async () => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal({ continuing_now: null, seats_short_now: null, price_changed: null }, { status: 'confirmed' }));
    render(<SeatRenewalCard collegeId="vit" />);
    expect(await screen.findByText('Payment confirmed', {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm payment' })).not.toBeInTheDocument();
  });

  it('superseded shows the reason and ledger entry, and nothing to confirm', async () => {
    mocks.getCollegeRenewal.mockResolvedValue(renewal(
      { continuing_now: null, seats_short_now: null, price_changed: null, superseded: true },
      { status: 'superseded', superseded_reason: 'year_opened_by_other_payment', superseded_by_entry_id: 'led-42' },
    ));
    render(<SeatRenewalCard collegeId="vit" />);
    expect(await screen.findByText('Superseded (closed)', {}, WAIT)).toBeInTheDocument();
    const box = within(screen.getByTestId('renewal-superseded'));
    expect(box.getByText(/another payment already opened this seat year/i)).toBeInTheDocument();
    expect(box.getByText('Ledger entry led-42')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm payment' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('renewal-warnings')).not.toBeInTheDocument();
  });

  it('a same-key replay after apply says renewed until the reloaded end date', async () => {
    mocks.getCollegeRenewal
      .mockResolvedValueOnce(renewal())
      .mockResolvedValueOnce(renewal(
        { continuing_now: null, seats_short_now: null, price_changed: null },
        { status: 'applied', new_period_end: '2028-06-30' },
      ));
    mocks.confirmCollegeRenewal.mockResolvedValueOnce({
      ...CONFIRMED, status: 'applied', idempotent_replay: true, apply: null,
    });
    render(<SeatRenewalCard collegeId="vit" />);
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText('Payment reference'), { target: { value: 'UTR1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    expect(await within(dialog).findByText('Renewed until 30 June 2028.', {}, WAIT)).toBeInTheDocument();
    expect(within(dialog).getByText(/already recorded with this reference/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/opens by itself/)).not.toBeInTheDocument();
  });

  it('a failed reload after confirm keeps the dialog and the outcome, with a note', async () => {
    mocks.getCollegeRenewal
      .mockResolvedValueOnce(renewal())
      .mockRejectedValueOnce(new AdminInstitutionError(0, 'UNKNOWN', 'network'));
    mocks.confirmCollegeRenewal.mockResolvedValueOnce(CONFIRMED);
    render(<SeatRenewalCard collegeId="vit" />);
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText('Payment reference'), { target: { value: 'UTR5' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    expect(await screen.findByTestId('confirm-refresh-failed', {}, WAIT)).toBeInTheDocument();
    const still = screen.getByRole('dialog');
    expect(within(still).getByText(/payment recorded: 1,200 seats/i)).toBeInTheDocument();
    expect(within(still).getByText('The new seat year opens by itself on 1 July 2027.')).toBeInTheDocument();
    // The card keeps its last good state under the error.
    expect(screen.getByText('Could not load the seat renewal. Try again in a moment.')).toBeInTheDocument();
    expect(screen.getByText('Version').nextElementSibling?.textContent).toBe('2');
  });
});

describe('confirmOutcome', () => {
  it('decides from status before apply', () => {
    const applied = { ...CONFIRMED, status: 'applied' as const, idempotent_replay: true, apply: null };
    expect(confirmOutcome(applied, '2028-06-30')[1]).toBe('Renewed until 30 June 2028.');
    expect(confirmOutcome(applied)[1]).toBe('Renewed.');
    expect(confirmOutcome({ ...CONFIRMED, status: 'statuses_applied' as const })[1])
      .toMatch(/being set up/);
    expect(confirmOutcome({ ...CONFIRMED, status: 'superseded' as const })[1])
      .toMatch(/another payment already opened/);
    expect(confirmOutcome(CONFIRMED)[1]).toBe('The new seat year opens by itself on 1 July 2027.');
    // apply_failed carries no new_period_end / seats_shortfall.
    expect(confirmOutcome({ ...CONFIRMED, apply: { applied: false, reason: 'apply_failed' } })[1])
      .toBe('The new seat year could not be opened yet (apply failed). It is retried automatically.');
  });

  it('replay, applied now, not applied, and shortfall', () => {
    expect(confirmOutcome({ ...CONFIRMED, idempotent_replay: true })[0]).toMatch(/already recorded/);
    expect(confirmOutcome({
      ...CONFIRMED,
      apply: { applied: true, reason: null, new_period_end: '2028-06-30', seats_shortfall: 3 },
    })).toEqual([
      'Payment recorded: 1,200 seats, ₹6,00,000 before GST.',
      'The new seat year is open until 30 June 2028.',
      '3 more seats needed; contact CareerBOT.',
    ]);
    expect(confirmOutcome({
      ...CONFIRMED,
      apply: { applied: false, reason: 'lease_held', new_period_end: null, seats_shortfall: null },
    })[1]).toBe('The new seat year could not be opened yet (lease held). It is retried automatically.');
  });
});

describe('PrincipalEmailField', () => {
  it('saves the trimmed address', async () => {
    const onSaved = vi.fn();
    mocks.setCollegePrincipalEmail.mockResolvedValueOnce({ id: 'vit', principal_email: 'p@vit.edu', changed: true });
    render(<PrincipalEmailField collegeId="vit" value={null} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText('Principal email'), { target: { value: '  p@vit.edu ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.setCollegePrincipalEmail).toHaveBeenCalledWith('vit', 'p@vit.edu'), WAIT);
    expect(onSaved).toHaveBeenCalledWith('p@vit.edu');
    expect(await screen.findByText(/principal is copied/i, {}, WAIT)).toBeInTheDocument();
  });

  it('blank clears it with null', async () => {
    mocks.setCollegePrincipalEmail.mockResolvedValueOnce({ id: 'vit', principal_email: null, changed: true });
    render(<PrincipalEmailField collegeId="vit" value="old@vit.edu" onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Principal email'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.setCollegePrincipalEmail).toHaveBeenCalledWith('vit', null), WAIT);
    expect(await screen.findByText(/removed/i, {}, WAIT)).toBeInTheDocument();
  });

  it('an invalid address gets plain copy', async () => {
    mocks.setCollegePrincipalEmail.mockRejectedValueOnce(new AdminInstitutionError(422, 'INVALID_REQUEST', 'value is not a valid email'));
    render(<PrincipalEmailField collegeId="vit" value={null} onSaved={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Principal email'), { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(PRINCIPAL_EMAIL_MESSAGES.INVALID_REQUEST, {}, WAIT)).toBeInTheDocument();
  });
});
