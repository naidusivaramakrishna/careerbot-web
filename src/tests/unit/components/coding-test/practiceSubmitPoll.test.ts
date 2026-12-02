/**
 * PR #744: pollSubmitResult promises a 90-second submit timeout. It is a wall-clock deadline: a poll request that hangs (the shared
 * client's own timeout is 120 s, and its retries / token-refresh replays restart requests) ends at the deadline and is cancelled.
 * A failed job reports the backend's error, and the poll leaves no abort listener on the caller's signal.
 * A job id that is only '.', '..' or empty is refused with a RunApiError before any request, timer or listener.
 */
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
const { postMock } = vi.hoisted(() => ({ postMock: vi.fn() }));
vi.mock('@/modules/foundation/http/doors/http', () => ({ httpClient: { get: getMock, post: postMock } }));

import { RunApiError, jobRecordToJudgeResponse, pollSubmitResult, submitAsync } from '@/modules/assessment-runner/coding/runApi';
import type { JudgeJobRecord } from '@/modules/assessment-runner/coding/types';

const CLIENT_DEFAULT_TIMEOUT = 120_000; // src/modules/foundation/http/http.ts

// A GET that never answers: it fails the way axios does once the request's timeout (or the client default) runs out.
const hangingGet = (_url: string, config: { timeout?: number; signal?: AbortSignal }) =>
  new Promise((_resolve, reject) => {
    setTimeout(() => reject(new AxiosError('timeout exceeded', 'ECONNABORTED')), config.timeout ?? CLIENT_DEFAULT_TIMEOUT);
  });

const record = (status: string, extra: Record<string, unknown> = {}) => ({ data: { job_id: 'job-1', status, ...extra } });

