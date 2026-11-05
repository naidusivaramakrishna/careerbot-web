// Stage 3 P2a-4 S4b (AB#3186): signIn/signOut behaviour pin. Runs unchanged on
// the base tree (authApi calls the jobs/college cleanup directly) and on the
// branch (the same cleanups run through the session cleanup slots). It records
// the exact ORDER of the localStorage removals, window events and the redirect
// (sessionStorage removals are not observable through the test setup's storage
// mock; the college cleanup is pinned by its 'institution-session-changed'
// event), so "same point, same order" is proved by an identical sequence on
// both trees.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) =>
    Promise.resolve({ data: { access_token: 'a', refresh_token: 'r', token_type: 'bearer' }, status: 200, statusText: 'OK', headers: {}, config });
  return mod;
});

import { signIn, signOut } from '@/api/authApi';

const RELEVANT = /^(savedJobs|appliedJobs|careerbot_institution_session|pendingEmailVerification|last_resume_path|builder_fresh_start|token_last_refreshed_at|token_expires_in_seconds|uploaded_resume_filename|__signing_out|code:x|jm_x)$/;
const originalLocation = window.location;
let log: string[] = [];

beforeEach(() => {
  log = [];
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);
  // Spy on the two storage OBJECTS (the test setup's localStorage is not a
  // Storage.prototype instance), tagging which store each removal hit.
  for (const [tag, store] of [['local', localStorage], ['session', sessionStorage]] as const) {
    const realRemove = store.removeItem.bind(store);
    vi.spyOn(store, 'removeItem').mockImplementation((k: string) => {
      if (RELEVANT.test(k)) log.push(`${tag}.remove:${k}`);
      return realRemove(k);
    });
  }
  const realDispatch = window.dispatchEvent.bind(window);
  vi.spyOn(window, 'dispatchEvent').mockImplementation((e: Event) => {
    log.push(`event:${e.type}`);
    return realDispatch(e);
  });
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { set href(v: string) { log.push(`redirect:${v}`); }, get href() { return ''; } },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('authApi signIn/signOut cleanup sequence (AB#3186)', { timeout: 30_000 }, () => {
  it('signOut: clears jobs + college + drafts in exactly the same order, then redirects home', async () => {
    localStorage.setItem('savedJobs', '[1]');
    localStorage.setItem('appliedJobs', '[2]');
    localStorage.setItem('code:x', 'draft');
    sessionStorage.setItem('careerbot_institution_session', '{"x":1}');
    sessionStorage.setItem('jm_x', 'draft');
    await signOut();
    expect(log).toEqual([
      'local.remove:token_last_refreshed_at',
      'local.remove:token_expires_in_seconds',
      'local.remove:uploaded_resume_filename',
      'local.remove:pendingEmailVerification',
      'event:pendingEmailVerificationCleared',
      'local.remove:savedJobs',
      'local.remove:appliedJobs',
      'event:institution-session-changed',
      'event:careerbot-account-changed',
      'redirect:/',
    ]);
    expect(localStorage.getItem('savedJobs')).toBeNull();
    expect(localStorage.getItem('appliedJobs')).toBeNull();
    expect(sessionStorage.getItem('careerbot_institution_session')).toBeNull();
  });

  it('signIn: clears the college session before announcing the account change, as before', async () => {
    sessionStorage.setItem('careerbot_institution_session', '{"x":1}');
    await signIn({ email: 'a@b.c', password: 'x' });
    expect(log).toEqual([
      'event:credits-fetch-required',
      'event:institution-session-changed',
      'event:careerbot-account-changed',
      'local.remove:pendingEmailVerification',
      'event:pendingEmailVerificationCleared',
    ]);
    expect(sessionStorage.getItem('careerbot_institution_session')).toBeNull();
  });
});
