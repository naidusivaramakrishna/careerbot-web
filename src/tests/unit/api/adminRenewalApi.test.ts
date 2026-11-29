/**
 * W2: the admin console's seat renewal calls (adminInstitutionsApi).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}));

import {
  AdminInstitutionError,
  confirmCollegeRenewal,
  getCollegeRenewal,
  setCollegePrincipalEmail,
} from '@/api/adminInstitutionsApi';
import { httpClient as mockHttp } from '@/modules/foundation/http/http';
import { RENEWAL_CONFIRM_MESSAGES, renewalConfirmMessage } from '@/modules/college/institution/lib/institutionMessages';

function apiError(status: number, reason: string, message = 'refused') {
  return { isAxiosError: true, response: { status, data: { error: { message, details: { reason } } } } };
}

/** An axios-shaped response for the mocked client. */
const ok = (data: unknown) => ({ data }) as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getCollegeRenewal', () => {
  it('GETs the college renewal by encoded id', async () => {
    vi.mocked(mockHttp.get).mockResolvedValueOnce(ok({ id: 'vit', request: null }));
    await getCollegeRenewal('vit chennai');
    expect(vi.mocked(mockHttp.get).mock.calls[0][0]).toBe('/admin/institutions/vit%20chennai/renewal');
  });
});

describe('confirmCollegeRenewal', () => {
  it('sends the payment reference as the Idempotency-Key, trimmed, with expected_version', async () => {
    vi.mocked(mockHttp.post).mockResolvedValueOnce(ok({ idempotent_replay: false }));
    await confirmCollegeRenewal('vit', 3, '  UTR123456  ');
    const [url, body, config] = vi.mocked(mockHttp.post).mock.calls[0];
    expect(url).toBe('/admin/institutions/vit/renewal/confirm');
    expect(body).toEqual({ expected_version: 3 });
    expect(config).toEqual({ headers: { 'Idempotency-Key': 'UTR123456' } });
  });

  it.each(['', '   ', 'x'.repeat(129)])('refuses a reference of %j without calling', async (ref) => {
    const err = await confirmCollegeRenewal('vit', 1, ref).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdminInstitutionError);
    expect((err as AdminInstitutionError).reason).toBe('INVALID_REQUEST');
    expect(mockHttp.post).not.toHaveBeenCalled();
  });

  it('accepts a 128-character reference', async () => {
    vi.mocked(mockHttp.post).mockResolvedValueOnce(ok({}));
    await confirmCollegeRenewal('vit', 1, 'x'.repeat(128));
    expect(mockHttp.post).toHaveBeenCalled();
  });

  it.each([
    [409, 'RENEWAL_ALREADY_CONFIRMED'],
    [409, 'RENEWAL_VERSION_CONFLICT'],
    [409, 'RENEWAL_PRICE_CHANGED'],
    [409, 'RENEWAL_PAYMENT_REFERENCE_USED'],
    [422, 'RENEWAL_SEATS_SHORT'],
    [422, 'RENEWAL_NOT_FOUND'],
    [422, 'INVALID_REQUEST'],
  ])('maps %i %s to its reason and plain copy', async (status, reason) => {
    vi.mocked(mockHttp.post).mockRejectedValueOnce(apiError(status, reason, 'internal text'));
    const err = await confirmCollegeRenewal('vit', 1, 'UTR1').catch((e: unknown) => e) as AdminInstitutionError;
    expect(err.status).toBe(status);
    expect(err.reason).toBe(reason);
    expect(renewalConfirmMessage(err.reason, err.status)).toBe(RENEWAL_CONFIRM_MESSAGES[reason]);
  });

  it('a 403 without a known reason reads as a permission problem', () => {
    expect(renewalConfirmMessage('UNKNOWN', 403)).toBe(RENEWAL_CONFIRM_MESSAGES.FORBIDDEN);
    expect(renewalConfirmMessage('UNKNOWN', 500)).toMatch(/could not confirm/i);
  });
});

describe('setCollegePrincipalEmail', () => {
  it('PUTs the address', async () => {
    vi.mocked(mockHttp.put).mockResolvedValueOnce(ok({ id: 'vit', principal_email: 'p@x.edu', changed: true }));
    await setCollegePrincipalEmail('vit', 'p@x.edu');
    expect(vi.mocked(mockHttp.put).mock.calls[0]).toEqual([
      '/admin/institutions/vit/principal-email', { principal_email: 'p@x.edu' },
    ]);
  });

  it('sends null to clear it', async () => {
    vi.mocked(mockHttp.put).mockResolvedValueOnce(ok({ id: 'vit', principal_email: null, changed: true }));
    await setCollegePrincipalEmail('vit', null);
    expect(vi.mocked(mockHttp.put).mock.calls[0][1]).toEqual({ principal_email: null });
  });
});
