// Stage 3 P2a-4 S2 (AB#3124): the college refusal event stays EAGER.
// lib/http.ts reads a 403 COLLEGE_FEATURE_DISABLED refusal and dispatches the
// raw window event 'careerbot-college-feature-refused' itself, synchronously,
// in its 403 branch. Since S2 it gets the two functions from
// foundation/api-refusal instead of lib/collegeFeatures - this test proves the
// event still fires without anyone importing lib/collegeFeatures, exactly as on
// the base (where http.ts imported collegeFeatures itself). The same file
// passes on the base tree.
//
// Real lib/http.ts client; only the transport is replaced (same method as
// httpCrashReplaySkip.test.ts). This file never imports lib/collegeFeatures.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const transport = vi.hoisted(() => ({ withCredentials: [] as unknown[] }));

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) => {
    const url = String(config.url ?? '').split('?')[0];
    transport.withCredentials.push(config.withCredentials);
    const fail = (status: number, data: unknown) => Promise.reject(
      Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true, config, response: { status, statusText: 'x', data, headers: {}, config },
      })
    );
    if (url.endsWith('/refused')) {
      return fail(403, { success: false, error: { error_code: 'HTTP_403', details: { error: 'COLLEGE_FEATURE_DISABLED', feature: 'mock_test', reason: 'x' } } });
    }
    if (url.endsWith('/refused-unknown-feature')) {
      return fail(403, { error: { details: { error: 'COLLEGE_FEATURE_DISABLED', feature: 'not_an_engine' } } });
    }
    if (url.endsWith('/forbidden')) return fail(403, { error: { error_code: 'TENANT_MISMATCH' } });
    if (url.endsWith('/unauthorized')) return fail(401, { error: { error_code: 'UNAUTHORIZED' } });
    if (url.endsWith('/server-error')) return fail(500, { error: { error_code: 'INTERNAL' } });
    return Promise.resolve({ data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config });
  };
  return mod;
});

import { httpClient } from '@/modules/foundation/http/http';

const EVENT = 'careerbot-college-feature-refused';
let heard: unknown[] = [];
const listener = (e: Event) => { heard.push((e as CustomEvent<unknown>).detail); };

const rejection = (p: Promise<unknown>) => p.then(
  () => { throw new Error('expected rejection'); },
  (e: { response?: { status?: number } }) => e,
);

describe('lib/http: college refusal event is dispatched eagerly by the http client', { timeout: 300_000 }, () => {
  beforeEach(() => { heard = []; transport.withCredentials.length = 0; window.addEventListener(EVENT, listener); });
  afterEach(() => { window.removeEventListener(EVENT, listener); });

  it('a 403 COLLEGE_FEATURE_DISABLED dispatches the raw window event once with the feature, and rejects with the same error', async () => {
    const err = await rejection(httpClient.post('/mock-test/start/refused', {}));
    expect(heard).toEqual(['mock_test']);
    expect(err.response?.status).toBe(403);
  });

  it('a 403 COLLEGE_FEATURE_DISABLED for a non-engine feature dispatches nothing', async () => {
    await rejection(httpClient.get('/x/refused-unknown-feature'));
    expect(heard).toEqual([]);
  });

  it('any other 403 dispatches nothing', async () => {
    const err = await rejection(httpClient.get('/x/forbidden'));
    expect(heard).toEqual([]);
    expect(err.response?.status).toBe(403);
  });

  it('a 401 (auth redirect skipped) dispatches nothing', async () => {
    const err = await rejection(httpClient.get('/x/unauthorized', { headers: { 'X-Skip-Auth-Redirect': 'true' } }));
    expect(heard).toEqual([]);
    expect(err.response?.status).toBe(401);
  });

  it('a 500 dispatches nothing', async () => {
    await rejection(httpClient.get('/x/server-error'));
    expect(heard).toEqual([]);
  });

  it('requests are still sent withCredentials (httpOnly cookies)', async () => {
    await httpClient.get('/x/ok');
    expect(transport.withCredentials).toEqual([true]);
  });
});
