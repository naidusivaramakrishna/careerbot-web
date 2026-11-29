// #363: handleStartSection also retries a 500/503 that has NO structured body (a
// gateway/proxy error), not only AI_SERVICE_UNAVAILABLE. These pin which failure
// shapes are retried, that the retry only covers generate (not the questions
// fetch), and that a retry re-sends the same subcategory.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ id: 'custom-test' }),
  useSearchParams: () => new URLSearchParams('categories=arithmetic&difficulty=easy&parentSessionId=parent-1'),
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), info: vi.fn(), warning: vi.fn(), success: vi.fn() }) }));
vi.mock('@/modules/assessment-runner/kit/useAttemptRecorder', () => ({
  useAttemptRecorder: () => ({ isRecording: true, status: 'recording', fileExtension: 'webm', start: vi.fn(async () => {}), stop: vi.fn(async () => null) }),
}));
const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null), submitAnswer: vi.fn(async (): Promise<null> => null),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [{ question_id: 'q1', question_text: '1 + 1 = ?', options: ['1', '2', '3', '4'] }]),
  submitSection: vi.fn(async () => {}), submitTest: vi.fn(), submitParentSession: vi.fn(async () => {}), uploadSessionVideo: vi.fn(async () => {}),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({ ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api }));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

const httpErr = (status: number | undefined, data: unknown, extra: Record<string, unknown> = {}) =>
  Object.assign(new Error(`Request failed${status ? ` with status code ${status}` : ''}`),
    status === undefined ? extra : { response: { status, data }, ...extra });
const BARE_RETRY = /Couldn't start Arithmetic yet\. Retrying in 2s/;
const ANY_RETRY = /Retrying in/;
const STRUCTURED_500 = { success: false, error: { error_code: 'INTERNAL_SERVER_ERROR', message: 'Internal error' } };

async function start() {
  render(<MockTestPage />);
  fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
}
const subcategoryOf = (call: number) => (api.generateMockTest.mock.calls as unknown[][])[call][2];

describe('mock-test runner: bare 500/503 generate retry', { timeout: 600_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  const retried: Array<[string, unknown]> = [
    ['500 with a plain-text body', httpErr(500, 'Internal Server Error')],
    ['503 with an empty-string body', httpErr(503, '')],
    ['503 with no body', httpErr(503, undefined)],
  ];
  for (const [name, err] of retried) {
    it(`retries generate on a ${name}, with neutral (non-AI) wording`, async () => {
      api.generateMockTest.mockRejectedValueOnce(err);
      await start();
      await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(BARE_RETRY)));
      expect(toast.info).not.toHaveBeenCalledWith(expect.stringMatching(/AI service/));
      await waitFor(() => expect(api.generateMockTest).toHaveBeenCalledTimes(2), { timeout: 5_000 });
    });
  }

  const notRetried: Array<[string, unknown]> = [
    ['500 with a structured { error } body', httpErr(500, STRUCTURED_500)],
    ['500 with a { detail } body', httpErr(500, { detail: 'boom' })],
    ['503 with a { message } body', httpErr(503, { message: 'down for maintenance' })],
    ['502 with a plain-text gateway body', httpErr(502, 'Bad Gateway')],
    ['client timeout with no response', httpErr(undefined, undefined, { code: 'ECONNABORTED' })],
  ];
  for (const [name, err] of notRetried) {
    it(`does not retry a ${name}`, async () => {
      api.generateMockTest.mockRejectedValueOnce(err);
      await start();
      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(toast.info).not.toHaveBeenCalledWith(expect.stringMatching(ANY_RETRY));
      expect(api.generateMockTest).toHaveBeenCalledTimes(1);
    });
  }

  it('keeps the AI wording for AI_SERVICE_UNAVAILABLE', async () => {
    api.generateMockTest.mockRejectedValueOnce(httpErr(503, { error: { error_code: 'AI_SERVICE_UNAVAILABLE', message: 'AI down' } }));
    await start();
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(/AI service temporarily unavailable\. Retrying in 2s/)));
  });

  it('a bare 500 from the questions fetch does not run generate again', async () => {
    api.getSectionQuestions.mockRejectedValueOnce(httpErr(500, 'Internal Server Error'));
    await start();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    // Past the first backoff (2s): a retry, if scheduled, would have called generate by now.
    await new Promise(r => setTimeout(r, 2_500));
    expect(toast.info).not.toHaveBeenCalledWith(expect.stringMatching(ANY_RETRY));
    expect(api.generateMockTest).toHaveBeenCalledTimes(1);
  });

  it('control: a bare 500 from generate itself is retried and the section then starts', async () => {
    api.generateMockTest.mockRejectedValueOnce(httpErr(500, 'Internal Server Error'));
    await start();
    await screen.findAllByLabelText('Option B: 2', undefined, { timeout: 5_000 });
    expect(api.generateMockTest).toHaveBeenCalledTimes(2);
    expect(api.getSectionQuestions).toHaveBeenCalledTimes(1);
  });

  it('a retry re-sends the same subcategory and parent; a manual Start picks afresh', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    api.generateMockTest
      .mockRejectedValueOnce(httpErr(500, 'Internal Server Error')) // attempt 1 -> retry
      .mockRejectedValueOnce(httpErr(500, STRUCTURED_500)); // the retry -> error screen
    await start();
    await waitFor(() => expect(api.generateMockTest).toHaveBeenCalledTimes(1));
    random.mockReturnValue(0.99); // a fresh draw would now pick a different subcategory
    await waitFor(() => expect(api.generateMockTest).toHaveBeenCalledTimes(2), { timeout: 5_000 });
    const calls = api.generateMockTest.mock.calls as unknown[][];
    expect(subcategoryOf(1)).toEqual(subcategoryOf(0));
    expect(calls[1][3]).toBe(calls[0][3]);

    // Manual Start after the error screen: not a retry, so the kept subcategory is dropped.
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));
    await waitFor(() => expect(api.generateMockTest).toHaveBeenCalledTimes(3));
    expect(subcategoryOf(2)).not.toEqual(subcategoryOf(0));
  });
});
