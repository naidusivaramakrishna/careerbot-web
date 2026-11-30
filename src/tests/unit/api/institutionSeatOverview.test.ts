/**
 * T14: the seat card's client call. GET /institution/seats on the college
 * session, nothing in the URL naming a college (the server scopes it).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const FAKE_COLLEGE_TOKEN = 'Bearer test-token';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

vi.mock('@/modules/college/institution/lib/institutionSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/modules/college/institution/lib/institutionSession')>();
  return { ...actual, institutionAuthHeader: () => FAKE_COLLEGE_TOKEN };
});

import { InstitutionApiError, getSeatOverview } from '@/modules/college/institution/api/institutionApi';
import { httpClient as mockHttpClient } from '@/modules/foundation/http/http';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('getSeatOverview', () => {
  it('GETs the caller\'s own college seats on the college session', async () => {
    const body = { on_seats: false,
                   students: { total: 3, invited: 1, signed_up: 1, not_invited: 1 } };
    vi.mocked(mockHttpClient.get).mockResolvedValueOnce({ data: body } as never);
    await expect(getSeatOverview()).resolves.toEqual(body);
    const [url, config] = vi.mocked(mockHttpClient.get).mock.calls[0];
    expect(url).toMatch(/\/institution\/seats$/);
    expect(config).toMatchObject({
      headers: { Authorization: FAKE_COLLEGE_TOKEN, 'X-Skip-Auth-Redirect': 'true' },
    });
  });

  it('throws an InstitutionApiError on a refusal', async () => {
    vi.mocked(mockHttpClient.get).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 403, data: {} },
      message: 'Request failed with status code 403',
    });
    await expect(getSeatOverview()).rejects.toBeInstanceOf(InstitutionApiError);
  });
});
