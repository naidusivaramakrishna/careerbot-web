'use client';

import { useCallback, useEffect, useState } from 'react';
import { isUserAuthenticated } from '@/modules/foundation/session/doors/chatbotAuth';

export const NUDGE_DELAY_MS = 20_000;
export const NUDGE_SEEN_KEY = 'careerbot_assistant_nudge_seen';

export const NUDGE_TEXT = 'Need help choosing a plan? Ask me.';

/**
 * Where a guest is offered help (wireframe S1): the public landing pages (as middleware.ts lists
 * them) after a while, the pricing page at once.
 */
const PRICING_PAGES = ['/payments'];
const LANDING_PAGES = ['/', '/ats', '/jobmatch', '/jobs', '/mock-interview', '/builder', '/communication'];

const nudgeFor = (pathname: string): { delay: number; text: string } | null => {
  if (PRICING_PAGES.includes(pathname)) return { delay: 0, text: NUDGE_TEXT };
  return LANDING_PAGES.includes(pathname) ? { delay: NUDGE_DELAY_MS, text: NUDGE_TEXT } : null;
};

const alreadyShown = (): boolean => {
  try {
    return sessionStorage.getItem(NUDGE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

const rememberShown = (): void => {
  try {
    sessionStorage.setItem(NUDGE_SEEN_KEY, '1');
  } catch {
    // storage unavailable: the nudge may show again, which is harmless
  }
};

/**
 * The proactive nudge: guests only, once per visit, and never after the chat has been opened.
 * `unread` stays true until it is dismissed or the chat is opened; the bubble itself only shows on
 * the page it was about. (Exam and test pages never mount the widget at all.)
 */
export function useNudge(pathname: string | null, chatOpened: boolean) {
  const [nudge, setNudge] = useState<{ page: string; text: string } | null>(null);

  useEffect(() => {
    const config = pathname ? nudgeFor(pathname) : null;
    if (!pathname || !config || chatOpened || alreadyShown()) return;
    const timer = window.setTimeout(() => {
      if (alreadyShown() || isUserAuthenticated()) return;
      rememberShown();
      setNudge({ page: pathname, text: config.text });
    }, config.delay);
    return () => window.clearTimeout(timer);
  }, [pathname, chatOpened]);

  const dismiss = useCallback(() => setNudge(null), []);

  return {
    text: nudge && nudge.page === pathname ? nudge.text : null,
    unread: nudge !== null,
    dismiss,
  };
}
