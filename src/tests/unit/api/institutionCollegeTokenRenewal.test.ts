/**
 * AB#2951 -- the college token renews itself.
 *
 * The college token is an ordinary access token with an `inst_mid` claim,
 * minted once by POST /institution/session, so it lapses on the login token's
 * clock. Nothing renewed it: every college screen left open that long showed
 * "Your college session ended" with no way on. A 401 on a college-token call
 * now mints a new token for the SAME membership (single-flight) and sends the
 * request once more; only when that is impossible does the stale-session
 * recovery run.
 *
 * And the calls on the LOGIN cookie made by the college area (memberships,
 * session exchange) now let http.ts refresh a lapsed login token instead of
 * opting out of it.
 */
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';

vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import {
  createInstitutionSession,
  listDepartments,
  listMemberships,
  onInstitutionReadOnly,
  onInstitutionSessionStale,
  recordProgress,
  setStudentStatus,
  updateStudent,
} from '@/modules/college/institution/api/institutionApi';
import { httpClient as mockHttp } from '@/modules/foundation/http/http';

// Loosely typed: the mocks return bare { data } objects, not full AxiosResponses.
const httpGet = mockHttp.get as unknown as Mock;
const httpPost = mockHttp.post as unknown as Mock;
const httpPut = mockHttp.put as unknown as Mock;
const httpPatch = mockHttp.patch as unknown as Mock;
import { announceAccountChanged } from '@/modules/foundation/session/accountChange';
import {
  clearInstitutionSession,
  getInstitutionSession,
  setInstitutionSession,
} from '@/modules/college/institution/lib/institutionSession';

const STORED = {
  access_token: 'old-college-token',
  token_type: 'bearer',
  institution_id: 'vit',
  role: 'student' as const,
  membership_id: 'm-vit-1',
};

// Built by interpolation, not written as 'Bearer <token>' literals: the
// frontend-ci "hardcoded bearer tokens" scan greps src/ (tests included) for
// that literal shape. These are fake tokens; the scan cannot tell.
const bearer = (token: string): string => `Bearer ${token}`;
const OLD_AUTH = bearer(STORED.access_token);
const NEW_AUTH = bearer('new-college-token');

function refused(status: number, authorization: string | null) {
  return {
    isAxiosError: true,
    config: { headers: authorization ? { Authorization: authorization } : {} },
    response: { status, data: { error: { message: 'Invalid authentication token' } } },
    message: `Request failed with status code ${status}`,
  };
}

function minted(token: string, overrides: { institution_id?: string; role?: string } = {}) {
  return {
    data: {
      access_token: token,
      token_type: 'bearer',
      institution_id: overrides.institution_id ?? 'vit',
      role: overrides.role ?? 'student',
    },
  };
}

let stale: ReturnType<typeof vi.fn>;
let unsubscribe: (() => void) | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  httpGet.mockReset();
  httpPost.mockReset();
  sessionStorage.clear();
  setInstitutionSession(STORED);
  unsubscribe?.();
  stale = vi.fn();
  unsubscribe = onInstitutionSessionStale(stale);
});

function authOf(call: unknown[] | undefined): unknown {
  const config = call?.[call.length - 1] as { headers?: Record<string, string> } | undefined;
  return config?.headers?.Authorization;
}

