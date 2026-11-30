// Coverage gap found during a UI/UX pass: nothing exercised the
// ACTIVE_SESSION_EXISTS retry branch in handleStartSection at all. That branch
// used to call submitTest(existingId) to close the stale session before
// retrying generate -- but submitTest posts to /mock-test/{id}/submit, which
// careerbot-api never defines (confirmed against the backend source: only
// .../section/{id}/submit and /parent/{id}/submit exist), so that call always
// 404ed and did nothing. It was removed; these tests pin down that the retry
// still works with it gone, and that it is never called from this path.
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
  useAttemptRecorder: () => ({ isRecording: true, status: 'recording', fileExtension: 'webm', start: vi.fn(async () => {}), stop: vi.fn(async () => null), cleanup: vi.fn() }),
}));
const api = vi.hoisted(() => ({
  getActiveSession: vi.fn(async () => null),
  submitAnswer: vi.fn(async (): Promise<null> => null),
  generateMockTest: vi.fn(async () => ({ session_id: 'child-1', sections: [{ section_id: 'sec-1' }] })),
  getSectionQuestions: vi.fn(async () => [{ question_id: 'q1', question_text: '1 + 1 = ?', options: ['1', '2', '3', '4'] }]),
  submitSection: vi.fn(async () => {}),
  submitTest: vi.fn(async () => {}),
  submitParentSession: vi.fn(async () => {}),
  uploadSessionVideo: vi.fn(async () => {}),
}));
vi.mock('@/modules/candidate-features/practice/mockTestApi', async (orig) => ({ ...(await orig<typeof import('@/modules/candidate-features/practice/mockTestApi')>()), ...api }));

import MockTestPage from '@/app/(interview)/mock-test/[id]/page';

const rejectActiveSessionExists = (sessionId: string) =>
  // The real, documented careerbot-api envelope: { success: false, error: {
  // message, error_code, details } } -- same shape parseMockTestError and
  // generateMockTest's own error logging read (mockTestApi.ts's
  // `d?.error?.error_code`). This is NOT the same as a flat
  // `data.error_code`, which this page's retry check used to test for only
  // -- against the documented envelope that flat check never matches.
  Object.assign(new Error('Request failed with status code 409'), {
    response: { status: 409, data: { error: { error_code: 'ACTIVE_SESSION_EXISTS', details: { session_id: sessionId } } } },
  });

const rejectActiveSessionExistsFlatShape = () =>
  Object.assign(new Error('Request failed with status code 409'), {
    response: { status: 409, data: { error_code: 'ACTIVE_SESSION_EXISTS' } },
  });

describe('mock-test runner: ACTIVE_SESSION_EXISTS retry on generate', { timeout: 60_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('retries generate once and starts the section normally, against the real nested error envelope, without ever calling the removed submitTest', async () => {
    api.generateMockTest.mockRejectedValueOnce(rejectActiveSessionExists('stale-session-1'));

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await screen.findByText('1 + 1 = ?');
    expect(api.generateMockTest).toHaveBeenCalledTimes(2);
    expect(api.submitTest).not.toHaveBeenCalled();
  });

  it('also retries against the flat shape (defensive fallback, not the documented envelope)', async () => {
    api.generateMockTest.mockRejectedValueOnce(rejectActiveSessionExistsFlatShape());

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await screen.findByText('1 + 1 = ?');
    expect(api.generateMockTest).toHaveBeenCalledTimes(2);
  });

  // The two tests above make only the FIRST generate fail, so the retry
  // "succeeds" because the mock says so -- nothing on this path closes the
  // stale session (see the comment at the retry in [id]/page.tsx). This one
  // pins what really happens when the conflict persists: exactly one retry
  // (no loop), the section does not start, and the candidate is told.
  it('conflict persists on the retry: exactly one retry, the section does not start, the error is surfaced', async () => {
    api.generateMockTest
      .mockRejectedValueOnce(rejectActiveSessionExists('stale-session-1'))
      .mockRejectedValueOnce(rejectActiveSessionExists('stale-session-1'));

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(api.generateMockTest).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('1 + 1 = ?')).not.toBeInTheDocument();
    expect(api.submitTest).not.toHaveBeenCalled();
  });

  it('control: a different error code is not treated as ACTIVE_SESSION_EXISTS -- no retry, no submitTest, surfaced to the candidate', async () => {
    api.generateMockTest.mockRejectedValueOnce(
      Object.assign(new Error('Request failed with status code 400'), {
        response: { status: 400, data: { error: { error_code: 'SOME_OTHER_CODE', message: 'Some other failure' } } },
      })
    );

    render(<MockTestPage />);
    fireEvent.click(await screen.findByRole('button', { name: /start arithmetic/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Some other failure')));
    expect(api.generateMockTest).toHaveBeenCalledTimes(1);
    expect(api.submitTest).not.toHaveBeenCalled();
  });
});