beforeEach(() => {
  vi.useFakeTimers();
  getMock.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('pollSubmitResult (PR #744)', () => {
  it('a poll request that hangs ends at the 90 s deadline with the timeout error, and the next submit polls normally', async () => {
    getMock.mockImplementationOnce(hangingGet);
    const outcome = pollSubmitResult('job/1').then(() => 'resolved', (e: unknown) => e);

    await vi.advanceTimersByTimeAsync(90_000);
    const err = await Promise.race([outcome, Promise.resolve('still pending')]);

    // the request: one GET (job id encoded as one path segment), cancelled at the deadline
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(getMock.mock.calls[0][0]).toBe('/coding-test/submit-result/job%2F1');
    expect(getMock.mock.calls[0][1].signal?.aborted).toBe(true);
    // what the user sees: the submission timed out (408), at the deadline
    expect(err).toBeInstanceOf(RunApiError);
    expect((err as RunApiError).status).toBe(408);
    expect((err as RunApiError).message).toMatch(/Submission timed out/);

    // the next submit's poll is unaffected
    getMock.mockResolvedValueOnce(record('complete', { verdict: 'accepted', passed: 1, total: 1 }));
    await expect(pollSubmitResult('job-2')).resolves.toMatchObject({ status: 'complete', verdict: 'accepted' });
    expect(getMock.mock.calls[1][0]).toBe('/coding-test/submit-result/job-2');
  });

  it('a poll answered only after the deadline (client retry / refresh replay) still ends at 90 s', async () => {
    getMock.mockImplementationOnce(() => new Promise((resolve) => {
      setTimeout(() => resolve(record('complete', { verdict: 'accepted', passed: 1, total: 1 })), 95_000);
    }));
    const outcome = pollSubmitResult('job-1').then(() => 'resolved', (e: unknown) => e);
    await vi.advanceTimersByTimeAsync(90_000);
    const err = await Promise.race([outcome, Promise.resolve('still pending')]);
    expect(err).toBeInstanceOf(RunApiError);
    expect((err as RunApiError).status).toBe(408);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await outcome).toBe(err); // the late answer changes nothing
  });

  it('a failed job throws the backend error instead of returning a 0/0 result; the next poll still returns its record', async () => {
    getMock.mockResolvedValueOnce(record('failed', { error: 'Sandbox crashed while compiling' }));
    const err = await pollSubmitResult('job-1').catch((e: unknown) => e);

    expect(getMock).toHaveBeenCalledTimes(1);
    expect(err).toBeInstanceOf(RunApiError);
    expect((err as RunApiError).message).toBe('Sandbox crashed while compiling');

    getMock.mockResolvedValueOnce(record('completed', { verdict: 'wrong_answer', passed: 0, total: 2 }));
    await expect(pollSubmitResult('job-2')).resolves.toMatchObject({ status: 'completed' });
  });

  it('leaves no abort listener on the caller signal after polling', async () => {
    const ctrl = new AbortController();
    const add = vi.spyOn(ctrl.signal, 'addEventListener');
    const remove = vi.spyOn(ctrl.signal, 'removeEventListener');
    getMock
      .mockResolvedValueOnce(record('running'))
      .mockResolvedValueOnce(record('running'))
      .mockResolvedValueOnce(record('complete', { verdict: 'accepted', passed: 1, total: 1 }));

    const done = pollSubmitResult('job-1', ctrl.signal);
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(done).resolves.toMatchObject({ status: 'complete' });

    expect(getMock).toHaveBeenCalledTimes(3);
    expect(add.mock.calls.length).toBeGreaterThan(0);
    expect(remove.mock.calls.map((c) => c[1])).toEqual(add.mock.calls.map((c) => c[1]));
  });

  it('a poll that fails on the way (502, no response) is tried again until the job completes; a 404 ends the poll at once', async () => {
    const badGateway = new AxiosError('502', 'ERR_BAD_RESPONSE', undefined, undefined, {
      status: 502, statusText: 'Bad Gateway', data: {}, headers: {}, config: { headers: new AxiosHeaders() },
    });
    getMock
      .mockRejectedValueOnce(badGateway)
      .mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'))
      .mockResolvedValueOnce(record('complete', { verdict: 'accepted', passed: 1, total: 1 }));
    const done = pollSubmitResult('job-1');
    await vi.advanceTimersByTimeAsync(4_000);
    await expect(done).resolves.toMatchObject({ status: 'complete' });
    expect(getMock).toHaveBeenCalledTimes(3);

    const notFound = new AxiosError('404', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 404, statusText: 'Not Found', data: {}, headers: {}, config: { headers: new AxiosHeaders() },
    });
    getMock.mockRejectedValueOnce(notFound);
    const err = await pollSubmitResult('job-2').catch((e: unknown) => e);
    expect((err as RunApiError).status).toBe(404);
    expect((err as RunApiError).message).toBe('This submission result is no longer available. Please submit again.');
    expect(getMock).toHaveBeenCalledTimes(4);
  });

  it('a request cancelled by something other than this poll is not retried as a network failure', async () => {
    getMock.mockRejectedValueOnce(new AxiosError('canceled', 'ERR_CANCELED'));
    const err = await pollSubmitResult('job-1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RunApiError);
    expect((err as RunApiError).status).toBe(0);
    expect(getMock).toHaveBeenCalledTimes(1);
  });

  it('a 429 keeps the backend reason (run limit, daily budget); without one the generic text shows', async () => {
    const tooMany = (detail?: string) => new AxiosError('429', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 429, statusText: 'Too Many Requests', data: detail ? { detail } : {}, headers: {}, config: { headers: new AxiosHeaders() },
    });
    postMock.mockRejectedValueOnce(tooMany('Daily code execution budget reached. Please try again tomorrow.'));
    const err = await submitAsync('two-sum', 'python', 'print(1)').catch((e: unknown) => e);
    expect((err as RunApiError).status).toBe(429);
    expect((err as RunApiError).message).toBe('Daily code execution budget reached. Please try again tomorrow.');

    postMock.mockRejectedValueOnce(tooMany());
    const generic = await submitAsync('two-sum', 'python', 'print(1)').catch((e: unknown) => e);
    expect((generic as RunApiError).message).toBe('Too many requests — wait a moment and try again.');
  });

  it('a cancelled poll leaves no timer behind', async () => {
    const ctrl = new AbortController();
    getMock.mockResolvedValueOnce(record('running'));
    const cancelled = pollSubmitResult('job-1', ctrl.signal).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(500); // in the wait between polls
    ctrl.abort();
    expect(((await cancelled) as RunApiError).status).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('refuses a dot-only, empty or unencodable job id without a request, timer or listener; the next poll is unchanged', async () => {
    const ctrl = new AbortController();
    const addSpy = vi.spyOn(ctrl.signal, 'addEventListener');
    for (const bad of ['.', '..', '', '\uD800']) {
      const err = await pollSubmitResult(bad, ctrl.signal).then(() => 'resolved', (e: unknown) => e);
      // the request: none is sent, and nothing is left running
      expect(getMock).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      expect(addSpy).not.toHaveBeenCalled();
      // what the caller sees: a RunApiError with a clear message
      expect(err).toBeInstanceOf(RunApiError);
      expect((err as RunApiError).message).toMatch(/Invalid submission job id in the request path/);
    }
    // the next poll with an ordinary id, and one with '/', '?', '#', is sent as one encoded segment
    getMock.mockResolvedValue(record('complete', { verdict: 'accepted', passed: 1, total: 1 }));
    await expect(pollSubmitResult('job-3')).resolves.toMatchObject({ status: 'complete' });
    await expect(pollSubmitResult('a/b?c#d')).resolves.toMatchObject({ status: 'complete' });
    await expect(pollSubmitResult('...')).resolves.toMatchObject({ status: 'complete' });
    expect(getMock.mock.calls.map((c) => c[0])).toEqual([
      '/coding-test/submit-result/job-3',
      '/coding-test/submit-result/a%2Fb%3Fc%23d',
      '/coding-test/submit-result/...',
    ]);
  });

  it("jobRecordToJudgeResponse shows the job rows' actual_output as the case output; hidden rows stay without output", () => {
    const job = {
      job_id: 'j', status: 'complete', verdict: 'wrong_answer', passed: 1, total: 3,
      results: [
        { index: 0, passed: true, status: 'passed', actual_output: '3', expected_output: '3' },
        { index: 1, passed: false, status: 'wrong_answer', actual_output: '4', expected_output: '5', stderr: '' },
        { index: 2, passed: false, status: 'wrong_answer', stdout: null, expected_output: null },
        { index: 3, passed: true, status: 'passed', actual_output: '', expected_output: null },
      ],
    } as unknown as JudgeJobRecord;
    const res = jobRecordToJudgeResponse(job);
    expect(res.results.map((r) => r.stdout)).toEqual(['3', '4', null, undefined]); // the hidden row (no expected output) stays hidden
    expect(res).toMatchObject({ verdict: 'wrong_answer', passed: 1, total: 3 });
  });

  // control: passes before and after the fix
  it('polls until the job completes and stops on abort with the cancelled error (status 0)', async () => {
    getMock.mockResolvedValueOnce(record('queued')).mockResolvedValueOnce(record('complete', { passed: 2, total: 2 }));
    const done = pollSubmitResult('job-1');
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(done).resolves.toMatchObject({ status: 'complete', passed: 2 });

    const ctrl = new AbortController();
    getMock.mockResolvedValueOnce(record('running'));
    const cancelled = pollSubmitResult('job-3', ctrl.signal).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(500);
    ctrl.abort();
    const err = await cancelled;
    expect(err).toBeInstanceOf(RunApiError);
    expect((err as RunApiError).status).toBe(0);
  });
});
