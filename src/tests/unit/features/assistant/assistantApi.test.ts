/**
 * The assistant API client: what each failure becomes (never a raw backend message), the idempotency
 * key format the server accepts, and that feedback can never break the chat.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const postMock = vi.fn();
vi.mock('@/modules/foundation/http/http', () => ({ httpClient: { post: (...args: unknown[]) => postMock(...args) } }));

import { AssistantApiError, newRequestId, postFeedback, postTurn } from '@/modules/b2c/assistant/api';

const axiosError = (status?: number, data?: unknown) => {
  const err = new Error('Request failed') as Error & { response?: { status: number; data?: unknown }; isAxiosError: boolean };
  err.isAxiosError = true;
  if (status !== undefined) err.response = { status, data };
  return err;
};

beforeEach(() => {
  postMock.mockReset();
});

describe('postTurn', () => {
  it('posts the body to /assistant/turn and returns the reply', async () => {
    const reply = { session_id: 's', request_id: 'r', messages: [], buttons: [], actions: [], requires_login: false };
    postMock.mockResolvedValue({ data: reply });
    const body = { request_id: 'r-12345678', text: 'hi' };
    await expect(postTurn(body)).resolves.toEqual(reply);
    expect(postMock).toHaveBeenCalledWith('/assistant/turn', body);
  });

  it.each([
    [400, 'session'],
    [403, 'session'],
    [429, 'rate_limited'],
    [500, 'unknown'],
    [503, 'unknown'],
    [undefined, 'offline'],
  ])('a %s failure is kind "%s"', async (status, kind) => {
    postMock.mockRejectedValue(axiosError(status as number | undefined, { detail: 'internal stack trace {json}' }));
    const error = await postTurn({ request_id: 'r-12345678' }).catch((e) => e);
    expect(error).toBeInstanceOf(AssistantApiError);
    expect(error.kind).toBe(kind);
  });

  it('never surfaces the backend message or raw JSON', async () => {
    postMock.mockRejectedValue(axiosError(422, { detail: [{ loc: ['body', 'text'], msg: 'String should have at most 2000 characters' }] }));
    const error = await postTurn({ request_id: 'r-12345678' }).catch((e) => e);
    expect(error.message).not.toMatch(/loc|detail|\{|\[|characters|422/);
  });

  it('a non-axios error (a bug) is offline, not an unhandled crash', async () => {
    postMock.mockRejectedValue(new TypeError('boom'));
    await expect(postTurn({ request_id: 'r-12345678' })).rejects.toMatchObject({ kind: 'offline' });
  });
});

describe('postFeedback', () => {
  it('returns whether it was stored', async () => {
    postMock.mockResolvedValue({ data: { stored: true } });
    await expect(postFeedback({ session_id: 's', message_id: 'm1_0', value: 'up' })).resolves.toBe(true);
  });

  it('swallows a failure: a thumbs-up must never break the chat', async () => {
    postMock.mockRejectedValue(axiosError(500));
    await expect(postFeedback({ session_id: 's', message_id: 'm1_0', value: 'down', reason: 'too_long' })).resolves.toBe(false);
  });
});

describe('newRequestId', () => {
  it('matches what the server accepts (8-64 chars of letters, digits, - and _)', () => {
    for (let i = 0; i < 50; i++) expect(newRequestId()).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it('is unique per call', () => {
    expect(new Set(Array.from({ length: 200 }, newRequestId)).size).toBe(200);
  });
});
