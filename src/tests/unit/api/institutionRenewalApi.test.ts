/**
 * Seat renewal on the college side (S3-C3b): the two API calls, the reasons
 * the server refuses with, the CPO-only capability, and the money/date rules
 * the page shows.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const COLLEGE_AUTH = 'Bearer college-token';
vi.mock('@/modules/college/institution/lib/institutionSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/college/institution/lib/institutionSession')>();
  return { ...actual, institutionAuthHeader: () => COLLEGE_AUTH };
});

import {
  getRenewal,
  InstitutionApiError,
  onInstitutionReadOnly,
  submitRenewal,
} from '@/modules/college/institution/api/institutionApi';
import { httpClient as mockHttp } from '@/modules/foundation/http/http';
import { ERROR_MESSAGES } from '@/modules/college/institution/lib/institutionMessages';
import { can } from '@/modules/college/institution/lib/institutionPermissions';
import { navGroupsForRole } from '@/app/institution/_components/nav';
import {
  computeTotals,
  formatDay,
  formatDayAfter,
  formatRupees,
  initialLeavers,
  isEditable,
} from '@/modules/college/seats-renewal/seatRenewal';
import { makeRenewal, makeStudent } from '../../fixtures/renewal';

function refusal(status: number, reason?: string, message = 'refused') {
  return {
    isAxiosError: true,
    config: { headers: { Authorization: COLLEGE_AUTH } },
    response: {
      status,
      data: { error: { message, details: reason ? { reason } : {} } },
    },
    message: `Request failed with status code ${status}`,
  };
}

/** An axios-shaped response for the mocked client. */
const ok = (data: unknown) => ({ data }) as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getRenewal / submitRenewal', () => {
  it('GETs /institution/renewal with the college token and no auth redirect', async () => {
    vi.mocked(mockHttp.get).mockResolvedValueOnce(ok(makeRenewal()));
    const out = await getRenewal();
    const [url, config] = vi.mocked(mockHttp.get).mock.calls[0];
    expect(url).toBe('/institution/renewal');
    expect((config as { headers: Record<string, string> }).headers).toMatchObject({
      Authorization: COLLEGE_AUTH,
      'X-Skip-Auth-Redirect': 'true',
    });
    expect(out.window_open).toBe(true);
  });

  it('PUTs exactly leavers, extra_seats and expected_version (the server forbids extras)', async () => {
    vi.mocked(mockHttp.put).mockResolvedValueOnce(ok({ version: 1, changed: true }));
    await submitRenewal({
      leavers: [{ student_id: 's1', status: 'withdrawn', name: 'x' } as never],
      extra_seats: 5,
      expected_version: 0,
      junk: true,
    } as never);
    const [url, body, config] = vi.mocked(mockHttp.put).mock.calls[0];
    expect(url).toBe('/institution/renewal');
    expect(body).toEqual({
      leavers: [{ student_id: 's1', status: 'withdrawn' }],
      extra_seats: 5,
      expected_version: 0,
    });
    expect((config as { headers: Record<string, string> }).headers.Authorization).toBe(COLLEGE_AUTH);
  });

  it.each([
    [409, 'RENEWAL_VERSION_CONFLICT'],
    [409, 'RENEWAL_ALREADY_CONFIRMED'],
    [422, 'RENEWAL_WINDOW_CLOSED'],
    [422, 'RENEWAL_NOT_AVAILABLE'],
    [422, 'RENEWAL_PRICE_NOT_SET'],
    [422, 'RENEWAL_LEAVER_INVALID'],
    [422, 'INVALID_REQUEST'],
    [403, 'FORBIDDEN'],
  ])('maps %i %s to its own reason with copy', async (status, reason) => {
    vi.mocked(mockHttp.put).mockRejectedValueOnce(refusal(status, reason));
    const err = await submitRenewal({ leavers: [], extra_seats: 0, expected_version: 0 })
      .then(() => null, (e: unknown) => e) as InstitutionApiError;
    expect(err).toBeInstanceOf(InstitutionApiError);
    expect(err.reason).toBe(reason);
    expect(ERROR_MESSAGES[err.reason]).toBeTruthy();
  });

  it('every renewal reason has plain copy without internal words', () => {
    const renewal = Object.entries(ERROR_MESSAGES).filter(([k]) => k.startsWith('RENEWAL_'));
    expect(renewal.map(([k]) => k).sort()).toEqual([
      'RENEWAL_ALREADY_CONFIRMED', 'RENEWAL_LEAVER_INVALID', 'RENEWAL_NOT_AVAILABLE',
      'RENEWAL_PRICE_NOT_SET', 'RENEWAL_VERSION_CONFLICT', 'RENEWAL_WINDOW_CLOSED',
    ]);
    renewal.forEach(([, text]) => {
      expect(text).not.toMatch(/version|409|422|request_id|expected_/i);
    });
  });

  it('falls back on status when the reason is unknown', async () => {
    vi.mocked(mockHttp.put).mockRejectedValueOnce(refusal(409, 'SOMETHING_NEW'));
    const err = await submitRenewal({ leavers: [], extra_seats: 0, expected_version: 2 })
      .then(() => null, (e: unknown) => e) as InstitutionApiError;
    expect(err.reason).toBe('CONFLICT');
  });

  it('a renewal refusal does not flip the college read-only', async () => {
    const listener = vi.fn();
    const off = onInstitutionReadOnly(listener);
    try {
      vi.mocked(mockHttp.put).mockRejectedValueOnce(refusal(422, 'RENEWAL_WINDOW_CLOSED'));
      await submitRenewal({ leavers: [], extra_seats: 0, expected_version: 0 }).catch(() => null);
    } finally {
      off();
    }
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('renew_seats capability', () => {
  it('is the CPO\'s alone', () => {
    expect(can('cpo', 'renew_seats')).toBe(true);
    expect(can('hod', 'renew_seats')).toBe(false);
    expect(can('faculty', 'renew_seats')).toBe(false);
    expect(can('student', 'renew_seats')).toBe(false);
  });

  it('puts Seat renewal in the CPO nav only', () => {
    const hrefs = (role: 'cpo' | 'hod' | 'faculty' | 'student') =>
      navGroupsForRole(role).flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs('cpo')).toContain('/institution/renewal');
    expect(hrefs('hod')).not.toContain('/institution/renewal');
    expect(hrefs('faculty')).not.toContain('/institution/renewal');
    expect(hrefs('student')).not.toContain('/institution/renewal');
  });
});

describe('seatRenewal helpers', () => {
  it('formats paise as rupees in Indian grouping', () => {
    expect(formatRupees(123456700)).toBe('₹12,34,567');
    expect(formatRupees(50050)).toBe('₹500.5');
    expect(formatRupees(null)).toBe('—');
  });

  it('reads a calendar day as that day, and the day after a year end', () => {
    expect(formatDay('2027-04-01')).toBe('1 April 2027');
    expect(formatDayAfter('2027-06-30')).toBe('1 July 2027');
    expect(formatDay(null)).toBe('—');
  });

  it('counts continuing from the whole college, not the rows on screen', () => {
    expect(computeTotals(20000, 1200, 300, 50000)).toEqual({
      continuing: 18800, extraSeats: 300, seatsTotal: 19100, amountPaise: 19100 * 50000,
    });
    expect(computeTotals(10, 2, -3, null)).toEqual({
      continuing: 8, extraSeats: 0, seatsTotal: 8, amountPaise: null,
    });
  });

  it('starts from the suggestions, or from the request already sent', () => {
    const students = [
      makeStudent({ id: 'a', suggested: 'leaving', suggested_status: 'graduated' }),
      makeStudent({ id: 'b', suggested: 'leaving', suggested_status: null }),
      makeStudent({ id: 'c' }),
    ];
    expect(initialLeavers(makeRenewal({ students }))).toEqual({ a: 'graduated', b: 'graduated' });
    const sent = makeRenewal({
      students,
      request: { leavers: [{ student_id: 'c', status: 'withdrawn' }] },
    });
    expect(initialLeavers(sent)).toEqual({ c: 'withdrawn' });
  });

  it('is editable until the payment is confirmed', () => {
    expect(isEditable(makeRenewal())).toBe(true);
    expect(isEditable(makeRenewal({ request: { status: 'submitted' } }))).toBe(true);
    expect(isEditable(makeRenewal({ request: { status: 'confirmed' } }))).toBe(false);
    // Terminal: another payment already opened the year.
    expect(isEditable(makeRenewal({ request: { status: 'superseded' } }))).toBe(false);
    expect(isEditable(makeRenewal({ window_open: false }))).toBe(false);
    // A request from an earlier year does not lock this one.
    expect(isEditable(makeRenewal({ request: { status: 'applied', for_period_end: '2026-06-30' } })))
      .toBe(true);
  });
});
