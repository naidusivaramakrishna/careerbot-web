/**
 * /api/avatar/eligibility: only listed testers may pick the own 2D avatar (beta).
 * Everything else (switch off, no list, no cookie, bad token, not listed) says no.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const state = { cookies: {} as Record<string, string> };
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => (state.cookies[k] ? { value: state.cookies[k] } : undefined) }),
}));
// jose's real signature check is jose's job; here a token "valid:<sub>" verifies and anything else is rejected
// (jsdom's TextEncoder output is a different-realm Uint8Array that real jose refuses).
vi.mock('jose', () => ({
  jwtVerify: async (tok: string) => {
    if (tok.startsWith('valid:')) return { payload: { sub: tok.slice(6) } };
    throw new Error('signature verification failed');
  },
}));
vi.mock('@/lib/observability/withApiMetrics', () => ({
  withApiMetrics: (_r: string, _m: string, h: () => Promise<Response>) => h,
}));

import { GET } from '@/app/api/avatar/eligibility/route';
import { testerIdsFromEnv } from '@/lib/ownAvatarEligibility';

const SECRET = 'test-secret-for-own-avatar';
const token = async (sub: string, forged = false) => (forged ? 'forged:' : 'valid:') + sub;
const call = async () => (await (GET as unknown as () => Promise<Response>)()).json();

const saved = { ...process.env };
beforeEach(() => {
  state.cookies = {};
  process.env.JWT_SECRET = SECRET;
  process.env.OWN_AVATAR_ENABLED = 'true';
  process.env.OWN_AVATAR_TESTER_USER_IDS = 'tester-1, tester-2';
});
afterEach(() => { process.env = { ...saved }; });

describe('own avatar eligibility', () => {
  it('listed tester with a valid token: eligible', async () => {
    state.cookies.access_token = await token('tester-2');
    expect(await call()).toEqual({ eligible: true });
  });
  it('signed-in user who is not listed: not eligible', async () => {
    state.cookies.access_token = await token('student-9');
    expect(await call()).toEqual({ eligible: false });
  });
  it('master switch off: not eligible, even for a listed tester', async () => {
    process.env.OWN_AVATAR_ENABLED = 'false';
    state.cookies.access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: false });
  });
  it('switch unset (default): not eligible', async () => {
    delete process.env.OWN_AVATAR_ENABLED;
    state.cookies.access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: false });
  });
  it('no tester list: not eligible', async () => {
    delete process.env.OWN_AVATAR_TESTER_USER_IDS;
    state.cookies.access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: false });
  });
  it('signed out: not eligible', async () => {
    expect(await call()).toEqual({ eligible: false });
  });
  it('token signed with another secret (forged): not eligible', async () => {
    state.cookies.access_token = await token('tester-1', true);
    expect(await call()).toEqual({ eligible: false });
  });
  it('the tester list never reaches the browser', async () => {
    state.cookies.access_token = await token('tester-1');
    const body = JSON.stringify(await call());
    expect(body).not.toContain('tester-2');
  });
  it('backend secret name JWT_SECRET_KEY works like middleware', async () => {
    delete process.env.JWT_SECRET; process.env.JWT_SECRET_KEY = SECRET;
    state.cookies.access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: true });
  });
  it('no secret at all: not eligible', async () => {
    delete process.env.JWT_SECRET; delete process.env.JWT_SECRET_KEY;
    state.cookies.access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: false });
  });
  it('staff signed in with the admin cookie only: checked like middleware', async () => {
    state.cookies.admin_access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: true });
  });
  it('tester list parsing trims spaces and drops empties', () => {
    expect([...testerIdsFromEnv(' a , ,b,')]).toEqual(['a', 'b']);
    expect(testerIdsFromEnv(undefined).size).toBe(0);
  });
});