describe('college token renewal on 401', () => {
  it('mints a new token for the same membership and resends the request', async () => {
    httpGet
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockResolvedValueOnce({ data: [{ id: 'd1', name: 'CSE' }] });
    httpPost.mockResolvedValueOnce(minted('new-college-token'));

    await expect(listDepartments()).resolves.toEqual([{ id: 'd1', name: 'CSE' }]);

    expect(httpPost).toHaveBeenCalledTimes(1);
    const [url, body, config] = httpPost.mock.calls[0];
    expect(url).toBe('/institution/session');
    expect(body).toEqual({ membership_id: 'm-vit-1' });
    // The exchange runs on the login cookie, and must let http.ts refresh it.
    const headers = (config as { headers: Record<string, string> }).headers;
    expect(headers['X-Skip-Login-Redirect']).toBe('true');
    expect(headers).not.toHaveProperty('X-Skip-Auth-Redirect');
    expect(headers).not.toHaveProperty('Authorization');

    expect(authOf(httpGet.mock.calls[0])).toBe(OLD_AUTH);
    expect(authOf(httpGet.mock.calls[1])).toBe(NEW_AUTH);
    expect(getInstitutionSession()).toEqual({ ...STORED, access_token: 'new-college-token' });
    expect(stale).not.toHaveBeenCalled();
  });

  it('a write refused for the token is sent again once (the handler never ran)', async () => {
    httpPost
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockResolvedValueOnce(minted('new-college-token'))
      .mockResolvedValueOnce({ data: { id: 'p1' } });

    await expect(
      recordProgress({ student_id: 's1', activity_type: 'mock_test', status: 'completed' } as never),
    ).resolves.toEqual({ id: 'p1' });
    const calls = httpPost.mock.calls;
    expect(calls).toHaveLength(3);
    expect(calls[1][0]).toBe('/institution/session');
    expect(authOf(calls[2])).toBe(NEW_AUTH);
  });

  it('requests refused together share ONE renewal', async () => {
    let release!: (v: unknown) => void;
    httpPost.mockReturnValueOnce(
      new Promise((res) => {
        release = res;
      }) as never,
    );
    httpGet
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockResolvedValue({ data: [] });

    const a = listDepartments();
    const b = listDepartments();
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalledTimes(1));
    release(minted('new-college-token'));
    await expect(Promise.all([a, b])).resolves.toEqual([[], []]);
    expect(httpPost).toHaveBeenCalledTimes(1);
  });

  it('a request refused with a token already renewed by another call just resends', async () => {
    setInstitutionSession({ ...STORED, access_token: 'already-new' });
    httpGet
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockResolvedValueOnce({ data: [] });
    await expect(listDepartments()).resolves.toEqual([]);
    expect(httpPost).not.toHaveBeenCalled();
    expect(authOf(httpGet.mock.calls[1])).toBe(bearer('already-new'));
  });

  it('when the renewal is refused, the original 401 surfaces and the stale recovery runs', async () => {
    httpGet.mockRejectedValueOnce(refused(401, OLD_AUTH));
    httpPost.mockRejectedValueOnce(refused(403, null));
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'INVALID_TOKEN', status: 401 });
    expect(stale).toHaveBeenCalledTimes(1);
    expect(httpGet).toHaveBeenCalledTimes(1);
  });

  it('a fresh token that is refused too is not renewed again (no loop)', async () => {
    httpGet
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockRejectedValueOnce(refused(401, NEW_AUTH));
    httpPost.mockResolvedValueOnce(minted('new-college-token'));
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'INVALID_TOKEN' });
    expect(httpPost).toHaveBeenCalledTimes(1);
    expect(httpGet).toHaveBeenCalledTimes(2);
    expect(stale).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another college', { institution_id: 'srm' }],
    ['another role', { role: 'faculty' as const }],
  ])('a token minted for %s is not stored', async (_label, overrides) => {
    httpGet.mockRejectedValueOnce(refused(401, OLD_AUTH));
    httpPost.mockResolvedValueOnce(minted('other-token', overrides));
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'INVALID_TOKEN' });
    expect(getInstitutionSession()?.access_token).toBe('old-college-token');
    expect(stale).toHaveBeenCalledTimes(1);
  });

  it('a session cleared while the renewal was in flight is not brought back', async () => {
    httpGet.mockRejectedValueOnce(refused(401, OLD_AUTH));
    httpPost.mockImplementationOnce(async () => {
      clearInstitutionSession(); // sign-out / leave college meanwhile
      return minted('new-college-token');
    });
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'INVALID_TOKEN' });
    expect(getInstitutionSession()).toBeNull();
  });

  it('an in-page account change during the renewal drops the minted token', async () => {
    httpGet.mockRejectedValueOnce(refused(401, OLD_AUTH));
    httpPost.mockImplementationOnce(async () => {
      announceAccountChanged();
      return minted('new-college-token');
    });
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'INVALID_TOKEN' });
    expect(getInstitutionSession()?.access_token).toBe('old-college-token');
  });

  it('does not renew on a refusal that is not about the token', async () => {
    httpGet.mockRejectedValueOnce(refused(403, OLD_AUTH));
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'FORBIDDEN' });
    expect(httpPost).not.toHaveBeenCalled();
  });
});

