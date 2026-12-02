import { isAxiosError } from 'axios';

import { httpClient } from '@/modules/foundation/http/doors/http';
import type {
  CodingTestLanguage, ExecuteJobQueued, ExecuteJobRecord,
  JudgeResponse, JudgeJobRecord, JudgeTestCaseResult, SubmitAsyncQueued,
} from './types';
import { encodePathSegment } from './pathSegment';

const BASE = '/coding-test';

// Prevent shared httpClient from redirecting to the login page on 401.
// Practice mode pages render their own inline "sign in to run" message.
const INLINE_AUTH_CONFIG = {
  headers: { 'X-Skip-Login-Redirect': 'true' },
} as const;

export class RunApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'RunApiError';
    this.status = status;
  }
}

function toRunError(err: unknown, fallback: string): RunApiError {
  if (isAxiosError(err)) {
    // Abort / cancellation — surface as a distinct case so callers can ignore it.
    if (err.code === 'ERR_CANCELED') {
      return new RunApiError('Request cancelled.', 0);
    }
    // Connection timeout (axios timeout setting exceeded).
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      return new RunApiError(
        'The server is taking too long to respond. Please check your connection and try again.',
        408,
      );
    }
    // No response received (ERR_NETWORK, DNS failure, CORS, offline, etc.).
    if (!err.response) {
      return new RunApiError(
        'Could not reach the server. Please check your connection and try again.',
        0,
      );
    }
    const status = err.response.status;
    if (status === 401) return new RunApiError('Please sign in to run code.', 401);
    if (status === 404) return new RunApiError('Problem not found.', 404);
    if (status === 429) {
      // Keep the backend's reason ("Run limit of 10 per session reached...", "Daily code execution budget reached...").
      const reason = (err.response.data as { detail?: unknown } | undefined)?.detail;
      return new RunApiError(typeof reason === 'string' && reason ? reason : 'Too many requests — wait a moment and try again.', 429);
    }
    if (status === 503) return new RunApiError('Code execution is temporarily unavailable. Please try again later.', 503);
    const detail = (err.response.data as { detail?: string } | undefined)?.detail ?? err.message;
    return new RunApiError(detail || fallback, status);
  }
  return new RunApiError(fallback);
}

/** Run against sample (visible) test cases only — always free, no credits. */
export async function runCode(
  problemSlug: string,
  language: CodingTestLanguage,
  code: string,
  timeoutMs = 5000,
): Promise<JudgeResponse> {
  try {
    const { data } = await httpClient.post<JudgeResponse>(
      `${BASE}/run`,
      { problem_slug: problemSlug, language, code, timeout_ms: timeoutMs },
      INLINE_AUTH_CONFIG,
    );
    return data;
  } catch (err) {
    throw toRunError(err, 'Failed to run your code.');
  }
}

/**
 * Runs visible test cases in parallel on the backend (POST /run-async).
 * The backend now executes all test cases concurrently via asyncio.gather(),
 * so this completes in ~3-5s regardless of test case count — no polling needed.
 */
export async function runAsync(
  problemSlug: string,
  language: CodingTestLanguage,
  code: string,
  timeoutMs = 10000,
  signal?: AbortSignal,
): Promise<JudgeResponse> {
  try {
    const { data } = await httpClient.post<JudgeResponse>(
      `${BASE}/run-async`,
      { problem_slug: problemSlug, language, code, timeout_ms: timeoutMs },
      { ...INLINE_AUTH_CONFIG, timeout: 60000, signal },
    );
    return data;
  } catch (err) {
    throw toRunError(err, 'Failed to run your code.');
  }
}

/** Enqueue a free-form async execution job — no problem slug, no test cases. Returns job_id + stream_url. */
export async function executeCode(
  language: CodingTestLanguage,
  code: string,
  stdin = '',
  timeoutMs = 5000,
): Promise<ExecuteJobQueued> {
  try {
    const { data } = await httpClient.post<ExecuteJobQueued>(
      `${BASE}/execute`,
      { language, code, stdin, timeout_ms: timeoutMs },
      INLINE_AUTH_CONFIG,
    );
    return data;
  } catch (err) {
    throw toRunError(err, 'Failed to start code execution.');
  }
}

/** Poll a free-form execute job until done or error. */
export async function pollExecuteResult(
  pollUrl: string,
  signal?: AbortSignal,
  intervalMs = 1500,
): Promise<ExecuteJobRecord> {
  for (;;) {
    if (signal?.aborted) throw new RunApiError('Execution cancelled.', 0);
    const { data } = await httpClient.get<ExecuteJobRecord>(pollUrl, {
      ...INLINE_AUTH_CONFIG,
      signal,
    });
    if (data.status === 'done' || data.status === 'error') return data;
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, intervalMs);
      signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
    });
  }
}

