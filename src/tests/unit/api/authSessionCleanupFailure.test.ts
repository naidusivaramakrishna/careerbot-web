// Stage 3 P2a-4 S4b (AB#3186): failure contract. If the college cleanup throws,
// signIn/signOut reject at that point and do NOT announce the account change or
// redirect - exactly as on the base tree, where authApi called the function
// directly. Runs unchanged on base and branch (both reach
// '@/lib/institutionSession', which is mocked to throw).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/modules/college/institution/lib/institutionSession', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  clearInstitutionSession: () => { throw new Error('college cleanup failed'); },
}));

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) =>
    Promise.resolve({ data: { access_token: 'a', refresh_token: 'r', token_type: 'bearer' }, status: 200, statusText: 'OK', headers: {}, config });
  return mod;
});

import { signIn, signOut } from '@/modules/foundation/auth/doors/sessionAuth';

const originalLocation = window.location;
let events: string[] = [];
let redirects: string[] = [];

beforeEach(() => {
  events = []; redirects = [];
  vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true } as Response);
  const realDispatch = window.dispatchEvent.bind(window);
  vi.spyOn(window, 'dispatchEvent').mockImplementation((e: Event) => { events.push(e.type); return realDispatch(e); });
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { set href(v: string) { redirects.push(v); }, get href() { return ''; } },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

describe('authApi cleanup failure contract (AB#3186)', { timeout: 300_000 }, () => {
  it('signOut rejects at the college cleanup: no account-changed event, no redirect', async () => {
    localStorage.setItem('savedJobs', '[1]');
    await expect(signOut()).rejects.toThrow('college cleanup failed');
    expect(localStorage.getItem('savedJobs')).toBeNull(); // jobs cleanup (earlier) still ran
    expect(events).not.toContain('careerbot-account-changed');
    expect(redirects).toEqual([]);
  });

  it('signIn rejects at the college cleanup: no account-changed event', async () => {
    await expect(signIn({ email: 'a@b.c', password: 'x' })).rejects.toThrow('college cleanup failed');
    expect(events).not.toContain('careerbot-account-changed');
  });
});