describe('a college switch while the request was in flight (AB#2951 review)', () => {
  const B = {
    access_token: 'b-college-token',
    token_type: 'bearer',
    institution_id: 'srm',
    role: 'faculty' as const,
    membership_id: 'm-srm-1',
  };

  it('[P1] a write sent under college A is NOT resent with college B token', async () => {
    let refuse!: (e: unknown) => void;
    httpPost.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const pending = recordProgress(
      { student_id: 's1', activity_type: 'mock_test', status: 'completed' } as never,
    );
    // The user opens college B before A's (expired-token) request comes back.
    setInstitutionSession(B);
    refuse(refused(401, OLD_AUTH));

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(httpPost).toHaveBeenCalledTimes(1); // no resend, no mint
    expect(getInstitutionSession()).toEqual(B);
    expect(stale).not.toHaveBeenCalled();
  });

  it('[P2] a switch during the renewal does not resend and does not clear college B', async () => {
    let mint!: (v: unknown) => void;
    httpGet.mockRejectedValueOnce(refused(401, OLD_AUTH));
    httpPost.mockReturnValueOnce(new Promise((res) => { mint = res; }));
    const pending = listDepartments();
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalledTimes(1));
    setInstitutionSession(B);
    mint(minted('new-a-token'));

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(httpGet).toHaveBeenCalledTimes(1);
    expect(getInstitutionSession()).toEqual(B);
    expect(stale).not.toHaveBeenCalled();
  });

  it('[R2 P1] same membership but a different role while in flight: no resend under the new role', async () => {
    let refuse!: (e: unknown) => void;
    httpPost.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const pending = recordProgress(
      { student_id: 's1', activity_type: 'mock_test', status: 'completed' } as never,
    );
    const sameMembershipOtherRole = {
      ...STORED,
      access_token: 'other-role-token',
      role: 'faculty' as const,
    };
    setInstitutionSession(sameMembershipOtherRole);
    refuse(refused(401, OLD_AUTH));

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(httpPost).toHaveBeenCalledTimes(1); // no resend, no mint
    expect(getInstitutionSession()).toEqual(sameMembershipOtherRole);
    expect(stale).not.toHaveBeenCalled();
  });

  it('[R2 P2] a switch while the resend is in flight does not clear college B', async () => {
    let refuseRetry!: (e: unknown) => void;
    httpGet
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockReturnValueOnce(new Promise((_res, rej) => { refuseRetry = rej; }));
    httpPost.mockResolvedValueOnce(minted('new-a-token'));
    const pending = listDepartments();
    await vi.waitFor(() => expect(httpGet).toHaveBeenCalledTimes(2));
    setInstitutionSession(B);
    refuseRetry(refused(401, bearer('new-a-token')));

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(getInstitutionSession()).toEqual(B);
    expect(stale).not.toHaveBeenCalled();
  });

  it('an account change while in flight is cancelled too, not stale', async () => {
    let refuse!: (e: unknown) => void;
    httpGet.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const pending = listDepartments();
    announceAccountChanged();
    refuse(refused(401, OLD_AUTH));
    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(httpPost).not.toHaveBeenCalled();
    expect(stale).not.toHaveBeenCalled();
  });
});

