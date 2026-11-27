/**
 * sendChatMessage turns request failures into messages a person chatting can act on.
 * The widget shows error.message as the bot's reply, so it must never be raw JSON.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const postMock = vi.fn();
vi.mock('@/modules/foundation/http/http', () => ({
  httpClient: {
    post: (...args: unknown[]) => postMock(...args),
    defaults: { baseURL: 'https://backend.example.com/api/v1' },
  },
}));
vi.mock('@/modules/foundation/auth/authApi', () => ({ refreshAccessToken: vi.fn() }));
vi.mock('@/modules/foundation/session/chatbotAuth', () => ({ isUserAuthenticated: () => false }));

import { sendChatMessage } from '@/modules/b2c/support-chat/chatbotApi';

const axiosError = (status: number, data?: unknown) => {
  const err = new Error('Request failed') as Error & { response: { status: number; data?: unknown }; isAxiosError: boolean };
  err.response = { status, data };
  err.isAxiosError = true;
  return err;
};

beforeEach(() => {
  postMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('sendChatMessage errors', () => {
  it.each([400, 422])('a %i validation failure is a plain sentence, not the backend\'s JSON', async (status) => {
    postMock.mockRejectedValue(axiosError(status, { detail: [{ loc: ['body', 'message'], msg: 'String should have at most 5000 characters' }] }));

    const error = await sendChatMessage('hello').catch((e: Error) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("Sorry, I couldn't process that message. Please rephrase it and try again.");
    expect((error as Error).message).not.toMatch(/Validation error|loc|detail|\{|\[/);
  });

  it('keeps the rate-limit message', async () => {
    postMock.mockRejectedValue(axiosError(429));
    await expect(sendChatMessage('hello')).rejects.toThrow('Rate limit exceeded');
  });
});
