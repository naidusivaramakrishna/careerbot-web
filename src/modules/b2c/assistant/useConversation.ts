'use client';

import { useCallback, useRef, useState } from 'react';
import { AssistantApiError, newRequestId, postTurn } from './api';
import type { Resume } from './resume';
import type { ChatEntry, TicketConfirmation, TurnRequestBody, TurnResponse } from './types';

export interface ConversationError {
  message: string;
  kind: AssistantApiError['kind'];
}

/**
 * The conversation as the UI sees it. All decisions live on the server; this keeps the
 * transcript, the session id, and the one request that may need a retry.
 *
 *  - open():            the first turn (the server answers with the home screen)
 *  - sendText(text):    a typed message
 *  - press(id, label):  a button the server offered in its latest reply (older buttons are inert)
 *  - retry():           re-sends the failed request with the SAME request_id (the server returns the
 *                       stored reply if the first attempt did land, so nothing runs twice)
 *  - startOver():       forgets the session and opens a fresh conversation
 */
export function useConversation(page?: string) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ConversationError | null>(null);
  const sessionRef = useRef<string | undefined>(undefined);
  const failedRef = useRef<TurnRequestBody | null>(null);
  const busyRef = useRef(false);
  const seqRef = useRef(0);

  const nextKey = (prefix: string) => `${prefix}-${++seqRef.current}`;

  const run = useCallback(
    async (body: TurnRequestBody, echo?: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setPending(true);
      setError(null);
      if (echo) setEntries((prev) => [...prev, { key: nextKey('u'), role: 'user', text: echo }]);
      try {
        const reply: TurnResponse = await postTurn(body);
        sessionRef.current = reply.session_id;
        failedRef.current = null;
        setEntries((prev) => [
          ...prev,
          {
            key: nextKey('b'),
            role: 'bot',
            messages: reply.messages,
            buttons: reply.buttons,
            actions: reply.actions,
            requiresLogin: reply.requires_login,
            features: reply.features,
          },
        ]);
      } catch (e) {
        const err = e instanceof AssistantApiError ? e : new AssistantApiError('unknown', 'Something went wrong.');
        if (err.kind === 'session') {
          // expired / not this person's / stale option: drop the session, the next send starts fresh
          sessionRef.current = undefined;
          failedRef.current = null;
        } else {
          failedRef.current = body;
        }
        setError({ message: err.message, kind: err.kind });
      } finally {
        busyRef.current = false;
        setPending(false);
      }
    },
    [],
  );

  const base = useCallback(
    (): TurnRequestBody => ({
      request_id: newRequestId(),
      ...(sessionRef.current ? { session_id: sessionRef.current } : {}),
      ...(page ? { context: { page } } : {}),
    }),
    [page],
  );

  // After a sign-in: show the earlier conversation again and ask the waiting question.
  const open = useCallback(
    (resume?: Resume | null, greeting?: string | null) => {
      if (!resume) return run(base());
      const lines = greeting ? [...resume.transcript, { role: 'bot' as const, text: greeting }] : resume.transcript;
      setEntries(
        lines.map((line): ChatEntry =>
          line.role === 'user'
            ? { key: nextKey('u'), role: 'user', text: line.text }
            : {
                key: nextKey('b'),
                role: 'bot',
                messages: [{ id: nextKey('r'), text: line.text, citations: [] }],
                buttons: [],
                actions: [],
                requiresLogin: false,
              },
        ),
      );
      return run({ ...base(), text: resume.question }, resume.question);
    },
    [run, base],
  );
  const addTicket = useCallback((ticket: TicketConfirmation) => {
    setError(null);
    setEntries((prev) => [...prev, { key: nextKey('t'), role: 'ticket', ticket }]);
  }, []);
  const sendText = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed) return run({ ...base(), text: trimmed }, trimmed);
    },
    [run, base],
  );
  const press = useCallback((buttonId: string, label: string) => run({ ...base(), button_id: buttonId }, label), [run, base]);
  const retry = useCallback(() => {
    if (failedRef.current) return run(failedRef.current);
    return run(base());           // after a session reset: begin again from the home screen
  }, [run, base]);
  const startOver = useCallback(() => {
    sessionRef.current = undefined;
    failedRef.current = null;
    setEntries([]);
    setError(null);
    return run({ request_id: newRequestId(), ...(page ? { context: { page } } : {}) });
  }, [run, page]);

  return { entries, pending, error, open, sendText, press, retry, startOver, addTicket, sessionId: () => sessionRef.current };
}