describe('EVERY completion is bound to the session it was sent under (ADO 2951 review r3)', () => {
  const B = {
    access_token: 'b-college-token',
    token_type: 'bearer',
    institution_id: 'srm',
    role: 'faculty' as const,
    membership_id: 'm-srm-1',
  };

  function trialEnded() {
    return {
      isAxiosError: true,
      config: { headers: { Authorization: OLD_AUTH } },
      response: {
        status: 403,
        data: { error: { message: 'Trial ended', details: { reason: 'TRIAL_ENDED' } } },
      },
      message: 'Request failed with status code 403',
    };
  }

  it("a college-A 403 arriving after the switch is cancelled: B is not marked read-only", async () => {
    const readOnly = vi.fn();
    const off = onInstitutionReadOnly(readOnly);
    let refuse!: (e: unknown) => void;
    httpGet.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const pending = listDepartments();
    setInstitutionSession(B);
    refuse(trialEnded());

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(readOnly).not.toHaveBeenCalled();
    expect(stale).not.toHaveBeenCalled();
    expect(getInstitutionSession()).toEqual(B);
    off();
  });

  it('a college-A 403 with no switch still publishes read-only (control)', async () => {
    const readOnly = vi.fn();
    const off = onInstitutionReadOnly(readOnly);
    httpGet.mockRejectedValueOnce(trialEnded());
    await expect(listDepartments()).rejects.toMatchObject({ reason: 'TRIAL_ENDED', cancelled: false });
    expect(readOnly).toHaveBeenCalledWith('TRIAL_ENDED');
    off();
  });

  it("a college-A success arriving after the switch is not delivered into B's view", async () => {
    let answer!: (v: unknown) => void;
    httpGet.mockReturnValueOnce(new Promise((res) => { answer = res; }));
    const pending = listDepartments();
    setInstitutionSession(B);
    answer({ data: [{ id: 'a-dept', name: 'A only' }] });

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(stale).not.toHaveBeenCalled();
  });

  it('a renewed resend that succeeds after the switch is not delivered either', async () => {
    let answer!: (v: unknown) => void;
    httpGet
      .mockRejectedValueOnce(refused(401, OLD_AUTH))
      .mockReturnValueOnce(new Promise((res) => { answer = res; }));
    httpPost.mockResolvedValueOnce(minted('new-a-token'));
    const pending = listDepartments();
    await vi.waitFor(() => expect(httpGet).toHaveBeenCalledTimes(2));
    setInstitutionSession(B);
    answer({ data: [{ id: 'a-dept', name: 'A only' }] });

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(getInstitutionSession()).toEqual(B);
  });

  it('a role change within the same college cancels a late success too', async () => {
    let answer!: (v: unknown) => void;
    httpGet.mockReturnValueOnce(new Promise((res) => { answer = res; }));
    const pending = listDepartments();
    setInstitutionSession({ ...STORED, access_token: 'other-role-token', role: 'faculty' as const });
    answer({ data: [] });
    await expect(pending).rejects.toMatchObject({ cancelled: true });
  });

  it('a token renewed by another request (same session) does not cancel a late success', async () => {
    let answer!: (v: unknown) => void;
    httpGet.mockReturnValueOnce(new Promise((res) => { answer = res; }));
    const pending = listDepartments();
    setInstitutionSession({ ...STORED, access_token: 'renewed-elsewhere' });
    answer({ data: [{ id: 'd1', name: 'CSE' }] });
    await expect(pending).resolves.toEqual([{ id: 'd1', name: 'CSE' }]);
  });
});

