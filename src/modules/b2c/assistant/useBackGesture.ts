'use client';

import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';

const MARK = 'careerbotChat';
export const PHONE_QUERY = '(max-width: 639px)';

const onPhone = (): boolean => Boolean(window.matchMedia?.(PHONE_QUERY)?.matches);
const marked = (): boolean => Boolean(window.history.state?.[MARK]);

/**
 * The phone's back gesture inside the full-screen chat (wireframe S13): one step back (ticket form or
 * history -> chat), and from the chat itself it minimizes, instead of leaving the page. One extra
 * history entry is kept while the chat is open.
 *
 * Returns what to call when the chat is minimized by its own buttons, to remove that entry. (Not for
 * navigation out of the chat: going back there would undo the navigation.)
 */
export function useBackGesture(
  open: boolean,
  backRef: MutableRefObject<(() => boolean) | null>,
  onClose: () => void,
) {
  const leavingRef = useRef(false);

  useEffect(() => {
    if (!open || !onPhone()) return;
    leavingRef.current = false;
    const mark = () => {
      if (!marked()) window.history.pushState({ ...window.history.state, [MARK]: true }, '');
    };
    mark();
    const onPop = () => {
      if (leavingRef.current) {
        leavingRef.current = false;
        return;
      }
      if (backRef.current?.()) mark();
      else onClose();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [open, backRef, onClose]);

  return useCallback(() => {
    if (!marked()) return;
    leavingRef.current = true;
    window.history.back();
  }, []);
}
