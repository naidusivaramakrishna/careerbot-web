import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn() },
}));

import { httpClient } from '@/modules/foundation/http/http';
import { getCompanyAttempts } from '@/modules/candidate-features/practice/mockTestApi';

const get = httpClient.get as unknown as ReturnType<typeof vi.fn>;

// careerbot-api #727: GET /mock-test/companies/attempts returns
// CompanyAttemptsResponse = {"attempts": {company_id: count}}.
describe('getCompanyAttempts', () => {
  beforeEach(() => { get.mockReset(); });

  it('reads the attempts map from the {attempts} envelope', async () => {
    get.mockResolvedValueOnce({ data: { attempts: { tcs: 2, infosys: 1 } } });
    await expect(getCompanyAttempts()).resolves.toEqual({ tcs: 2, infosys: 1 });
    expect(get).toHaveBeenCalledWith('/mock-test/companies/attempts');
  });

  it('returns {} when the envelope has no attempts', async () => {
    get.mockResolvedValueOnce({ data: {} });
    await expect(getCompanyAttempts()).resolves.toEqual({});
  });

  it('returns {} instead of throwing when the request fails, so the list still renders', async () => {
    get.mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }));
    await expect(getCompanyAttempts()).resolves.toEqual({});
  });
});
