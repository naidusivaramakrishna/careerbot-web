// #363 P1: a plain-text 500 on POST /mock-test/generate also matched lib/http.ts's
// "backend crashed with a plain-text 500" branch, which refreshes the token and
// replays the POST once. With the page's own 1 + 3 retries that was 8 generate
// POSTs (and 4 refreshes), not 4. generateMockTest now sets _skipCrashReplay: the
// interceptor still refreshes the token (/mock-test has no proactive refresh, so
// that is its only recovery from an expired token), but no longer replays.
//
// Same method as MockTestRunnerAiRetry.test.tsx: the real generateMockTest, the
// real httpClient and its interceptors run; only the transport is replaced, by a
// counting adapter installed on axios.defaults before lib/http.ts creates its
// instance.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const transport = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('axios', async (importOriginal) => {
  const mod = await importOriginal<typeof import('axios')>();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (mod.default.defaults as any).adapter = (config: any) => {
    const url = String(config.url ?? '');
    transport.calls.push(`${String(config.method).toUpperCase()} ${url}`);
    if (url.includes('/mock-test/generate')) {
      // What a gateway timeout returns: a 500 with a plain-text body, no JSON.
      return Promise.reject(
        Object.assign(new Error('Request failed with status code 500'), {
          isAxiosError: true,
          config,
          response: { status: 500, statusText: 'Internal Server Error', data: 'Internal Server Error', headers: {}, config },
        })
      );
    }
    // GET /mock-test/active-session on mount, and the token refresh (if any).
    return Promise.resolve({ data: { data: null }, status: 200, statusText: 'OK', headers: {}, config });
  };
  return mod;
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
}));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({
    isRecording: true, status: 'recording', fileExtension: 'webm',
    start: vi.fn(async () => {}), stop: vi.fn(async () => null),
  }),
}));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

const generateCalls = () => transport.calls.filter(c => c.includes('/mock-test/generate')).length;
const refreshCalls = () => transport.calls.filter(c => c.includes('/auth/refresh')).length;

describe('mock-test runner: a plain-text 500 on generate is retried by ONE layer', { timeout: 900_000 }, () => {
  beforeEach(() => {
    transport.calls.length = 0;
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('makes 4 generate POSTs (not 8) and still refreshes the token once per attempt', async () => {
    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    // Page retries at 2s, 4s and 6s after each failure: the 4th attempt lands ~12s in.
    await waitFor(() => expect(generateCalls()).toBe(4), { timeout: 40_000, interval: 250 });
    // Hold past the longest backoff to prove nothing else is queued.
    await new Promise(resolve => setTimeout(resolve, 7_000));
    expect(generateCalls()).toBe(4);
    // The refresh is kept: each attempt's plain-text 500 refreshes once, and the
    // page's next attempt is what re-sends generate with the fresh cookie.
    expect(refreshCalls()).toBe(4);
  });
});
