/**
 * W1: the placement officer's seat renewal page (/institution/renewal).
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Rendering the 20-row-plus table is slow on the shared CI runner; the repo's
// other page suites raise the per-test limit the same way.
vi.setConfig({ testTimeout: 300_000 });
const WAIT = { timeout: 5000 };
import type { RenewalOverview } from '@/modules/college/institution/types/institution';
import { makeRenewal, makeStudent } from '../../fixtures/renewal';

const mocks = vi.hoisted(() => ({
  useInstitution: vi.fn(),
  useRenewal: vi.fn(),
  submitRenewal: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/modules/college/institution/context/InstitutionContext', () => ({
  useInstitution: mocks.useInstitution,
}));

vi.mock('@/modules/college/institution/hooks/useInstitutionResource', () => ({
  useRenewal: mocks.useRenewal,
}));

vi.mock('@/modules/college/institution/api/institutionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/college/institution/api/institutionApi')>();
  return { ...actual, submitRenewal: mocks.submitRenewal };
});

import RenewalPage from '@/modules/college/seats-renewal/RenewalPage';
import { InstitutionApiError } from '@/modules/college/institution/api/institutionApi';
import { ERROR_MESSAGES, RENEWAL_PAYMENT_NOT_CONFIGURED } from '@/modules/college/institution/lib/institutionMessages';

let current: RenewalOverview;
let currentError: InstitutionApiError | null = null;
const refetch = vi.fn(async () => {});

function setup(data: RenewalOverview, { readOnlyReason = null as string | null, role = 'cpo' } = {}) {
  current = data;
  currentError = null;
  mocks.useInstitution.mockReturnValue({
    role,
    readOnlyReason,
    allows: (cap: string) => role === 'cpo' && cap === 'renew_seats',
    // The page must never consult canWrite: a read-only college renews here.
    canWrite: () => false,
  });
  mocks.useRenewal.mockImplementation(() => ({
    data: current, isLoading: false, error: currentError, refetch,
  }));
}

const STUDENTS = [
  makeStudent({ id: 'a', full_name: 'Asha Rao', suggested: 'leaving', suggested_status: 'graduated', batch_year: 2027 }),
  makeStudent({ id: 'b', full_name: 'Bala Kumar', note: 'batch_year_missing', batch_year: null }),
  makeStudent({ id: 'c', full_name: 'Chitra Devi', department_id: 'ece', department_name: 'Electronics' }),
];

function summary() {
  return within(screen.getByTestId('renewal-summary'));
}

function summaryValue(label: string): string {
  const term = summary().getByText(label);
  return term.nextElementSibling?.textContent ?? '';
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('seat renewal page', () => {
  it('before 1 April shows when renewal opens', () => {
    setup(makeRenewal({ window_open: false, opens_on: '2027-04-01', students: [] }));
    render(<RenewalPage />);
    expect(screen.getByText('Renewal opens on 1 April 2027')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /submit renewal/i })).not.toBeInTheDocument();
  });

  it.each([
    ['NOT_ON_SEATS', /does not pay per seat/i],
    ['PERIOD_UNREADABLE', /seat year could not be read/i],
  ])('not available (%s) shows a plain message', (reason, text) => {
    setup(makeRenewal({ available: false, reason: reason as never, window_open: false, students: [] }));
    render(<RenewalPage />);
    expect(screen.getByText('Seat renewal is not available')).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('is not offered to a role without renew_seats', () => {
    setup(makeRenewal(), { role: 'hod' });
    render(<RenewalPage />);
    expect(screen.getByText('Not part of your role here')).toBeInTheDocument();
  });

  it('pre-unticks the passing-out batch, with badges', () => {
    setup(makeRenewal({ students: STUDENTS }));
    render(<RenewalPage />);
    expect(screen.getByRole('checkbox', { name: 'Asha Rao carries on next year' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Bala Kumar carries on next year' })).toBeChecked();
    expect(screen.getByText('Passing out')).toBeInTheDocument();
    expect(screen.getByText('Batch year missing')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Asha Rao leaving as' })).toHaveValue('graduated');
    expect(screen.queryByRole('combobox', { name: 'Bala Kumar leaving as' })).not.toBeInTheDocument();
    expect(summaryValue('Continuing students')).toBe('2');
  });

  it('unticking offers Graduated / Left, and Left is sent as withdrawn', async () => {
    setup(makeRenewal({ students: STUDENTS }));
    mocks.submitRenewal.mockResolvedValueOnce({ version: 1, changed: true });
    render(<RenewalPage />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chitra Devi carries on next year' }));
    const choice = screen.getByRole('combobox', { name: 'Chitra Devi leaving as' });
    expect(choice).toHaveValue('graduated');
    fireEvent.change(choice, { target: { value: 'withdrawn' } });
    expect(within(choice).getByRole('option', { name: 'Left' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /submit renewal/i }));
    await waitFor(() => expect(mocks.submitRenewal).toHaveBeenCalledTimes(1), WAIT);
    expect(mocks.submitRenewal).toHaveBeenCalledWith({
      leavers: [
        { student_id: 'a', status: 'graduated' },
        { student_id: 'c', status: 'withdrawn' },
      ],
      extra_seats: 0,
      expected_version: 0,
    });
    expect(refetch).toHaveBeenCalled();
    expect(await screen.findByText(/request sent/i, {}, WAIT)).toBeInTheDocument();
  });

  it('extra seats add to the total and the amount is in rupees, Indian format', () => {
    const many = Array.from({ length: 3 }, (_, i) => makeStudent({ id: `s${i}` }));
    setup(makeRenewal({ students: many, students_total: 2400, price_per_seat_paise: 75000 }));
    render(<RenewalPage />);
    fireEvent.change(screen.getByLabelText(/extra seats for new students/i), { target: { value: '100' } });
    expect(summaryValue('Continuing students')).toBe('2,400');
    expect(summaryValue('Extra seats')).toBe('100');
    expect(summaryValue('Total seats')).toBe('2,500');
    expect(summaryValue('Price per seat')).toBe('₹750');
    expect(summaryValue('Amount')).toBe('₹18,75,000');
    expect(screen.getByText('+18% GST — a GST invoice will follow.')).toBeInTheDocument();
  });

  it('refuses a non-number in extra seats without sending', () => {
    setup(makeRenewal({ students: STUDENTS }));
    render(<RenewalPage />);
    fireEvent.change(screen.getByLabelText(/extra seats for new students/i), { target: { value: '-2' } });
    expect(screen.getByRole('button', { name: /submit renewal/i })).toBeDisabled();
  });

  it('shows the bank and UPI box, or the placeholder when not configured', () => {
    setup(makeRenewal({ students: STUDENTS }));
    const { unmount } = render(<RenewalPage />);
    expect(within(screen.getByTestId('renewal-payment')).getByText('careerbot@hdfc')).toBeInTheDocument();
    unmount();
    setup(makeRenewal({
      students: STUDENTS,
      payment: { account_name: null, account_number: null, ifsc: null, bank_branch: null, upi_id: null, configured: false },
    }));
    render(<RenewalPage />);
    expect(screen.getByText(RENEWAL_PAYMENT_NOT_CONFIGURED)).toBeInTheDocument();
  });

  it('resubmits from the stored request with its version', async () => {
    setup(makeRenewal({
      students: STUDENTS,
      request: { version: 3, extra_seats: 7, leavers: [{ student_id: 'b', status: 'withdrawn' }] },
    }));
    mocks.submitRenewal.mockResolvedValueOnce({ version: 4, changed: true });
    render(<RenewalPage />);
    expect(screen.getByRole('checkbox', { name: 'Asha Rao carries on next year' })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Bala Kumar leaving as' })).toHaveValue('withdrawn');
    fireEvent.click(screen.getByRole('button', { name: /resubmit renewal/i }));
    await waitFor(() => expect(mocks.submitRenewal).toHaveBeenCalled(), WAIT);
    expect(mocks.submitRenewal.mock.calls[0][0]).toEqual({
      leavers: [{ student_id: 'b', status: 'withdrawn' }],
      extra_seats: 7,
      expected_version: 3,
    });
  });

  it('on a version conflict reloads and tells the user', async () => {
    setup(makeRenewal({ students: STUDENTS, request: { version: 2 } }));
    mocks.submitRenewal.mockRejectedValueOnce(new InstitutionApiError({
      reason: 'RENEWAL_VERSION_CONFLICT', status: 409,
    }));
    refetch.mockImplementationOnce(async () => {
      current = makeRenewal({
        students: STUDENTS,
        request: { version: 3, leavers: [{ student_id: 'c', status: 'graduated' }] },
      });
    });
    const { rerender } = render(<RenewalPage />);
    fireEvent.click(screen.getByRole('button', { name: /resubmit renewal/i }));
    await waitFor(() => expect(refetch).toHaveBeenCalled(), WAIT);
    rerender(<RenewalPage />);
    expect(await screen.findByText(ERROR_MESSAGES.RENEWAL_VERSION_CONFLICT, {}, WAIT)).toBeInTheDocument();
    // The form now shows the stored version's choices.
    expect(screen.getByRole('checkbox', { name: 'Chitra Devi carries on next year' })).not.toBeChecked();
  });

  it('a read-only college can still submit', async () => {
    setup(makeRenewal({ students: STUDENTS }), { readOnlyReason: 'SUBSCRIPTION_EXPIRED' });
    mocks.submitRenewal.mockResolvedValueOnce({ version: 1, changed: true });
    render(<RenewalPage />);
    expect(screen.getByText(/you can still send your renewal here/i)).toBeInTheDocument();
    const submit = screen.getByRole('button', { name: /submit renewal/i });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.submitRenewal).toHaveBeenCalled(), WAIT);
  });

  it('shows other refusals in place, with plain copy', async () => {
    setup(makeRenewal({ students: STUDENTS }));
    mocks.submitRenewal.mockRejectedValueOnce(new InstitutionApiError({
      reason: 'RENEWAL_NOT_AVAILABLE', status: 422, message: 'renewal_not_available: no seat doc',
    }));
    render(<RenewalPage />);
    fireEvent.click(screen.getByRole('button', { name: /submit renewal/i }));
    expect(await screen.findByText(ERROR_MESSAGES.RENEWAL_NOT_AVAILABLE, {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(/no seat doc/)).not.toBeInTheDocument();
  });

  it('disables submit when no price is set', () => {
    setup(makeRenewal({ students: STUDENTS, price_per_seat_paise: null }));
    render(<RenewalPage />);
    expect(screen.getByRole('button', { name: /submit renewal/i })).toBeDisabled();
    expect(screen.getByText(ERROR_MESSAGES.RENEWAL_PRICE_NOT_SET)).toBeInTheDocument();
  });

  it.each([
    [{ status: 'submitted' }, 'Submitted — waiting for payment confirmation'],
    [{ status: 'confirmed' }, 'Confirmed — your new seat year opens on 1 July 2027'],
    [{ status: 'applied', new_period_end: '2028-06-30' }, 'Applied — renewed until 30 June 2028'],
  ])('status panel: %o', (request, title) => {
    setup(makeRenewal({ students: STUDENTS, request: request as never }));
    render(<RenewalPage />);
    expect(within(screen.getByTestId('renewal-status')).getByText(title)).toBeInTheDocument();
  });

  it('confirmed: the list is locked and there is no submit', () => {
    setup(makeRenewal({ students: STUDENTS, request: { status: 'confirmed' } }));
    render(<RenewalPage />);
    expect(screen.queryByRole('button', { name: /submit/i })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Bala Kumar carries on next year' })).toBeDisabled();
  });

  it('superseded is terminal: plain copy, no list, no submit', () => {
    setup(makeRenewal({
      students: STUDENTS,
      request: { status: 'superseded', superseded_reason: 'year_opened_by_other_payment' },
    }));
    render(<RenewalPage />);
    const panel = within(screen.getByTestId('renewal-status'));
    expect(panel.getByText('Your seat year was already renewed by another payment — no action needed.'))
      .toBeInTheDocument();
    expect(panel.getByText('Contact CareerBOT if this looks wrong.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /submit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('truncated roster: a stored leaver past the cap is kept and sent back, with a note', async () => {
    setup(makeRenewal({
      students: STUDENTS,
      students_total: 25000,
      students_truncated: true,
      request: {
        version: 2,
        leavers: [
          { student_id: 'a', status: 'graduated' },
          { student_id: 'zz-beyond-cap', status: 'withdrawn' },
        ],
      },
    }));
    mocks.submitRenewal.mockResolvedValueOnce({ version: 3, changed: true });
    render(<RenewalPage />);
    const note = within(screen.getByTestId('renewal-truncated'));
    expect(note.getByText(/1 student marked as leaving in your request is not in this list/)).toBeInTheDocument();
    // Both leavers count: 25,000 - 2.
    expect(summaryValue('Continuing students')).toBe('24,998');
    // Edit one listed student; the off-list leaver must survive.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Chitra Devi carries on next year' }));
    fireEvent.click(screen.getByRole('button', { name: /resubmit renewal/i }));
    await waitFor(() => expect(mocks.submitRenewal).toHaveBeenCalled(), WAIT);
    expect(mocks.submitRenewal.mock.calls[0][0].leavers).toEqual([
      { student_id: 'a', status: 'graduated' },
      { student_id: 'zz-beyond-cap', status: 'withdrawn' },
      { student_id: 'c', status: 'graduated' },
    ]);
  });

  it('full roster: a stored leaver no longer enrolled is dropped (it would be refused)', async () => {
    setup(makeRenewal({
      students: STUDENTS,
      request: { version: 2, leavers: [{ student_id: 'gone', status: 'withdrawn' }] },
    }));
    mocks.submitRenewal.mockResolvedValueOnce({ version: 3, changed: true });
    render(<RenewalPage />);
    fireEvent.click(screen.getByRole('button', { name: /resubmit renewal/i }));
    await waitFor(() => expect(mocks.submitRenewal).toHaveBeenCalled(), WAIT);
    expect(mocks.submitRenewal.mock.calls[0][0].leavers).toEqual([]);
  });

  it('confirmed: shows the stored request figures, not a live recalculation, and no payment box', () => {
    setup(makeRenewal({
      students: STUDENTS,
      students_total: 3,
      price_per_seat_paise: 75000,
      request: {
        status: 'confirmed', continuing_count: 1100, extra_seats: 100, seats_total: 1200,
        price_per_seat_paise: 50000, amount_paise: 60000000,
      },
    }));
    render(<RenewalPage />);
    expect(screen.getByText('Your request')).toBeInTheDocument();
    expect(summaryValue('Total seats')).toBe('1,200');
    expect(summaryValue('Price per seat')).toBe('₹500');
    expect(summaryValue('Amount')).toBe('₹6,00,000');
    expect(screen.queryByTestId('renewal-payment')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/extra seats for new students/i)).not.toBeInTheDocument();
  });

  it('submitted and still editable: shows the sent amount beside the preview and flags a change', () => {
    setup(makeRenewal({
      students: STUDENTS,
      price_per_seat_paise: 75000,
      request: { version: 1, seats_total: 2, price_per_seat_paise: 50000, amount_paise: 100000 },
    }));
    render(<RenewalPage />);
    expect(summaryValue('Amount on your sent request')).toBe('₹1,000');
    expect(summaryValue('Amount if you resubmit')).toBe('₹2,250');
    expect(screen.getByTestId('renewal-amount-differs')).toBeInTheDocument();
    expect(screen.getByTestId('renewal-payment')).toBeInTheDocument();
  });

  it('window closed with a submitted request: opening date and the request status', () => {
    setup(makeRenewal({ window_open: false, students: [], request: { status: 'submitted' } }));
    render(<RenewalPage />);
    expect(screen.getByText('Renewal opens on 1 April 2027')).toBeInTheDocument();
    expect(within(screen.getByTestId('renewal-status'))
      .getByText('Submitted — waiting for payment confirmation')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /submit/i })).not.toBeInTheDocument();
  });

  it('a failed reload after a conflict is reported and blocks resubmission', async () => {
    setup(makeRenewal({ students: STUDENTS, request: { version: 2 } }));
    mocks.submitRenewal.mockRejectedValueOnce(new InstitutionApiError({
      reason: 'RENEWAL_VERSION_CONFLICT', status: 409,
    }));
    refetch.mockImplementationOnce(async () => {
      currentError = new InstitutionApiError({ reason: 'NETWORK' });
    });
    const { rerender } = render(<RenewalPage />);
    fireEvent.click(screen.getByRole('button', { name: /resubmit renewal/i }));
    await waitFor(() => expect(refetch).toHaveBeenCalled(), WAIT);
    rerender(<RenewalPage />);
    expect(await screen.findByTestId('renewal-reload-failed', {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/could not be loaded, so it cannot be sent again/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resubmit renewal/i })).toBeDisabled();
  });

  it('a banner from one college is not shown after switching to another', async () => {
    setup(makeRenewal({ institution_id: 'vit', students: STUDENTS }));
    mocks.submitRenewal.mockResolvedValueOnce({ version: 1, changed: true });
    const { rerender } = render(<RenewalPage />);
    fireEvent.click(screen.getByRole('button', { name: /submit renewal/i }));
    expect(await screen.findByText(/request sent/i, {}, WAIT)).toBeInTheDocument();
    current = makeRenewal({ institution_id: 'srm', students: STUDENTS });
    rerender(<RenewalPage />);
    expect(screen.queryByText(/request sent/i)).not.toBeInTheDocument();
  });

  it('shows a seat shortfall', () => {
    setup(makeRenewal({
      students: STUDENTS,
      request: { status: 'applied', new_period_end: '2028-06-30', seats_shortfall: 4 },
    }));
    render(<RenewalPage />);
    expect(screen.getByText('4 more seats needed; contact CareerBOT.')).toBeInTheDocument();
  });

  it('search and department filter narrow the list without changing ticks', () => {
    setup(makeRenewal({ students: STUDENTS }));
    render(<RenewalPage />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Department' }), { target: { value: 'ece' } });
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(screen.getByText('Chitra Devi')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Department' }), { target: { value: '__all__' } });
    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: 'bala' } });
    expect(screen.getByText('Bala Kumar')).toBeInTheDocument();
    expect(screen.queryByText('Chitra Devi')).not.toBeInTheDocument();
    expect(summaryValue('Continuing students')).toBe('2');
  });

  it('pages a large college instead of rendering every row', () => {
    const big = Array.from({ length: 250 }, (_, i) => makeStudent({ id: `s${i}`, full_name: `Student ${i}` }));
    setup(makeRenewal({ students: big }));
    render(<RenewalPage />);
    expect(screen.getAllByRole('checkbox', { name: /carries on next year/ })).toHaveLength(100);
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Student 100')).toBeInTheDocument();
  });
});
