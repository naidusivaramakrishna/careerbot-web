// ai-review on #562 @ a02800cb (P3 "Count crash replays in the request budget"): useAISuggestions.ts states how many
// POST /ai/generate-description one AI Writer click can send. These tests pin those numbers against the real
// lib/http.ts client (only the transport is replaced, as in httpAiRetrySkip.test.ts and httpCrashReplaySkip.test.ts):
// - a normal request: at most 5 POSTs (3 "unavailable" re-sends + 1 replay after the token refresh of a plain-text
//   500 or a 401);
// - the top-up (skipAiRetry): 1 POST, or 2 when the first answers 401.
// (Not covered here: a 401 that waits for ANOTHER request's refresh is replayed without using up its own, which the
// useAISuggestions.ts comment states as the one race that can add a POST.)
import { describe, it, expect, vi, beforeEach } from 'vitest';

type Scripted = 'crash' | 'unavailable' | 'expired' | 'ok';
const transport = vi.hoisted(() => ({ calls: [] as string[], script: [] as string[] }));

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
    const ok = (data: unknown) => Promise.resolve({ data, status: 200, statusText: 'OK', headers: {}, config });
    if (!url.includes('/ai/generate-description')) return ok({});
    const next = transport.script.shift() ?? 'ok';
    if (next === 'crash') return fail(500, 'Internal Server Error');
    if (next === 'unavailable') return fail(503, { error: { error_code: 'AI_SERVICE_UNAVAILABLE', message: 'AI service unavailable' } });
    if (next === 'expired') return fail(401, { error: { error_code: 'UNAUTHORIZED' } });
    return ok({ data: { suggestions: [{ id: '1', text: 'Led a team' }] } });
  };
  return mod;
});

import { generateAIDescription } from '@/modules/candidate-features/resume-core/suggestionGenerationApi';

const posts = () => transport.calls.filter(c => c === 'POST /ai/generate-description').length;
const script = (...steps: Scripted[]) => { transport.script = [...steps]; };

describe('AI Writer request budget (POST /ai/generate-description per request)', { timeout: 300_000 }, () => {
  beforeEach(() => { transport.calls.length = 0; transport.script = []; });

  it('a normal request: a plain-text 500 is replayed after the refresh, then 3 "unavailable" re-sends: 5 POSTs, no more', async () => {
    script('crash', 'unavailable', 'unavailable', 'unavailable', 'unavailable', 'ok');
    await expect(generateAIDescription('experience', 'prompt')).rejects.toBeTruthy();
    expect(posts()).toBe(5);
  });

  it('a normal request that succeeds after the crash replay: 2 POSTs', async () => {
    script('crash', 'ok');
    await expect(generateAIDescription('experience', 'prompt')).resolves.toEqual(['Led a team']);
    expect(posts()).toBe(2);
  });

  it('the top-up (skipAiRetry): a plain-text 500 is not replayed and "unavailable" is not re-sent: 1 POST', async () => {
    script('crash');
    await expect(generateAIDescription('experience', 'prompt', { skipAiRetry: true })).rejects.toBeTruthy();
    expect(posts()).toBe(1);
    transport.calls.length = 0;
    script('unavailable');
    await expect(generateAIDescription('experience', 'prompt', { skipAiRetry: true })).rejects.toBeTruthy();
    expect(posts()).toBe(1);
  });

  it('the top-up (skipAiRetry): a 401 is still replayed once after the token refresh: 2 POSTs', async () => {
    script('expired', 'ok');
    await expect(generateAIDescription('experience', 'prompt', { skipAiRetry: true })).resolves.toEqual(['Led a team']);
    expect(posts()).toBe(2);
  });
});
