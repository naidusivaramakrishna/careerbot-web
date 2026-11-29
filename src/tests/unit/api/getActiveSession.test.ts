import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn() },
}));

import { httpClient } from '@/modules/foundation/http/http';
import { getActiveSession } from '@/modules/candidate-features/practice/mockTestApi';

const get = httpClient.get as unknown as ReturnType<typeof vi.fn>;

// This PR's main fix: GET /mock-test/active-session returns
// {has_active_session, session}, not {data}. getActiveSession used to read
// response.data.data, which was always undefined -- so the browse page's
// Resume button and "Active" card badge never showed for any session, even
// a genuinely in-progress one.
describe('getActiveSession', () => {
  beforeEach(() => { get.mockReset(); });

  it('reads the session out of the real {has_active_session, session} envelope', async () => {
    const session = { session_id: 's1', company_id: 'tcs', status: 'in_progress' as const, sections: [] };
    get.mockResolvedValueOnce({ data: { has_active_session: true, session } });

    await expect(getActiveSession()).resolves.toEqual(session);
    expect(get).toHaveBeenCalledWith('/mock-test/active-session');
  });

  it('returns null when there is no active session', async () => {
    get.mockResolvedValueOnce({ data: { has_active_session: false, session: null } });
    await expect(getActiveSession()).resolves.toBeNull();
  });

  it('returns null instead of throwing when the request fails', async () => {
    get.mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }));
    await expect(getActiveSession()).resolves.toBeNull();
  });
});