/** Submit — run against ALL test cases (sample + hidden). Free, no AI grading, no credits. */
export async function submitCode(
  problemSlug: string,
  language: CodingTestLanguage,
  code: string,
  timeoutMs = 10000,
  signal?: AbortSignal,
): Promise<JudgeResponse> {
  try {
    const { data } = await httpClient.post<JudgeResponse>(
      `${BASE}/submit`,
      { problem_slug: problemSlug, language, code, timeout_ms: timeoutMs },
      { ...INLINE_AUTH_CONFIG, timeout: 90000, signal },
    );
    return data;
  } catch (err) {
    throw toRunError(err, 'Failed to submit your solution.');
  }
}

/** Enqueue a full-suite submit job (POST /submit-async). Returns job handle for polling. */
export async function submitAsync(
  problemSlug: string,
  language: CodingTestLanguage,
  code: string,
  signal?: AbortSignal,
): Promise<SubmitAsyncQueued> {
  try {
    const { data } = await httpClient.post<SubmitAsyncQueued>(
      `${BASE}/submit-async`,
      { problem_slug: problemSlug, language, code },
      { ...INLINE_AUTH_CONFIG, timeout: 30000, signal },
    );
    return data;
  } catch (err) {
    throw toRunError(err, 'Failed to submit your solution.');
  }
}

/**
 * Poll a submit job until it completes, for at most `timeoutMs` (90 s) of wall-clock time. One controller ends
 * every request and wait of the poll, at the caller's abort or at the deadline: the client's own retries and
 * token-refresh replays cannot run past it. A failed job throws a RunApiError with the backend's error.
 */
export async function pollSubmitResult(
  jobId: string,
  signal?: AbortSignal,
  intervalMs = 2000,
  timeoutMs = 90_000,
): Promise<JudgeJobRecord> {
  // Checked before the deadline timer and the abort listener exist: a refused id leaves nothing running.
  const url = `${BASE}/submit-result/${encodePathSegment(jobId, 'submission job id', (message) => new RunApiError(message))}`;
  const poll = new AbortController();
  let timedOut = false;
  const cancel = () => poll.abort();
  const timer = setTimeout(() => { timedOut = true; poll.abort(); }, timeoutMs);
  let wait: ReturnType<typeof setTimeout> | undefined;
  if (signal?.aborted) poll.abort();
  else signal?.addEventListener('abort', cancel, { once: true });
  // Rejects as soon as the poll ends; raced against each request and each wait.
  const ended = new Promise<never>((_resolve, reject) => {
    const end = () => reject(timedOut
      ? new RunApiError('Submission timed out — the judge took too long. Please try again.', 408)
      : new RunApiError('Submission cancelled.', 0));
    if (poll.signal.aborted) end();
    else poll.signal.addEventListener('abort', end, { once: true });
  });
  ended.catch(() => {}); // handled by the races below
  try {
    for (;;) {
      const request = httpClient.get<JudgeJobRecord>(
        url,
        { ...INLINE_AUTH_CONFIG, signal: poll.signal },
      ).then(({ data }) => data, (err: unknown) => {
        const error = toRunError(err, 'Failed to poll submission result.');
        // The job keeps running on the server: a poll that fails on the way (no response, 408, 429, 5xx)
        // is tried again until the deadline (null), so the user is not pushed to submit (and spend an attempt) again.
        const status = error.status ?? -1;
        const cancelled = isAxiosError(err) && err.code === 'ERR_CANCELED';
        if ((status === 0 && !cancelled) || status === 408 || status === 429 || status >= 500) return null;
        // toRunError says "Problem not found." for any 404; here it is the job that is gone.
        if (status === 404) throw new RunApiError('This submission result is no longer available. Please submit again.', 404);
        throw error;
      });
      const data = await Promise.race([request, ended]);
      if (data?.status === 'failed') {
        throw new RunApiError(data.error || 'The judge could not finish this submission. Please try again.');
      }
      if (data && (data.status === 'complete' || data.status === 'completed')) return data;
      await Promise.race([new Promise<void>((resolve) => { wait = setTimeout(resolve, intervalMs); }), ended]);
    }
  } finally {
    clearTimeout(timer);
    clearTimeout(wait);
    signal?.removeEventListener('abort', cancel);
  }
}

/** Convert a completed JudgeJobRecord to the JudgeResponse shape expected by JudgePanel. */
export function jobRecordToJudgeResponse(record: JudgeJobRecord): JudgeResponse {
  return {
    verdict: record.verdict ?? 'execution_unavailable',
    passed: record.passed ?? 0,
    total: record.total ?? 0,
    // The job endpoint names a case's output `actual_output` (careerbot-api judge_submission_tasks.py);
    // JudgePanel reads `stdout`.
    results: (record.results ?? []).map((tc) => {
      const row = tc as JudgeTestCaseResult & { actual_output?: string };
      // Visible rows only (a hidden row has no expected output and must stay hidden in JudgePanel).
      return row.stdout == null && row.actual_output != null && row.expected_output != null
        ? { ...tc, stdout: row.actual_output } : tc;
    }),
  };
}
