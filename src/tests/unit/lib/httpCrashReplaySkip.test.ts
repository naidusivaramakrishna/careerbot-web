// #363: lib/http.ts treats a 500 with a plain-text body as "the backend crashed on
// an expired token": it refreshes the token and replays the request once. A
// caller with its own retry loop (mock-test generate) sets `_skipCrashReplay`:
// the refresh still happens, the replay does not, so the caller's next attempt is
// the only re-send. Everything else keeps refresh-and-replay.
//
// Real lib/http.ts client; only the transport is replaced (same method as
// httpAiRetrySkip.test.ts).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const transport = vi.hoisted(() => ({ calls: [] as string[], expiredSeen: 0 }));

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) => {
    const url = String(config.url ?? '');
    transport.calls.push(`${String(config.method).toUpperCase()} ${url}`);
    const fail = (status: number, data: unknown) => Promise.reject(
      Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true, config, response: { status, statusText: 'x', data, headers: {}, config },
      })
    );
    if (url.endsWith('/crash')) return fail(500, 'Internal Server Error');
    if (url.endsWith('/expired') && transport.expiredSeen++ === 0) return fail(401, { error: { error_code: 'UNAUTHORIZED' } });
    return Promise.resolve({ data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config });
  };
  return mod;
});

import { httpClient } from '@/modules/foundation/http/http';

const count = (suffix: string) => transport.calls.filter(c => c.endsWith(suffix)).length;
const refreshes = () => transport.calls.filter(c => c.includes('/auth/refresh')).length;

describe('lib/http plain-text-500 crash branch and _skipCrashReplay', { timeout: 300_000 }, () => {
  beforeEach(() => { transport.calls.length = 0; transport.expiredSeen = 0; });

  it('control: by default it refreshes and replays the request once', async () => {
    await expect(httpClient.post('/x/crash', {})).rejects.toBeTruthy();
    expect(count('/crash')).toBe(2);
    expect(refreshes()).toBe(1);
  });

  it('with _skipCrashReplay it still refreshes but does not replay, and returns the original 500', async () => {
    const err = await httpClient.post('/x/crash', {}, { _skipCrashReplay: true }).then(
      () => { throw new Error('expected rejection'); },
      (e: { response?: { status?: number; data?: unknown } }) => e,
    );
    expect(count('/crash')).toBe(1);
    expect(refreshes()).toBe(1);
    expect(err.response?.status).toBe(500);
    expect(err.response?.data).toBe('Internal Server Error');
  });

  it('with _skipCrashReplay a request queued behind an in-flight refresh is not replayed either', async () => {
    const results = await Promise.allSettled([
      httpClient.post('/x/crash', {}, { _skipCrashReplay: true }),
      httpClient.post('/x/crash', {}, { _skipCrashReplay: true }),
    ]);
    expect(results.map(r => r.status)).toEqual(['rejected', 'rejected']);
    expect(refreshes()).toBe(1); // the second one waited on the first one's refresh
    expect(count('/crash')).toBe(2);
  });

  it('with _skipCrashReplay a real 401 is still refreshed and replayed', async () => {
    const res = await httpClient.post('/x/expired', {}, { _skipCrashReplay: true });
    expect(res.data).toEqual({ ok: true });
    expect(count('/expired')).toBe(2);
    expect(refreshes()).toBe(1);
  });
});
