'use client';

import { useCallback, useEffect, useRef } from 'react';
import { isUserAuthenticated } from '@/modules/foundation/session/doors/chatbotAuth';
import { getProfile } from '@/modules/candidate-features/profile/doors/userApi';
import { onAccountChanged } from '@/modules/foundation/session/doors/accountChange';

const AUTH_STORAGE_KEYS = new Set(['access_token', 'user_email', 'token_last_refreshed_at']);

/**
 * A conversation is kept while the chat is minimized, so it must be thrown away when the person
 * changes: sign-in, sign-out, or another account in this or another tab. Calls onReset then.
 * Guests are never looked up (nothing personal is fetched for them).
 *
 * Returns check(), to re-verify on demand (e.g. when the chat is re-opened).
 */
export function useAccountReset(active: boolean, onReset: () => void) {
  const identityRef = useRef<string | undefined>(undefined);
  const sequenceRef = useRef(0);
  const resetRef = useRef(onReset);
  resetRef.current = onReset;

  const check = useCallback(async () => {
    const sequence = ++sequenceRef.current;
    let identity = 'guest';
    if (isUserAuthenticated()) {
      try {
        const profile = await getProfile({ skipAuthRedirect: true });
        if (!profile?.email) return;
        identity = `user:${profile.email}`;
      } catch {
        return; // inconclusive: not evidence of a different person
      }
    }
    if (sequence !== sequenceRef.current) return; // a newer check answers instead
    if (identityRef.current !== undefined && identityRef.current !== identity) resetRef.current();
    identityRef.current = identity;
  }, []);

  useEffect(() => {
    if (!active) return;
    void check();
    const stopListening = onAccountChanged(() => {
      identityRef.current = undefined;
      resetRef.current();
      // sign-in announces first and stamps the session right after, so look on the next tick
      window.setTimeout(() => void check(), 0);
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || AUTH_STORAGE_KEYS.has(event.key)) void check();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopListening();
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active, check]);

  return check;
}