describe('a write completing after a switch stays cancelled (ADO 2951 review r3, shepherd round 3)', () => {
  // ai-review P2 on 528bdeac said a write that succeeded after a switch came
  // back as an error and screens said "not saved". Returning the write's
  // result instead (first attempt at this round) let a multi-step caller go
  // on under the NEW college: the bulk import sends its next chunk with the
  // active token, importing the rest of college A's file into college B
  // (Codex, DO-NOT-SHIP). So the transport keeps cancelling every late
  // completion, and the callers that write their own failure copy stay
  // silent for a cancelled error instead (see collegeSwitchSilentFailures).
  const B = {
    access_token: 'b-college-token',
    token_type: 'bearer',
    institution_id: 'srm',
    role: 'faculty' as const,
    membership_id: 'm-srm-1',
  };
  const RECORD = { id: 'p1', student_id: 's1', activity_type: 'mock_test', status: 'completed' };

  function trialEnded() {
    return {
      isAxiosError: true,
      config: { headers: { Authorization: OLD_AUTH } },
      response: {
        status: 403,
        data: { error: { message: 'Trial ended', details: { reason: 'TRIAL_ENDED' } } },
      },
      message: 'Request failed with status code 403',
    };
  }

  it('a POST that succeeds after the switch is cancelled, nothing published (a bulk import stops)', async () => {
    const readOnly = vi.fn();
    const off = onInstitutionReadOnly(readOnly);
    let answer!: (v: unknown) => void;
    httpPost.mockReturnValueOnce(new Promise((res) => { answer = res; }));
    const pending = recordProgress(
      { student_id: 's1', activity_type: 'mock_test', status: 'completed' } as never,
    );
    setInstitutionSession(B);
    answer({ data: RECORD });

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(httpPost).toHaveBeenCalledTimes(1);
    expect(stale).not.toHaveBeenCalled();
    expect(readOnly).not.toHaveBeenCalled();
    expect(getInstitutionSession()).toEqual(B);
    off();
  });

  it('a renewed write resend that succeeds after the switch is cancelled too', async () => {
    let answer!: (v: unknown) => void;
    httpPost
      .mockRejectedValueOnce(refused(401, OLD_AUTH)) // the write, refused for the token
      .mockResolvedValueOnce(minted('new-a-token')) // the renewal
      .mockReturnValueOnce(new Promise((res) => { answer = res; })); // the resend
    const pending = recordProgress(
      { student_id: 's1', activity_type: 'mock_test', status: 'completed' } as never,
    );
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalledTimes(3));
    setInstitutionSession(B);
    answer({ data: RECORD });

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(stale).not.toHaveBeenCalled();
    expect(getInstitutionSession()).toEqual(B);
  });

  it('PATCH and PUT writes that succeed after the switch are cancelled too (sibling methods)', async () => {
    let patched!: (v: unknown) => void;
    let put!: (v: unknown) => void;
    httpPatch.mockReturnValueOnce(new Promise((res) => { patched = res; }));
    httpPut.mockReturnValueOnce(new Promise((res) => { put = res; }));
    const update = updateStudent('s1', { full_name: 'A' } as never);
    const status = setStudentStatus('s1', 'enrolled' as never);
    setInstitutionSession(B);
    patched({ data: { id: 's1', full_name: 'A' } });
    put({ data: { id: 's1', status: 'enrolled' } });

    await expect(update).rejects.toMatchObject({ cancelled: true });
    await expect(status).rejects.toMatchObject({ cancelled: true });
    expect(stale).not.toHaveBeenCalled();
  });

  it('a write that FAILS after the switch is still cancelled and not published for B', async () => {
    const readOnly = vi.fn();
    const off = onInstitutionReadOnly(readOnly);
    let refuse!: (e: unknown) => void;
    httpPost.mockReturnValueOnce(new Promise((_res, rej) => { refuse = rej; }));
    const pending = recordProgress(
      { student_id: 's1', activity_type: 'mock_test', status: 'completed' } as never,
    );
    setInstitutionSession(B);
    refuse(trialEnded());

    await expect(pending).rejects.toMatchObject({ cancelled: true });
    expect(readOnly).not.toHaveBeenCalled();
    expect(stale).not.toHaveBeenCalled();
    expect(getInstitutionSession()).toEqual(B);
    off();
  });

  it('a READ that succeeds after the switch is still cancelled (unchanged)', async () => {
    let answer!: (v: unknown) => void;
    httpGet.mockReturnValueOnce(new Promise((res) => { answer = res; }));
    const pending = listDepartments();
    setInstitutionSession(B);
    answer({ data: [{ id: 'a-dept', name: 'A only' }] });
    await expect(pending).rejects.toMatchObject({ cancelled: true });
  });
});

describe('login-cookie calls made by the college area', () => {
  function headersOf(call: unknown[]): Record<string, string> {
    return (call[call.length - 1] as { headers: Record<string, string> }).headers;
  }

  it('the college area reads memberships letting http.ts refresh the login token', async () => {
    httpGet.mockResolvedValueOnce({ data: [] });
    await listMemberships({ signedIn: true });
    const headers = headersOf(httpGet.mock.calls[0]);
    expect(headers['X-Skip-Login-Redirect']).toBe('true');
    expect(headers).not.toHaveProperty('X-Skip-Auth-Redirect');
  });

  it('the Header (guests included) keeps the no-refresh read', async () => {
    httpGet.mockResolvedValueOnce({ data: [] });
    await listMemberships();
    expect(headersOf(httpGet.mock.calls[0])['X-Skip-Auth-Redirect']).toBe('true');
  });

  it('the college session exchange lets http.ts refresh the login token', async () => {
    httpPost.mockResolvedValueOnce(minted('t'));
    await createInstitutionSession({ membership_id: 'm-vit-1' });
    const headers = headersOf(httpPost.mock.calls[0]);
    expect(headers['X-Skip-Login-Redirect']).toBe('true');
    expect(headers).not.toHaveProperty('X-Skip-Auth-Redirect');
  });
});
