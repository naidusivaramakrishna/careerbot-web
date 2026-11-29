/**
 * /api/avatar/eligibility: only listed testers may pick the own 2D avatar (beta).
 * Everything else (switch off, no list, no cookie, bad token, not listed) says no.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const state = { cookies: {} as Record<string, string> };
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (k: string) => (state.cookies[k] ? { value: state.cookies[k] } : undefined) }),
}));
// Fake jose that still checks the KEY: a token is "<state>|<secret it was signed with>|<sub>".
// It verifies only if the key the route passes decodes to that exact secret, so these tests fail if
// the route picks the wrong secret, the wrong order, or an empty key. (Real jose cannot run under this
// suite's jsdom setup: TextEncoder output is a different-realm Uint8Array that jose refuses.)
const keysSeen: string[] = [];
vi.mock('jose', () => ({
  jwtVerify: async (tok: string, key: Uint8Array) => {
    const used = new TextDecoder().decode(key);
    keysSeen.push(used);
    const [state, signedWith, sub] = tok.split('|');
    if (state === 'expired') throw new Error('"exp" claim timestamp check failed');
    if (state !== 'ok' || !used || signedWith !== used) throw new Error('signature verification failed');
    return { payload: { sub } };
  },
}));
vi.mock('@/modules/foundation/tracing/withApiMetrics', () => ({
  withApiMetrics: (_r: string, _m: string, h: () => Promise<Response>) => h,
}));

import { GET } from '@/app/api/avatar/eligibility/route';
import { allowAllUsers, testerIdsFromEnv } from '@/lib/ownAvatarEligibility';

const SECRET = 'test-secret-for-own-avatar';
const token = async (sub: string, signedWith = SECRET, state = 'ok') => `${state}|${signedWith}|${sub}`;
const call = async () => (await (GET as unknown as () => Promise<Response>)()).json();
const callFull = async () => { const r = await (GET as unknown as () => Promise<Response>)(); return { status: r.status, body: await r.json() }; };
const UNKNOWN_401 = { status: 401, body: { eligible: null } };

const saved = { ...process.env };
beforeEach(() => {
  state.cookies = {};
  keysSeen.length = 0;
  delete process.env.JWT_SECRET_KEY;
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
  it('signed out: 401 unknown (the client keeps a tester choice)', async () => {
    expect(await callFull()).toEqual(UNKNOWN_401);
  });
  it('valid login not on the list: 200 not eligible (the client forgets choices)', async () => {
    state.cookies.access_token = await token('student-9');
    expect(await callFull()).toEqual({ status: 200, body: { eligible: false } });
  });
  it('token signed with another secret (forged): not eligible', async () => {
    state.cookies.access_token = await token('tester-1', 'some-other-secret');
    expect(await callFull()).toEqual(UNKNOWN_401);
  });
  it('the tester list never reaches the browser', async () => {
    state.cookies.access_token = await token('tester-1');
    const body = JSON.stringify(await call());
    expect(body).not.toContain('tester-2');
  });
  it('backend secret name JWT_SECRET_KEY works like middleware', async () => {
    delete process.env.JWT_SECRET; process.env.JWT_SECRET_KEY = 'backend-name-secret';
    state.cookies.access_token = await token('tester-1', 'backend-name-secret');
    expect(await call()).toEqual({ eligible: true });
    expect(keysSeen).toEqual(['backend-name-secret']);
  });
  it('JWT_SECRET wins over JWT_SECRET_KEY when both are set (middleware order)', async () => {
    process.env.JWT_SECRET_KEY = 'other';
    state.cookies.access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: true });
    expect(keysSeen).toEqual([SECRET]);
  });
  it('expired login: 401 unknown, not "not a tester"', async () => {
    state.cookies.access_token = await token('tester-1', SECRET, 'expired');
    expect(await callFull()).toEqual(UNKNOWN_401);
  });
  it('both cookies present: the user cookie is checked (middleware order)', async () => {
    state.cookies.access_token = await token('student-9');
    state.cookies.admin_access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: false });
  });
  it('no secret at all: 401 unknown (cannot verify), never eligible', async () => {
    delete process.env.JWT_SECRET; delete process.env.JWT_SECRET_KEY;
    state.cookies.access_token = await token('tester-1');
    expect(await callFull()).toEqual(UNKNOWN_401);
  });
  it('staff signed in with the admin cookie only: checked like middleware', async () => {
    state.cookies.admin_access_token = await token('tester-1');
    expect(await call()).toEqual({ eligible: true });
  });
  it('list `*`: every user with a valid login is eligible', async () => {
    process.env.OWN_AVATAR_TESTER_USER_IDS = '*';
    state.cookies.access_token = await token('student-9');
    expect(await call()).toEqual({ eligible: true });
  });
  it('list `*` does not skip the login check: signed out stays 401 unknown', async () => {
    process.env.OWN_AVATAR_TESTER_USER_IDS = '*';
    expect(await callFull()).toEqual(UNKNOWN_401);
  });
  it('list `*` does not skip the login check: forged token not eligible', async () => {
    process.env.OWN_AVATAR_TESTER_USER_IDS = '*';
    state.cookies.access_token = await token('student-9', 'some-other-secret');
    expect((await callFull()).body.eligible).not.toBe(true);
  });
  it('list `*` with the master switch off: not eligible', async () => {
    process.env.OWN_AVATAR_TESTER_USER_IDS = '*';
    process.env.OWN_AVATAR_ENABLED = 'false';
    state.cookies.access_token = await token('student-9');
    expect(await call()).toEqual({ eligible: false });
  });
  it('allowAllUsers only for an exact `*` entry', () => {
    expect(allowAllUsers(testerIdsFromEnv(' * '))).toBe(true);
    expect(allowAllUsers(testerIdsFromEnv('a,*'))).toBe(true);
    expect(allowAllUsers(testerIdsFromEnv('a*,b'))).toBe(false);
    expect(allowAllUsers(testerIdsFromEnv(''))).toBe(false);
  });
  it('tester list parsing trims spaces and drops empties', () => {
    expect([...testerIdsFromEnv(' a , ,b,')]).toEqual(['a', 'b']);
    expect(testerIdsFromEnv(undefined).size).toBe(0);
  });
});
