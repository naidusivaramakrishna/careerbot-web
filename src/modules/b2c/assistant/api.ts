import { isAxiosError } from 'axios';
import { httpClient } from '@/modules/foundation/http/doors/http';
import type { FeedbackBody, TurnRequestBody, TurnResponse } from './types';

/**
 * Why a turn failed, in terms the conversation can act on:
 *  - rate_limited: slow down, try again shortly
 *  - session:      the server no longer accepts this session / offered option (expired, another
 *                  account, or a stale button) -> start a fresh conversation
 *  - offline:      no response at all (network / server down) -> offer a retry
 *  - unknown:      anything else -> offer a retry, never a raw error
 */
export type AssistantErrorKind = 'rate_limited' | 'session' | 'offline' | 'unknown';

export class AssistantApiError extends Error {
  constructor(public readonly kind: AssistantErrorKind, message: string) {
    super(message);
    this.name = 'AssistantApiError';
  }
}

const MESSAGES: Record<AssistantErrorKind, string> = {
  rate_limited: "You're sending messages too quickly. Please wait a moment and try again.",
  session: "That conversation isn't available any more, so let's start fresh.",
  offline: "I can't reach the assistant right now. Your message is saved, so you can try again.",
  unknown: "I'm having trouble right now. Your message is saved.",
};

const toError = (error: unknown): AssistantApiError => {
  if (!isAxiosError(error) || !error.response) return new AssistantApiError('offline', MESSAGES.offline);
  const status = error.response.status;
  // 400 = a button the server did not offer (stale), 403 = a session that is not this person's.
  if (status === 400 || status === 403) return new AssistantApiError('session', MESSAGES.session);
  if (status === 429) return new AssistantApiError('rate_limited', MESSAGES.rate_limited);
  return new AssistantApiError('unknown', MESSAGES.unknown);
};

/** One conversation turn. Never throws a backend message: only an AssistantApiError. */
export const postTurn = async (body: TurnRequestBody): Promise<TurnResponse> => {
  try {
    const response = await httpClient.post<TurnResponse>('/assistant/turn', body);
    return response.data;
  } catch (error) {
    throw toError(error);
  }
};

/** Thumbs on one of the assistant's messages. Fire-and-forget for the UI: a failure is swallowed. */
export const postFeedback = async (body: FeedbackBody): Promise<boolean> => {
  try {
    const response = await httpClient.post<{ stored: boolean }>('/assistant/feedback', body);
    return response.data.stored;
  } catch {
    return false;
  }
};

/** Client-generated idempotency key (letters, digits, - and _ only: what the server accepts). */
export const newRequestId = (): string => {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `r-${random}`.replace(/[^A-Za-z0-9_-]/g, '');
};
