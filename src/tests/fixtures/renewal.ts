/** Builders for the seat renewal payloads (GET /institution/renewal). */
import type {
  RenewalOverview,
  RenewalRequestView,
  RenewalStudent,
} from '@/modules/college/institution/types/institution';

export function makeStudent(overrides: Partial<RenewalStudent> = {}): RenewalStudent {
  const id = overrides.id ?? 's1';
  return {
    id,
    full_name: `Student ${id}`,
    admission_number: `ADM-${id}`,
    department_id: 'cse',
    department_name: 'Computer Science',
    batch_year: 2028,
    suggested: 'continue',
    suggested_status: null,
    note: null,
    ...overrides,
  };
}

export function makeRequest(overrides: Partial<RenewalRequestView> = {}): RenewalRequestView {
  return {
    id: 'req-1',
    for_period_end: '2027-06-30',
    status: 'submitted',
    version: 1,
    leavers: [],
    extra_seats: 0,
    continuing_count: 0,
    seats_total: 0,
    price_per_seat_paise: 50000,
    amount_paise: 0,
    gst_percent: 18,
    submitted_at: '2027-04-02T10:00:00Z',
    confirmed_at: null,
    continuing_at_confirm: null,
    applied_at: null,
    new_period_end: null,
    seats_shortfall: null,
    superseded_reason: null,
    ...overrides,
  };
}

type RenewalOverrides = Omit<Partial<RenewalOverview>, 'request'> & {
  request?: Partial<RenewalRequestView> | null;
};

export function makeRenewal(overrides: RenewalOverrides = {}): RenewalOverview {
  const { request, ...rest } = overrides;
  const students = rest.students ?? [makeStudent()];
  return {
    institution_id: 'vit',
    available: true,
    reason: null,
    window_open: true,
    for_period_end: '2027-06-30',
    opens_on: '2027-04-01',
    period_ended: false,
    new_period_end: '2028-06-30',
    skipped_years: 0,
    price_per_seat_paise: 50000,
    gst_percent: 18,
    payment: {
      account_name: 'CareerBOT Pvt Ltd',
      account_number: '1234567890',
      ifsc: 'HDFC0001234',
      bank_branch: 'HDFC, Chennai',
      upi_id: 'careerbot@hdfc',
      configured: true,
    },
    students_total: students.length,
    students_truncated: false,
    ...rest,
    students,
    request: request === undefined || request === null ? null : makeRequest(request),
  };
}
